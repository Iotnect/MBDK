"""Builds zoning.sqlite and lots.sqlite, the pre-drawn RT MBDK 2035 zoning and JUPEM 2024 lots of the GIS page.

Run again when JPB publishes new data, then commit the new files:

    pip install shapely
    python resources/gis/build_gis_tiles.py [zoning] [lots]

Far views hold merged shapes: zones of one category, or blocks of lots between roads. From PARCEL_ZOOM on, every
parcel is there with its details. Lot owners are never requested.
"""
import gzip
import json
import math
import os
import sqlite3
import struct
import sys
import time
import urllib.parse
import urllib.request
from collections import Counter
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry.polygon import orient

SERVICES = 'https://gis.mpklang.gov.my/server/rest/services/'
WORLD = 20037508.342789244
EXTENT = 4096
MARGIN = 64
FIRST_ZOOM = 9
PARCEL_ZOOM = 14


def fetch(url, **query):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(f'{url}?{urllib.parse.urlencode({"f": "json", **query})}', timeout=60) as response:
                data = json.load(response)
            if 'error' not in data:
                return data
            failure = RuntimeError(data['error'])
        except OSError as error:
            failure = error
        time.sleep(1 + attempt)
    raise failure


def download(source):
    url, key, size = SERVICES + source['path'] + '/query', source['id'], source['page']
    ids = sorted(fetch(url, where='1=1', returnIdsOnly='true')['objectIds'])

    def page(start):
        wanted = ids[start:start + size]
        features = fetch(url, where=f'{key} >= {wanted[0]} AND {key} <= {wanted[-1]}', outFields=f'{key},{source["fields"]}',
                         outSR=3857, geometryPrecision=2, maxAllowableOffset=0.3, resultRecordCount=size)['features']
        assert len(features) == len(wanted), 'The source returned an incomplete page.'
        return features

    with ThreadPoolExecutor(4) as pool:
        return [feature for features in pool.map(page, range(0, len(ids), size)) for feature in features]


def text(value):
    return value.strip() if isinstance(value, str) and value.strip('-., ') else None


def zoning_details(row):
    return {
        'category': text(row['gtn1']), 'type': text(row['gtn2']), 'detail': text(row['gtn3']), 'lot': text(row['no_lot']),
        'status': text(row['status']), 'hectares': float(row['luas_h'] or 0) or None, 'year': row['tahun_data'] or None,
    }


def lot_details(row):
    updated = row['TARIKH_KEM']
    return {
        'lot': text(row['LOT']), 'plan': text(row['PA']), 'upi': text(row['UPI']), 'area': float(row['KELUASAN'] or 0) or None,
        'unit': {'M': 'm²', 'H': 'hektar'}.get(text(row['KOD_UNITLU'])),
        'updated': datetime.fromtimestamp(updated / 1000, MALAYSIA).date().isoformat() if updated else None,
    }


def zoning_legend(rows):
    renderer = fetch(SERVICES + SOURCES['zoning']['path'])['drawingInfo']['renderer']
    assert renderer['field1'] == 'gtn1'
    colors = {info['value']: color(info['symbol'].get('color')) for info in renderer['uniqueValueInfos']}
    return [{'category': text(category), 'color': colors.get(category), 'total': total} for category, total in Counter(row['gtn1'] for row in rows).most_common()]


MALAYSIA = timezone(timedelta(hours=8))
SOURCES = {
    'zoning': {
        'path': 'Hosted/SHP_ZONING_RTMBDK_2035_v02_region/FeatureServer/0', 'id': 'fid', 'page': 2000,
        'fields': 'gtn1,gtn2,gtn3,no_lot,status,luas_h,tahun_data', 'details': zoning_details, 'legend': zoning_legend,
    },
    'lots': {
        'path': 'Jabatan_Perancang_Bandar/JPB_LOT_JUPEM_2024/MapServer/0', 'id': 'OBJECTID', 'page': 1000,
        'fields': 'LOT,PA,UPI,KELUASAN,KOD_UNITLU,TARIKH_KEM', 'details': lot_details, 'legend': lambda rows: [{'total': len(rows)}],
    },
}


