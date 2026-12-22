import type { Geometry, Position } from 'geojson';

function isInsideRing(longitude: number, latitude: number, ring: Position[]): boolean {
    let inside = false;
    for (let current = 0, previous = ring.length - 1; current < ring.length; previous = current++) {
        const [currentLongitude, currentLatitude] = ring[current];
        const [previousLongitude, previousLatitude] = ring[previous];
        if ((currentLatitude > latitude) !== (previousLatitude > latitude)
            && longitude < (previousLongitude - currentLongitude) * (latitude - currentLatitude) / (previousLatitude - currentLatitude) + currentLongitude) {
            inside = !inside;
        }
    }
    return inside;
}

function isInsidePolygon(longitude: number, latitude: number, rings: Position[][]): boolean {
    const [outline, ...holes] = rings;
    return !!outline && isInsideRing(longitude, latitude, outline) && !holes.some((ring) => isInsideRing(longitude, latitude, ring));
}

export function isWithinMapBoundary(latitude: number, longitude: number, boundaries: Geometry[]): boolean {
    return boundaries.some((geometry) => {
        if (geometry.type === 'Polygon') { return isInsidePolygon(longitude, latitude, geometry.coordinates); }
        if (geometry.type === 'MultiPolygon') { return geometry.coordinates.some((polygon) => isInsidePolygon(longitude, latitude, polygon)); }
        return false;
    });
}
