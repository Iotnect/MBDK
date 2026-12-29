<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\ReadsDashboardSources;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\Gate;
use PDO;
use Pdo\Sqlite;

class GisLayerController extends Controller
{
    use ReadsDashboardSources;

    private const SERVER = 'https://gis.mpklang.gov.my/server/rest/services/';

    private const FACILITIES = self::SERVER.'Jabatan_Perancang_Bandar/JPB_DATA_KEMUDAHAN_AWAM/MapServer/';

    /** Owner names and addresses in this layer must never be requested. */
    private const LOTS = self::SERVER.'Jabatan_Perancang_Bandar/JPB_LOT_JUPEM_2024/MapServer/0';

    /** The council's sublayers come from two templates, which name the same details differently. */
    private const FACILITY_FIELDS = [
        'name' => 'NAMA', 'type' => 'KEMUDAHAN', 'status' => 'TAPAK', 'location' => 'LOKASI',
        'lot' => 'LOT', 'agency' => 'JAB_DATA', 'updated' => 'KEMASKINI',
    ];

    private const SITE_FIELDS = [
        'name' => 'NAMA', 'type' => 'TUJUAN', 'status' => 'KOSONG', 'location' => 'LOKASI',
        'lot' => 'LOT', 'gazette' => 'NO_WARTA', 'agency' => 'JAB_DATA', 'updated' => 'UPDATED',
    ];

    private const HAWKER_FIELDS = [
        'name' => 'NAMA', 'type' => 'JENIS', 'status' => 'STATUS', 'location' => 'ALAMAT',
        'lot' => 'LOT', 'agency' => 'JAB_DATA', 'updated' => 'UPDATED',
    ];

    private const ROAD_FIELDS = ['name' => 'NAMA', 'type' => 'HIERARKI', 'location' => 'BANDAR'];

    /** Each category: sublayer number, the name the source must still give it, and the fields staff may see. */
    private const FACILITY_LAYERS = [
        'aadk' => [0, 'AADK', self::FACILITY_FIELDS],
        'apam' => [1, 'APAM', self::FACILITY_FIELDS],
        'balai-bomba' => [2, 'BALAI BOMBA', self::FACILITY_FIELDS],
        'balai-polis' => [3, 'BALAI POLIS', self::FACILITY_FIELDS],
        'dewan-komuniti' => [4, 'DEWAN KOMUNITI SERBAGUNA', self::SITE_FIELDS],
        'hentian-bas' => [5, 'HENTIAN BAS SMART SEL', ['name' => 'NAME', 'type' => 'BOUND', 'route' => 'ROUTE_NAME', 'location' => 'DESCRIPTIO']],
        'hidrografi' => [6, 'HIDROGRAFI', self::FACILITY_FIELDS],
        'hospital' => [7, 'HOSPITAL', self::FACILITY_FIELDS],
        'jalan-negeri' => [8, 'JALAN NEGERI SEDIA ADA', self::ROAD_FIELDS],
        'jalan-persekutuan' => [9, 'JALAN PERSEKUTUAN SEDIA ADA', self::ROAD_FIELDS],
        'bas-komersial' => [10, 'JARINGAN BAS KOMERSIAL SEDIA ADA', ['name' => 'FIELD1']],
        'jeti-pelabuhan' => [11, 'JETI PELABUHAN SEDIA ADA', ['name' => 'NAMA_JETI']],
        'klinik-kesihatan' => [12, 'KLINIK KESIHATAN', self::FACILITY_FIELDS],
        'kolam-tadahan' => [13, 'KOLAM TADAHAN SEDIA ADA', ['type' => 'SEDIA_ADA', 'location' => 'LOKASI', 'lot' => 'NO_LOT', 'updated' => 'KEMASKINI']],
        'bas-smart-selangor' => [14, 'LALUAN BAS SMART SELANGOR', ['name' => 'STATUS']],
        'ecrl' => [15, 'LALUAN ECRL SEDIA ADA', []],
        'ktmb' => [16, 'LALUAN KTMB SEDIA ADA', ['name' => 'STATUS']],
        'lrt3' => [17, 'LALUAN LRT3 SEDIA ADA', ['name' => 'STATUS']],
        'paip-gas' => [18, 'LALUAN PAIPGAS SEDIA ADA', self::SITE_FIELDS],
        'lebuhraya' => [19, 'LEBUHRAYA SEDIA ADA', self::ROAD_FIELDS],
        'lebuhraya-wce' => [20, 'LEBUHRAYA WCE SEDIA ADA', ['name' => 'STATUS']],
        'masjid' => [21, 'MASJID', self::SITE_FIELDS],
        'pasar-awam' => [22, 'PASAR AWAM', self::SITE_FIELDS],
        'pembentungan' => [23, 'PEMBENTUNGAN SEDIA ADA', ['name' => 'NAMA_TAMAN', 'type' => 'NAM', 'location' => 'NAMA_JALAN', 'lot' => 'NO_LOT', 'gazette' => 'NO_WARTA_1', 'updated' => 'UPDATED']],
        'pencawang-elektrik' => [24, 'PENCAWANG ELEKTRIK TNB SEDIA ADA', self::SITE_FIELDS],
        'perkuburan-bukan-islam' => [25, 'PERKUBURAN BUKAN ISLAM 2023', ['gazette' => 'N0_WARTA'] + self::SITE_FIELDS],
        'perkuburan-islam' => [26, 'PERKUBURAN ISLAM 2023', ['gazette' => 'N0_WARTA'] + self::SITE_FIELDS],
        'rumah-ibadat-bukan-islam' => [27, 'RUMAH IBADAT BUKAN ISLAM', self::FACILITY_FIELDS],
        'sekolah' => [28, 'SEKOLAH', self::FACILITY_FIELDS],
        'stesen-komuter' => [29, 'STESEN KOMUTER', ['name' => 'STESEN']],
        'stesen-lrt3' => [30, 'STESEN LRT3', ['name' => 'STESEN', 'route' => 'KOD']],
        'surau' => [31, 'SURAU', self::FACILITY_FIELDS],
        'rintis-tnb' => [32, 'TALIAN RINTIS TNB SEDIA ADA', self::SITE_FIELDS],
        'tangki-air' => [33, 'TANGKI AIR SEDIA ADA', self::SITE_FIELDS],
        'tapak-gerai' => [34, 'TAPAK GERAI', self::HAWKER_FIELDS],
        'tapak-penjaja' => [35, 'TAPAK PENJAJA', self::HAWKER_FIELDS],
        'telco' => [36, 'TELCO SEDIA ADA', self::SITE_FIELDS],
        'terminal' => [37, 'TERMINAL HENTIAN SEDIA ADA', ['name' => 'TERMINAL']],
    ];

