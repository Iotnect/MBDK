/** The cellular LCU tab of SB Lighting's Device Overview screen. */
export interface StreetLightOverview {
    total: number;
    enabled: number;
    inactive: number;
    online: number;
    offline: number;
    onlineRate: number | null;
    lighting: { total: number; lit: number; rate: number | null };
    onlineControllers: { single: number; dual: number } | null;
    offlineControllers: { off: number; unknown: number; other: number } | null;
}
