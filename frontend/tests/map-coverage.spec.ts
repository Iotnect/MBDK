import { expect, test } from '@playwright/test';
import type { Geometry } from 'geojson';
import { isWithinMapBoundary } from '../src/data/mapCoverage';

test('map coverage respects polygon holes and separate islands', () => {
    const boundary: Geometry = { type: 'MultiPolygon', coordinates: [
        [[[101, 3], [102, 3], [102, 4], [101, 4], [101, 3]], [[101.4, 3.4], [101.6, 3.4], [101.6, 3.6], [101.4, 3.6], [101.4, 3.4]]],
        [[[100, 2], [100.2, 2], [100.2, 2.2], [100, 2.2], [100, 2]]],
    ] };
    expect(isWithinMapBoundary(3.1, 101.1, [boundary])).toBe(true);
    expect(isWithinMapBoundary(3.5, 101.5, [boundary])).toBe(false);
    expect(isWithinMapBoundary(2.1, 100.1, [boundary])).toBe(true);
    expect(isWithinMapBoundary(3.2, 100.8, [boundary])).toBe(false);
    expect(isWithinMapBoundary(3.1, 101.1, [])).toBe(false);
});
