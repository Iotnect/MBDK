import type { Feature, FeatureCollection, Geometry } from 'geojson';

export type Kind = 'boundary' | 'road' | 'water' | 'place';
export type MapFeature = Feature<Geometry, { kind: Kind; name: string; highway?: string; place?: string; osm_id: string }>;
export type MapData = FeatureCollection<Geometry, MapFeature['properties']> & { snapshot: string };

let cachedData: Promise<MapData> | undefined;

export function loadGeography() {
    cachedData ??= fetch(`${import.meta.env.BASE_URL}klang.geojson`).then(async (response) => {
        if (!response.ok) { throw new Error('GeoJSON unavailable'); }
        const data = await response.json() as MapData;
        if (data.type !== 'FeatureCollection' || !data.features?.length) { throw new Error('Invalid GeoJSON'); }
        return data;
    }).catch((error: unknown) => { cachedData = undefined; throw error; });
    return cachedData;
}

/** Groups named roads, waterways and places that contain the search text. */
export function searchGeography(data: MapData | undefined, query: string): { name: string; features: MapFeature[] }[] {
    const term = query.trim().toLowerCase();
    if (term.length < 2 || !data) { return []; }
    const grouped = new Map<string, MapFeature[]>();
    for (const feature of data.features) {
        const { name, kind } = feature.properties;
        if (kind !== 'boundary' && name && name.toLowerCase().includes(term)) {
            const group = grouped.get(name) ?? [];
            group.push(feature);
            grouped.set(name, group);
        }
    }
    return Array.from(grouped, ([name, features]) => ({ name, features })).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 6);
}

/** Reads "latitude, longitude". */
export function parseCoordinates(query: string): { latitude: number; longitude: number } | null {
    const match = query.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    return match && { latitude: Number(match[1]), longitude: Number(match[2]) };
}
