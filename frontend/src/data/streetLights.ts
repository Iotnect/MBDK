/** Active controllers only; the endpoint also counts inactive ones, which the dashboard does not show. */
export interface StreetLightOverview {
    enabled: number;
    online: number;
    offline: number;
    lighting: { total: number; lit: number; rate: number | null };
    offlineControllers: { off: number; unknown: number; other: number } | null;
}