    /** Vendor, contract and pole details stay on the server. */
    private const CCTV_FIELDS = [
        'name' => 'ALAMAT_LOKASI', 'number' => 'NO_CCTV', 'owner' => 'KATEGORI',
        'district' => 'SEMPADAN_IPD', 'purpose' => 'TUJUAN_PEMANTAUAN', 'type' => 'JENIS_CCTV',
    ];

    /** Half the width of the Web Mercator world, in metres. */
    private const WORLD = 20037508.342789244;

    private const TILE_ZOOM = 16;

    /** Tiles are drawn on a 4096-unit grid, with a margin so clipped edges fall outside the picture. */
    private const TILE_UNITS = 4096;

    private const TILE_MARGIN = 64;

    /** Level 16 tiles covering Klang district. Nothing outside is requested from the source. */
    private const TILE_RANGE = ['x' => [51190, 51275], 'y' => [32174, 32260]];

    public function features(string $layer): JsonResponse
    {
        if ($layer === 'cctv') {
            Gate::authorize('view-cctv');

            // The council's own web map limits this layer to South Klang.
            return $this->sourceResponse('gis-cctv-v1', 'GIS MBDK', fn (): array => $this->describedFeatures(
                self::SERVER.'Jabatan_Teknologi_Maklumat/CCTV_MBDK/FeatureServer/0', self::CCTV_FIELDS, "SEMPADAN_IPD = 'KLANG SELATAN'",
            ));
        }

        $sources = [
            'district' => ['Hosted/sempadan_daerah_klang/FeatureServer/0', 'nam'],
            'council' => ['Hosted/SEMPADAN_MPK_region/FeatureServer/0', 'nam'],
            'signals' => ['Jabatan_Kejuruteraan/JABATAN_KEJURUTERAAN_ver_2/FeatureServer/3', 'LOKASI,KOD_SIMPANG'],
            'flood-hotspots' => ['Jabatan_Kejuruteraan/JABATAN_KEJURUTERAAN_ver_2/FeatureServer/11', 'LOKASI,KATEGORI,TARIKH'],
        ];
        abort_unless(isset($sources[$layer]), 404);
        [$path, $fields] = $sources[$layer];

        return $this->sourceResponse('gis-features-v1-'.$layer, 'GIS MBDK', function () use ($path, $fields): array {
            $features = $this->allFeatures(self::SERVER.$path, $fields);
            foreach ($features as $feature) {
                abort_unless(is_array($feature['geometry'] ?? null)
                    && in_array($feature['geometry']['type'] ?? null, ['Point', 'MultiPoint', 'Polygon', 'MultiPolygon'], true)
                    && is_array($feature['geometry']['coordinates'] ?? null), 502, 'Geometri GIS tidak sah.');
            }

            return $features;
        });
    }

