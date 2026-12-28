import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Geometry } from 'geojson';
import { Layers3, LocateFixed, Pause, Play, Search, X } from 'lucide-react';
import { isDemoAuth } from '../auth';
import { loadGeography, parseCoordinates, searchGeography, type MapData, type MapFeature } from '../data/klangGeography';
import { retryNote, useAutomaticRetry } from '../services/automaticRetry';
import type { AerialLayer, InteractiveMap } from './klangInteractiveMap';
import { HardcodedIndicator } from './ui';
import './MapVisual.css';

const LOAD_TIMEOUT_MS = 20_000;

const layerLabels: [AerialLayer, string][] = [
    ['building', 'Bangunan 3D'],
    ['landmark', 'Mercu tanda'],
    ['boundary', 'Sempadan daerah'],
    ['road', 'Rangkaian jalan'],
    ['water', 'Sungai / terusan'],
    ['place', 'Nama tempat'],
];

const everyLayer: Record<AerialLayer, boolean> = { building: true, landmark: true, boundary: true, road: true, water: true, place: true };

interface AerialMapProps {
    publicView?: boolean;
    compact?: boolean;
    fullScreen?: boolean;
    /** Whether landmarks are shown from the start; they can always be switched on. */
    landmarks?: boolean;
    focusRoad?: string;
    /** Increases when the same road should be shown again. */
    focusRequest?: number;
    layerControls?: ReactNode;
    onMapReady: (map: InteractiveMap) => void;
    onGeography?: (boundaries: Geometry[]) => void;
    onUnavailable: () => void;
}