def polygons(sources):
    """The shape of every record. Overlapping rings cut holes, the way the source draws them."""
    rings = [(owner, ring) for owner, source in enumerate(sources) for ring in source if len(ring) >= 4]
    owners = np.array([owner for owner, _ in rings])
    lines = shapely.linearrings(np.concatenate([np.asarray(ring, dtype=float) for _, ring in rings]), indices=np.repeat(np.arange(len(rings)), [len(ring) for _, ring in rings]))
    shapes = np.full(len(sources), None, dtype=object)
    counts = np.bincount(owners, minlength=len(sources))
    single = counts[owners] == 1
    shapes[owners[single]] = shapely.polygons(lines[single])
    several = np.flatnonzero(counts > 1)
    shapes[several] = shapely.build_area(shapely.multilinestrings(lines[~single], indices=np.searchsorted(several, owners[~single])))
    broken = ~shapely.is_valid(shapes) & ~shapely.is_missing(shapes)
    shapes[broken] = shapely.make_valid(shapes[broken])
    return shapes


def merged(task):
    """One category's zones for a zoom level: narrow gaps close, and shapes too small to see disappear."""
    zoom, category, geometries = task
    pixel = 2 * WORLD / 2 ** zoom / 512
    gap = pixel * 0.6
    grown = shapely.union_all(shapely.buffer(shapely.simplify(shapely.from_wkb(geometries), pixel / 8), gap, quad_segs=1, join_style='mitre', mitre_limit=2))
    zones = shapely.buffer(grown, -gap, quad_segs=1, join_style='mitre', mitre_limit=2)
    thin = pixel * 0.4
    zones = shapely.buffer(shapely.buffer(zones, -thin, quad_segs=1, join_style='mitre'), thin, quad_segs=1, join_style='mitre', mitre_limit=2)
    return zoom, category, shapely.make_valid(shapely.simplify(zones, pixel / 4))


def separated(task):
    """Closing gaps makes neighbours overlap, which would mix their colours. The smaller category keeps the place, and roads give way to all."""
    zoom, zones = task
    pixel = 2 * WORLD / 2 ** zoom / 512
    taken = shapely.Polygon()
    out = []
    for category, shape in sorted(zones, key=lambda zone: (zone[0] == 'Pengangkutan', zone[1].area)):
        free = shapely.difference(shape, taken)
        taken = shapely.union(taken, shape)
        out += [(None, {'category': category} if category else {}, part) for part in shapely.get_parts(free) if part.geom_type == 'Polygon' and part.area > 6 * pixel * pixel]
    return zoom, out


def varint(value):
    out = bytearray()
    while value > 127:
        out.append(value & 127 | 128)
        value >>= 7
    out.append(value)
    return bytes(out)


def field(number, payload):
    return varint(number << 3 | 2) + varint(len(payload)) + payload


def commands(shape, left, top, size):
    """The Mapbox Vector Tile geometry of a polygon, or nothing when it collapses at this scale."""
    out, x, y = [], 0, 0
    for part in shapely.get_parts(shape):
        if part.geom_type != 'Polygon' or part.is_empty:
            continue
        part = orient(part, -1)
        for index, ring in enumerate([part.exterior, *part.interiors]):
            points = np.asarray(ring.coords)[:-1, :2]
            grid = np.rint(np.column_stack([(points[:, 0] - left), (top - points[:, 1])]) / size * EXTENT).astype(int)
            grid = grid[np.any(grid != np.roll(grid, 1, axis=0), axis=1)]
            area = np.dot(grid[:, 0], np.roll(grid[:, 1], -1)) - np.dot(grid[:, 1], np.roll(grid[:, 0], -1)) if len(grid) > 2 else 0
            if area == 0 or (area > 0) != (index == 0):
                if index == 0:
                    break
                continue
            for step, (px, py) in enumerate(grid.tolist()):
                if step < 2:
                    out.append(1 << 3 | 1 if step == 0 else (len(grid) - 1) << 3 | 2)
                out += [(px - x) << 1 ^ (px - x) >> 63, (py - y) << 1 ^ (py - y) >> 63]
                x, y = px, py
            out.append(1 << 3 | 7)
    return out


def encode(name, features):
    keys, values, body = {}, {}, bytearray()
    for identifier, attributes, geometry in features:
        tags = []
        for key, value in attributes.items():
            tags += [keys.setdefault(key, len(keys)), values.setdefault((type(value), value), len(values))]
        feature = b'' if identifier is None else varint(1 << 3) + varint(identifier)
        feature += field(2, b''.join(map(varint, tags))) + varint(3 << 3) + varint(3) + field(4, b''.join(map(varint, geometry)))
        body += field(2, feature)
    layer = field(1, name.encode()) + body + b''.join(field(3, key.encode()) for key in keys)
    for kind, value in values:
        layer += field(4, field(1, value.encode()) if kind is str else varint(3 << 3 | 1) + struct.pack('<d', value) if kind is float else varint(4 << 3) + varint(value))
    return gzip.compress(field(3, layer + varint(5 << 3) + varint(EXTENT) + varint(15 << 3) + varint(2)), 9, mtime=0)