    public function facilities(string $category): JsonResponse
    {
        abort_unless(isset(self::FACILITY_LAYERS[$category]), 404);
        [$sublayer, $name, $fields] = self::FACILITY_LAYERS[$category];

        return $this->sourceResponse('gis-facilities-v1-'.$category, 'GIS MBDK', fn (): array => $this->namedFeatures(self::FACILITIES.$sublayer, $name, $fields));
    }

    public function zoningLegend(): JsonResponse
    {
        $metadata = $this->zoningFile()->query('SELECT name, value FROM metadata')->fetchAll(PDO::FETCH_KEY_PAIR);

        return response()->json([
            'data' => json_decode($metadata['legend'], true, flags: JSON_THROW_ON_ERROR),
            'meta' => ['source' => 'GIS MBDK', 'receivedAt' => $metadata['receivedAt']],
        ])->header('Cache-Control', 'private, no-store');
    }

    /** A pre-drawn vector tile, so nobody waits for the council's server to send thousands of parcels. */
    public function zoningTile(Request $request, string $zoom, string $x, string $y): Response
    {
        $file = $this->zoningFile();
        // A map opened before the file was replaced must fetch the new version first, or it would mix both.
        $version = $file->query("SELECT value FROM metadata WHERE name = 'receivedAt'")->fetchColumn();
        abort_unless($request->query('v') === $version, 409, 'Data GIS telah dikemas kini.');
        $statement = $file->prepare('SELECT data FROM tiles WHERE z = ? AND x = ? AND y = ?');
        $statement->execute([(int) $zoom, (int) $x, (int) $y]);
        $tile = $statement->fetchColumn();
        // The address names the version, so browsers can keep what they have.
        $headers = ['Cache-Control' => 'private, max-age=604800'];

        return $tile === false
            ? response()->noContent(headers: $headers)
            : response($tile, headers: [...$headers, 'Content-Type' => 'application/x-protobuf', 'Content-Encoding' => 'gzip']);
    }

    /** Built by resources/gis/build_zoning_tiles.py. */
    private function zoningFile(): Sqlite
    {
        return new Sqlite('sqlite:'.resource_path('gis/zoning.sqlite'), options: [Sqlite::ATTR_OPEN_FLAGS => Sqlite::OPEN_READONLY]);
    }

    public function tile(string $layer, string $x, string $y): JsonResponse
    {
        [$column, $row] = [(int) $x, (int) $y];
        abort_unless($column >= self::TILE_RANGE['x'][0] && $column <= self::TILE_RANGE['x'][1]
            && $row >= self::TILE_RANGE['y'][0] && $row <= self::TILE_RANGE['y'][1], 404);

        return $this->sourceResponse("gis-tile-v1-$layer-$column-$row", 'GIS MBDK', fn (): array => match ($layer) {
            'lots' => $this->tileShapes(self::LOTS, 'OBJECTID', 'LOT,PA,UPI,KELUASAN,KOD_UNITLU,TARIKH_KEM', 1000, $column, $row, $this->lotDetails(...)),
            default => abort(404),
        }, 3600);
    }