export function AerialMap({ publicView = false, compact = false, fullScreen = publicView, landmarks = true, focusRoad, focusRequest = 0, layerControls, onMapReady, onGeography, onUnavailable }: AerialMapProps) {
    const wrapper = useRef<HTMLDivElement>(null);
    const container = useRef<HTMLDivElement>(null);
    const scrollableLayers = useRef<HTMLDivElement>(null);
    const map = useRef<InteractiveMap | null>(null);
    const [ready, setReady] = useState(false);
    const [data, setData] = useState<MapData>();
    const [error, setError] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [query, setQuery] = useState('');
    const [message, setMessage] = useState('');
    const [layerMenu, setLayerMenu] = useState(false);
    const [visible, setVisible] = useState({ ...everyLayer, landmark: landmarks });
    const [rotating, setRotating] = useState(() => publicView && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const wantsRotation = useRef(rotating);

    useEffect(() => {
        let cancelled = false;
        const fail = () => {
            if (cancelled) { return; }
            cancelled = true;
            window.clearTimeout(deadline);
            onUnavailable();
        };
        const deadline = window.setTimeout(fail, LOAD_TIMEOUT_MS);
        void import('./klangInteractiveMap').then(({ createInteractiveMap }) => {
            if (cancelled || !container.current) { return; }
            const created = createInteractiveMap({
                container: container.current,
                rotating: wantsRotation.current,
                demoCameras: publicView && isDemoAuth,
                landmarks,
                onReady: () => {
                    window.clearTimeout(deadline);
                    setReady(true);
                    onMapReady(created);
                },
                onUnavailable: fail,
                onRotationEnd: () => setRotating(false),
                onPinOpen: () => {
                    setMessage('');
                    if (window.innerWidth < 640) { setLayerMenu(false); }
                },
            });
            map.current = created;
        }).catch(fail);
        return () => {
            cancelled = true;
            window.clearTimeout(deadline);
            map.current?.destroy();
            map.current = null;
            setReady(false);
        };
    }, [publicView, landmarks, onMapReady, onUnavailable]);

    // The page behind a staff map scrolls; over the map's own buttons the wheel should still zoom.
    useEffect(() => {
        const element = wrapper.current;
        if (!element) { return; }
        const zoomFromOverlay = (event: WheelEvent) => {
            if (event.target instanceof Node && (container.current?.contains(event.target) || scrollableLayers.current?.contains(event.target))) { return; }
            event.preventDefault();
            container.current?.querySelector('.maplibregl-canvas')?.dispatchEvent(new WheelEvent('wheel', event));
        };
        element.addEventListener('wheel', zoomFromOverlay, { passive: false });
        return () => element.removeEventListener('wheel', zoomFromOverlay);
    }, []);

    useEffect(() => {
        let active = true;
        loadGeography().then((dataset) => {
            if (!active) { return; }
            setData(dataset);
            onGeography?.(dataset.features.filter((feature) => feature.properties.kind === 'boundary').map((feature) => feature.geometry));
        }).catch(() => { if (active) { setError(true); } });
        return () => { active = false; };
    }, [attempt, onGeography]);

    useAutomaticRetry({ failed: error, loaded: !!data, retry: () => { setError(false); setAttempt((value) => value + 1); } });

    useEffect(() => { if (ready && data) { map.current?.setGeography(data); } }, [ready, data]);

    useEffect(() => {
        if (!focusRoad || !ready || !data) { return; }
        const matches = data.features.filter((feature) => feature.properties.kind === 'road' && feature.properties.name.toLowerCase() === focusRoad.toLowerCase());
        if (matches.length) { selectFeatures(matches[0].properties.name, matches); } else { setMessage(`${focusRoad} tiada dalam snapshot OSM.`); }
    }, [focusRoad, focusRequest, ready, data]);

    const searchable = ready && !!data;
    const results = searchGeography(data, query);

    function selectFeatures(name: string, features: MapFeature[]) {
        map.current?.selectFeatures(features);
        setQuery('');
        setMessage(name);
    }

    function submitSearch() {
        const point = parseCoordinates(query);
        if (point) {
            if (!map.current?.contains(point.latitude, point.longitude)) { setMessage('Koordinat di luar liputan peta Klang.'); return; }
            map.current.selectPoint(point.latitude, point.longitude, query.trim());
            setMessage(`Koordinat: ${query.trim()}`);
            setQuery('');
        } else if (results.length) {
            selectFeatures(results[0].name, results[0].features);
        } else {
            setMessage('Tiada padanan. Cari nama jalan / tempat atau latitud, longitud.');
        }
    }

    function toggleLayer(layer: AerialLayer) {
        map.current?.setLayer(layer, !visible[layer]);
        setVisible({ ...visible, [layer]: !visible[layer] });
    }

    function toggleRotation() {
        wantsRotation.current = !rotating;
        map.current?.setRotating(!rotating);
        setRotating(!rotating);
    }

    return (
        <div className={`klang-map ${publicView ? 'klang-map--public' : 'klang-map--operations'} klang-map--aerial relative isolate min-w-0 ${fullScreen ? 'h-full min-h-80' : compact ? 'h-72' : 'h-[420px] sm:h-[480px]'}`} data-map-state={ready ? 'ready' : 'loading'} ref={wrapper}>
            <div className="absolute inset-0"><div className="size-full" ref={container} /></div>
            <div className="map-search absolute left-3 top-3 z-[500] w-[min(280px,calc(100%-72px))]">
                <form className="map-surface flex items-center gap-2 rounded-lg p-2" onSubmit={(event) => { event.preventDefault(); submitSearch(); }}>
                    <Search aria-hidden="true" className="shrink-0" size={14} />
                    <input aria-label="Cari lokasi atau koordinat pada peta" autoComplete="off" className="min-w-0 flex-1 bg-transparent text-xs" disabled={!searchable} onChange={(event) => { setQuery(event.target.value); setMessage(''); }} placeholder="Cari jalan, tempat atau koordinat" value={query} />
                    <button aria-label="Cari pada peta" disabled={!searchable || !query.trim()} type="submit"><Search aria-hidden="true" className="mx-auto" size={16} /></button>
                    {query && <button aria-label="Kosongkan carian" onClick={() => setQuery('')} type="button"><X aria-hidden="true" className="mx-auto" size={14} /></button>}
                </form>
                {results.length > 0 && <ul className="map-surface mt-1 overflow-hidden rounded-lg">{results.map((result) => <li key={result.name}><button className="w-full px-3 py-2 text-left text-xs" onClick={() => selectFeatures(result.name, result.features)} type="button">{result.name}</button></li>)}</ul>}
            </div>
            <div className="absolute bottom-12 left-3 z-[500] flex items-end gap-2">
                <button aria-expanded={layerMenu} aria-label="Pilih lapisan peta" className="map-surface flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs font-medium" onClick={() => setLayerMenu((open) => !open)} type="button"><Layers3 aria-hidden="true" size={16} />Legenda</button>
                <button aria-label="Papar seluruh daerah Klang" className="map-surface flex size-11 items-center justify-center rounded-lg" disabled={!ready} onClick={() => { map.current?.showAll(); setMessage(''); setQuery(''); }} type="button"><LocateFixed aria-hidden="true" size={16} /></button>
                <button aria-label={rotating ? 'Jeda putaran peta' : 'Putar peta'} className="map-surface flex size-11 items-center justify-center rounded-lg" onClick={toggleRotation} type="button">{rotating ? <Pause aria-hidden="true" size={16} /> : <Play aria-hidden="true" size={16} />}</button>
            </div>
            {layerMenu && <div className={`map-surface absolute bottom-24 left-3 z-[500] w-[min(18rem,calc(100vw-64px))] overflow-y-auto overscroll-contain rounded-lg p-3 ${compact ? 'max-h-[calc(100%-7rem)]' : 'max-h-[min(28rem,calc(100%-11rem))]'}`} onKeyDown={(event) => { if (event.key === 'Escape') { setLayerMenu(false); } }} ref={scrollableLayers}>
                {layerControls}
                <fieldset className={layerControls ? 'mt-3 border-t border-current/25 pt-2' : undefined}>
                    <legend className="sr-only">Lapisan peta asas</legend>
                    {layerLabels.map(([layer, label]) => <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs" key={layer}><input checked={visible[layer]} disabled={!ready} onChange={() => toggleLayer(layer)} type="checkbox" />{label}</label>)}
                </fieldset>
            </div>}
            {data && <div className="map-surface absolute bottom-12 right-3 z-[400] flex items-center gap-2 rounded-lg p-1.5 text-[10px] sm:px-3 sm:py-2">
                <HardcodedIndicator label="Sempadan, nama tempat dan mercu tanda daripada data statik" />
                <div className="hidden sm:block">
                    <p className="font-semibold">{publicView ? 'Peta Awam 3D' : 'Peta Operasi 3D'} · Daerah Klang</p>
                    <p className="mt-1">Warna jalan bukan status trafik</p>
                    <p className="mt-1">Ketinggian bangunan dibesarkan</p>
                </div>
            </div>}
            {message && <p className="map-surface absolute left-3 top-20 z-[490] max-w-[calc(100%-72px)] rounded-lg px-3 py-2 text-xs" role="status">{message}</p>}
            {(error || !ready) && <div className="map-surface absolute inset-x-6 top-1/2 z-[600] mx-auto max-w-sm rounded-xl p-4 text-center text-xs" role={error ? 'alert' : 'status'}>{error
                ? <p>Data peta tidak dapat dimuatkan. {retryNote}</p>
                : 'Memuatkan peta 3D daerah Klang…'}</div>}
        </div>
    );
}
