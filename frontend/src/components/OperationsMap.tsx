import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AerialMap } from './AerialMap';
import type { InteractiveMap } from './klangInteractiveMap';
import type { MapOverlay } from './mapOverlays';
import type { MonitoringPin } from './monitoringPins';

interface OperationsMapProps {
    compact?: boolean;
    fullScreen?: boolean;
    focusRoad?: string;
    focusRequest?: number;
    layerControls?: ReactNode;
    /** Must keep a stable identity until the data changes. */
    overlays?: MapOverlay[];
    /** Must keep a stable identity until the data changes. */
    pins?: MonitoringPin[];
}

/** The 3D map of the staff pages. */
export function OperationsMap({ compact = false, fullScreen = false, focusRoad, focusRequest, layerControls, overlays, pins }: OperationsMapProps) {
    const [map, setMap] = useState<InteractiveMap | null>(null);
    const [failed, setFailed] = useState(false);
    const fitted = useRef<InteractiveMap | null>(null);
    const onUnavailable = useCallback(() => {
        setMap(null);
        setFailed(true);
    }, []);

    useEffect(() => { if (overlays) { map?.showOverlays(overlays); } }, [map, overlays]);

    useEffect(() => {
        if (!map || !pins) { return; }
        map.showPins(pins);
        if (pins.length && fitted.current !== map) {
            fitted.current = map;
            map.fitPins();
        }
    }, [map, pins]);

    if (failed) {
        return <div className={`flex flex-col items-center justify-center gap-3 p-4 text-center text-sm text-slate-300 light:text-slate-700 ${fullScreen ? 'h-full min-h-80' : compact ? 'h-72' : 'h-[420px] sm:h-[480px]'}`} role="alert">
            <p>Peta 3D tidak dapat dimuatkan. Semak sambungan internet dan pastikan pelayar ini menyokong WebGL.</p>
            <button className="min-h-11 rounded border border-current px-4 text-xs font-semibold" onClick={() => setFailed(false)} type="button">Cuba semula</button>
        </div>;
    }

    // Landmarks would crowd a small map and lie over MBDK's own points.
    return <AerialMap compact={compact} focusRequest={focusRequest} focusRoad={focusRoad} fullScreen={fullScreen} landmarks={!compact && !overlays} layerControls={layerControls} onMapReady={setMap} onUnavailable={onUnavailable} />;
}