    /**
     * @param  callable(array<string, mixed>): array<string, mixed>  $describe
     * @return list<array<string, mixed>>
     */
    private function tileShapes(string $url, string $idField, string $fields, int $pageSize, int $column, int $row, callable $describe): array
    {
        $size = 2 * self::WORLD / 2 ** self::TILE_ZOOM;
        $left = $column * $size - self::WORLD;
        $top = self::WORLD - $row * $size;
        $shapes = [];
        for ($page = 0; $page < 8; $page++) {
            $data = $this->fetch($url.'/query', [
                'where' => '1=1',
                'geometry' => implode(',', [$left, $top - $size, $left + $size, $top]),
                'geometryType' => 'esriGeometryEnvelope',
                'inSR' => 3857,
                'outSR' => 3857,
                'spatialRel' => 'esriSpatialRelIntersects',
                'outFields' => $idField.','.$fields,
                'orderByFields' => $idField,
                'maxAllowableOffset' => 0.6,
                'geometryPrecision' => 1,
                'resultOffset' => $page * $pageSize,
                'resultRecordCount' => $pageSize,
                'f' => 'json',
            ]);
            abort_unless(is_array($data['features'] ?? null), 502, 'Data GIS tidak tersedia.');
            foreach ($data['features'] as $feature) {
                $attributes = $feature['attributes'] ?? null;
                abort_unless(is_array($attributes) && is_int($attributes[$idField] ?? null), 502, 'Data GIS tidak sah.');
                $rings = $this->tileRings($feature['geometry']['rings'] ?? [], $left, $top, $size);
                if ($rings !== []) {
                    $shapes[] = ['id' => $attributes[$idField], ...$describe($attributes), 'rings' => $rings];
                }
            }
            if (empty($data['exceededTransferLimit'])) {
                return $shapes;
            }
        }
        abort(502, 'Data GIS tidak lengkap.');
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function lotDetails(array $attributes): array
    {
        $area = $attributes['KELUASAN'] ?? null;

        return [
            'lot' => $this->text($attributes['LOT'] ?? null),
            'plan' => $this->text($attributes['PA'] ?? null),
            'upi' => $this->text($attributes['UPI'] ?? null),
            'area' => is_numeric($area) && $area > 0 ? (float) $area : null,
            'unit' => match ($this->text($attributes['KOD_UNITLU'] ?? null)) {
                'M' => 'm²',
                'H' => 'hektar',
                default => null,
            },
            'updated' => $this->date($attributes['TARIKH_KEM'] ?? null),
        ];
    }

    /**
     * @param  array<array-key, mixed>  $source
     * @return list<list<array{int, int}>>
     */
    private function tileRings(array $source, float $left, float $top, float $size): array
    {
        $rings = [];
        foreach ($source as $ring) {
            $points = [];
            foreach ($ring as [$east, $north]) {
                $points[] = [($east - $left) / $size * self::TILE_UNITS, ($top - $north) / $size * self::TILE_UNITS];
            }
            $clipped = $this->clipRing($points);
            if (count($clipped) >= 3) {
                $rings[] = $clipped;
            }
        }

        return $rings;
    }

    /**
     * Cuts a ring to the tile, because single road reserves span the whole district.
     *
     * @param  list<array{float, float}>  $points
     * @return list<array{int, int}>
     */
    private function clipRing(array $points): array
    {
        $low = -self::TILE_MARGIN;
        $high = self::TILE_UNITS + self::TILE_MARGIN;
        foreach ([[0, $low, 1], [0, $high, -1], [1, $low, 1], [1, $high, -1]] as [$axis, $limit, $side]) {
            $kept = [];
            $previous = end($points);
            foreach ($points as $point) {
                $inside = ($point[$axis] - $limit) * $side >= 0;
                if ($inside !== (($previous[$axis] - $limit) * $side >= 0)) {
                    $share = ($limit - $previous[$axis]) / ($point[$axis] - $previous[$axis]);
                    $kept[] = [$previous[0] + $share * ($point[0] - $previous[0]), $previous[1] + $share * ($point[1] - $previous[1])];
                }
                if ($inside) {
                    $kept[] = $point;
                }
                $previous = $point;
            }
            if ($kept === []) {
                return [];
            }
            $points = $kept;
        }

        $rounded = [];
        foreach ($points as [$x, $y]) {
            $point = [(int) round($x), (int) round($y)];
            if ($point !== end($rounded)) {
                $rounded[] = $point;
            }
        }

        return $rounded;
    }

    /**
     * Sublayer numbers shift when the council republishes a service, so the name is checked first.
     *
     * @param  array<string, string>  $fields
     * @return list<array<string, mixed>>
     */
    private function namedFeatures(string $url, string $name, array $fields): array
    {
        $details = $this->fetch($url, ['f' => 'json']);
        abort_unless(is_string($details['name'] ?? null) && trim($details['name']) === $name, 502, 'Lapisan GIS telah berubah di sumber.');

        return $this->describedFeatures($url, $fields);
    }

    /**
     * Every record, with only the listed details. Records without a usable position keep a null geometry so they can be counted.
     *
     * @param  array<string, string>  $fields
     * @return list<array<string, mixed>>
     */
    private function describedFeatures(string $url, array $fields, string $where = '1=1'): array
    {
        return array_map(function (array $feature) use ($fields): array {
            $details = [];
            foreach ($fields as $name => $field) {
                $value = $feature['properties'][$field] ?? null;
                $details[$name] = $name === 'updated' && is_int($value) ? $this->date($value) : $this->text($value);
            }

            return [
                'type' => 'Feature',
                'properties' => $details,
                'geometry' => $this->hasUsablePosition($feature['geometry'] ?? null) ? $feature['geometry'] : null,
            ];
        }, $this->allFeatures($url, $fields === [] ? null : implode(',', $fields), $where, ['geometryPrecision' => 6, 'maxAllowableOffset' => 0.00001]));
    }

    /**
     * @param  array<string, int|float>  $options
     * @return list<array<string, mixed>>
     */
    private function allFeatures(string $url, ?string $fields, string $where = '1=1', array $options = []): array
    {
        $index = $this->fetch($url.'/query', ['where' => $where, 'returnIdsOnly' => 'true', 'f' => 'json']);
        abort_if(isset($index['error']) || ! array_key_exists('objectIds', $index), 502, 'Senarai objek GIS tidak tersedia.');
        $ids = $index['objectIds'] ?? [];
        abort_unless(is_array($ids) && array_is_list($ids) && count($ids) <= 20000, 502, 'Senarai objek GIS tidak tersedia.');
        foreach ($ids as $id) {
            abort_unless(is_int($id) && $id >= 0, 502, 'Senarai objek GIS tidak sah.');
        }
        $features = [];
        foreach (array_chunk($ids, 200) as $chunk) {
            $data = $this->fetch($url.'/query', [
                'objectIds' => implode(',', $chunk),
                'outFields' => $fields ?? ($index['objectIdFieldName'] ?? 'OBJECTID'),
                'returnGeometry' => 'true',
                'outSR' => 4326,
                'f' => 'geojson',
                ...$options,
            ]);
            abort_unless(($data['type'] ?? null) === 'FeatureCollection' && is_array($data['features'] ?? null)
                && array_is_list($data['features']) && empty($data['exceededTransferLimit']), 502, 'Geometri GIS tidak tersedia.');
            abort_unless(count($data['features']) === count($chunk), 502, 'Data GIS tidak lengkap.');
            foreach ($data['features'] as $feature) {
                abort_unless(is_array($feature) && ($feature['type'] ?? null) === 'Feature'
                    && is_array($feature['properties'] ?? null), 502, 'Geometri GIS tidak sah.');
            }
            array_push($features, ...$data['features']);
        }

        return $features;
    }

    private function hasUsablePosition(mixed $geometry): bool
    {
        return is_array($geometry)
            && in_array($geometry['type'] ?? null, ['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'], true)
            && is_array($geometry['coordinates'] ?? null)
            && $this->isAroundKlang($geometry['coordinates']);
    }

    /** @param array<array-key, mixed> $coordinates */
    private function isAroundKlang(array $coordinates): bool
    {
        if ($coordinates === []) {
            return false;
        }
        if (! is_array($coordinates[0] ?? null)) {
            [$longitude, $latitude] = [$coordinates[0] ?? null, $coordinates[1] ?? null];

            return is_numeric($longitude) && is_numeric($latitude)
                && $longitude > 101 && $longitude < 102 && $latitude > 2.5 && $latitude < 3.6;
        }
        foreach ($coordinates as $part) {
            if (! is_array($part) || ! $this->isAroundKlang($part)) {
                return false;
            }
        }

        return true;
    }

    private function date(mixed $milliseconds): ?string
    {
        return is_int($milliseconds) ? Date::createFromTimestampMs($milliseconds, 'Asia/Kuala_Lumpur')->toDateString() : null;
    }

    /** The source fills unknown values with blanks and dashes. */
    private function text(mixed $value): ?string
    {
        if (! is_string($value) && ! is_int($value) && ! is_float($value)) {
            return null;
        }
        $text = trim((string) $value);

        return trim($text, '-., ') === '' ? null : $text;
    }
}