def tiles(task):
    """Cuts features into tiles."""
    name, zoom, features = task
    if not features:
        return []
    out = []
    size = 2 * WORLD / 2 ** zoom
    margin = size * MARGIN / EXTENT
    shapes = np.array([shape for _, _, shape in features], dtype=object)
    tree = shapely.STRtree(shapes)
    west, south, east, north = shapely.total_bounds(shapes)
    for column in range(math.floor((west + WORLD) / size), math.floor((east + WORLD) / size) + 1):
        for row in range(math.floor((WORLD - north) / size), math.floor((WORLD - south) / size) + 1):
            left, top = column * size - WORLD, WORLD - row * size
            box = (left - margin, top - size - margin, left + size + margin, top + margin)
            hits = np.sort(tree.query(shapely.box(*box)))
            cut = [(features[hit][0], features[hit][1], commands(shape, left, top, size)) for hit, shape in zip(hits, shapely.clip_by_rect(shapes[hits], *box))]
            cut = [feature for feature in cut if feature[2]]
            if cut:
                out.append((zoom, column, row, encode(name, cut)))
    return out


def color(value):
    return '#%02x%02x%02x' % tuple(value[:3]) if isinstance(value, list) and len(value) >= 3 else None


def build(name, pool):
    source = SOURCES[name]
    records = download(source)
    received = datetime.now(timezone.utc).isoformat(timespec='seconds')
    rows = [record['attributes'] for record in records]
    shapes = polygons([(record.get('geometry') or {}).get('rings', []) for record in records])
    parcels = [(row[source['id']], {key: value for key, value in source['details'](row).items() if value is not None}, shape)
               for row, shape in zip(rows, shapes) if shape is not None and not shape.is_empty]
    print(f'{name}: {len(records)} records, {len(parcels)} with a shape')

    groups = {}
    for _, attributes, shape in parcels:
        groups.setdefault(attributes.get('category'), []).append(shape)
    zones = {zoom: [] for zoom in range(FIRST_ZOOM, PARCEL_ZOOM)}
    tasks = [(zoom, category, shapely.to_wkb(group)) for zoom in zones for category, group in groups.items()]
    # The largest jobs start first so they do not hold up the end.
    for zoom, category, shape in pool.map(merged, sorted(tasks, key=lambda task: -len(task[2]))):
        zones[zoom].append((category, shape))
    levels = [*pool.map(separated, zones.items()), (PARCEL_ZOOM, parcels)]

    output = Path(__file__).with_name(f'{name}.sqlite')
    unfinished = output.with_suffix('.tmp')
    unfinished.unlink(missing_ok=True)
    database = sqlite3.connect(unfinished)
    database.execute('CREATE TABLE tiles (z INTEGER, x INTEGER, y INTEGER, data BLOB, PRIMARY KEY (z, x, y)) WITHOUT ROWID')
    database.execute('CREATE TABLE metadata (name TEXT PRIMARY KEY, value TEXT)')
    for made in pool.map(tiles, [(name, zoom, features) for zoom, features in levels]):
        database.executemany('INSERT INTO tiles VALUES (?, ?, ?, ?)', made)
    database.executemany('INSERT INTO metadata VALUES (?, ?)', [('receivedAt', received), ('legend', json.dumps(source['legend'](rows), ensure_ascii=False))])
    database.commit()
    database.execute('VACUUM')
    for zoom, count, total, largest in database.execute('SELECT z, COUNT(*), SUM(LENGTH(data)), MAX(LENGTH(data)) FROM tiles GROUP BY z'):
        print(f'zoom {zoom}: {count} tiles, {total // 1024} KB, largest {largest // 1024} KB')
    database.close()
    unfinished.replace(output)
    print(f'{output.name}: {output.stat().st_size // 1024} KB', flush=True)


if __name__ == '__main__':
    with ProcessPoolExecutor(min(6, os.cpu_count() or 1)) as workers:
        for wanted in sys.argv[1:] or SOURCES:
            build(wanted, workers)
