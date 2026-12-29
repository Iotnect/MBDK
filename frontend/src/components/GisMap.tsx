import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { canAccessModule, useAuth } from '../auth';
import { facilityGroups } from '../data/gisFacilities';
import { retryNote, useAutomaticRetry } from '../services/automaticRetry';
import { OperationsMap } from './OperationsMap';
import type { TileDetails, TileId, TileStatus } from './gisTiles';
import { isPlanned, type GisSceneLayer, type GisView } from './gisView';
import type { InteractiveMap } from './klangInteractiveMap';
import { OUTDATED, UNAUTHORIZED, fetchGis, useGisLayers, type GisFeature, type GisLayerState } from './useGisLayers';

type LayerId = 'district' | 'council' | 'signals' | 'flood-hotspots';
interface LegendEntry { category?: string | null; color?: string | null; total: number }

const layers: { id: LayerId; label: string; color: string; description: string }[] = [
    { id: 'district', label: 'Sempadan Daerah Klang', color: '#3b82f6', description: 'Sempadan daerah rasmi GIS MBDK' },
    { id: 'council', label: 'Sempadan MBDK', color: '#a855f7', description: 'Sempadan pentadbiran GIS MBDK' },
    { id: 'signals', label: 'Lampu isyarat', color: '#eab308', description: 'Lokasi aset dalam GIS MBDK' },
    { id: 'flood-hotspots', label: 'Hotspot banjir', color: '#ef4444', description: 'Kawasan hotspot direkodkan dalam GIS MBDK' },
];
const drawingOrder: LayerId[] = ['district', 'council', 'flood-hotspots', 'signals'];
const mapLayers = drawingOrder.map((id) => layers.find((layer) => layer.id === id)!);
const boundaryLayers: LayerId[] = ['district', 'council'];

const unknownZoningColor = '#aaaaaa';
interface TileLayer { id: TileId; label: string; color: string; otherColor: string }
const zoningLayer: TileLayer = { id: 'zoning', label: 'Zoning (RT MBDK 2035)', color: '#ffa17a', otherColor: unknownZoningColor };
const lotLayer: TileLayer = { id: 'lots', label: 'Lot JUPEM 2024', color: '#ff5500', otherColor: '#ff5500' };

const cctvColor = '#111827';
const cctvPath = 'gis-features/cctv';
const facilities = facilityGroups.flatMap(({ color, categories }) => categories.map((category) => ({ ...category, color })));
const defaultFacilities = ['balai-polis', 'balai-bomba', 'hospital', 'dewan-komuniti'];
const facilityPath = (id: string) => 'gis-facilities/' + id;

const detailLabels: [string, string][] = [
    ['number', 'No. / kod'], ['type', 'Jenis'], ['status', 'Status tapak'], ['location', 'Lokasi'], ['route', 'Laluan'],
    ['hectares', 'Keluasan (hektar)'], ['lot', 'No. lot'], ['gazette', 'No. warta'], ['purpose', 'Tujuan pemantauan'], ['owner', 'Pemilik'],
    ['district', 'Kawasan IPD'], ['agency', 'Sumber data'], ['updated', 'Rekod dikemas kini'],
];

function gisPopup(title: string, description: string, details: [string, unknown][], note?: string): HTMLElement {
    const popup = document.createElement('div');
    popup.className = 'gis-popup';
    const heading = document.createElement('strong');
    heading.textContent = title;
    const summary = document.createElement('p');
    summary.textContent = description;
    popup.append(heading, summary);
    const known = details.filter(([, value]) => value !== null && value !== undefined && value !== '');
    if (known.length) {
        const list = document.createElement('dl');
        known.forEach(([label, value]) => {
            const term = document.createElement('dt');
            term.textContent = label;
            const text = document.createElement('dd');
            text.textContent = String(value);
            list.append(term, text);
        });
        popup.append(list);
    }
    if (note) {
        const extra = document.createElement('p');
        extra.textContent = note;
        popup.append(extra);
    }
    return popup;
}

function recordPopup(feature: GisFeature, label: string, note?: string): HTMLElement {
    const { name, type } = feature.properties;
    const details = detailLabels.map(([key, text]): [string, unknown] => [text, feature.properties[key]]);
    return gisPopup(name || type || label, label, details, details.some(([, value]) => value) ? note : ['Butiran lain tidak direkodkan di sumber.', note].filter(Boolean).join(' '));
}

const number = (value: number) => value.toLocaleString('ms-MY', { maximumFractionDigits: 4 });
const receivedAt = (value: string) => new Date(value).toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur' });

function parcelPopup({ zoning: zone, lots: lot }: Partial<Record<TileId, TileDetails>>): HTMLElement | null {
    if (!zone && !lot) { return null; }
    const popup = document.createElement('div');
    if (zone) {
        popup.append(gisPopup(String(zone.category ?? 'Kategori tidak direkodkan'), 'Zoning Rancangan Tempatan MBDK 2035', [
            ['Jenis', zone.type], ['Perincian', zone.detail === zone.type ? null : zone.detail], ['Status', zone.status], ['No. lot', zone.lot],
            ['Keluasan (hektar)', typeof zone.hectares === 'number' ? number(zone.hectares) : null], ['Tahun data', zone.year],
        ], zone.year || zone.type ? undefined : 'Zum masuk untuk butiran setiap lot.'));
    }
    if (lot) {
        popup.append(gisPopup(lot.lot ? `Lot ${String(lot.lot)}` : 'Lot tanpa nombor', 'Lot JUPEM 2024', [
            ['No. PA', lot.plan], ['UPI', lot.upi],
            ['Keluasan', typeof lot.area === 'number' ? `${number(lot.area)} ${lot.unit ? String(lot.unit) : '(unit tidak direkodkan)'}` : null],
            ['Rekod dikemas kini', lot.updated],
        ], Object.keys(lot).length ? undefined : 'Butiran tidak direkodkan di sumber.'));
    }
    return popup;
}

function LayerStatus({ state, shown }: { state?: GisLayerState; shown: boolean }) {
    const missing = state?.data?.features.filter(({ geometry }) => !geometry).length ?? 0;
    return <p className="opacity-80" role={state?.error ? 'status' : undefined}>
        {state?.data ? `${state.data.features.length} rekod · diterima ${receivedAt(state.data.receivedAt)}` : state?.loading || !state?.error ? 'Memuatkan…' : ''}
        {missing > 0 && ` · ${missing} rekod tanpa lokasi sah tidak dipaparkan`}
        {state?.error && ` ${state.error}${state.data && shown ? ' Data terakhir dipaparkan.' : ''}${state.error === UNAUTHORIZED ? '' : ` ${retryNote}`}`}
    </p>;
}

function FacilityMark({ color, shape }: { color: string; shape?: string }) {
    return shape
        ? <svg aria-hidden="true" className="size-5 shrink-0 overflow-visible" viewBox="-1 -1 26 26"><path d={shape} fill={color} fillRule="evenodd" paintOrder="stroke" stroke="#fff" strokeLinejoin="round" strokeWidth="3" /></svg>
        : <span aria-hidden="true" className="h-1 w-5 shrink-0 rounded-full" style={{ backgroundColor: color }} />;
}

function Toggle({ label, color, mark, checked, onChange }: { label: string; color: string; mark?: ReactNode; checked: boolean; onChange: (checked: boolean) => void }) {
    return <label className="flex min-h-11 cursor-pointer items-center gap-2 font-medium">
        <input type="checkbox" checked={checked} onChange={({ currentTarget }) => onChange(currentTarget.checked)} />
        {mark ?? <span aria-hidden="true" className="inline-block size-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />}
        {label}
    </label>;
}

/** One prepared layer: its legend names the version of the tiles, and both are replaced together. */
function useTileLayer(view: GisView | null, { id, otherColor }: TileLayer) {
    const [visible, setVisible] = useState(false);
    const [legend, setLegend] = useState<{ entries?: LegendEntry[]; version?: string; error?: string }>({});
    const [attempt, setAttempt] = useState(0);
    const [status, setStatus] = useState<TileStatus>();
    const { entries, version, error } = legend;

    useEffect(() => {
        if (!visible) { return; }
        const controller = new AbortController();
        setLegend({});
        fetchGis<LegendEntry>('gis-' + id, controller.signal).then(({ data, receivedAt: received }) => {
            if (!controller.signal.aborted) { setLegend({ entries: data, version: received }); }
        }).catch((cause: unknown) => {
            if (!controller.signal.aborted) { setLegend({ error: cause instanceof Error ? cause.message : 'Sambungan GIS gagal.' }); }
        });
        return () => controller.abort();
    }, [id, visible, attempt]);

    useEffect(() => {
        if (!view || !visible || !entries || !version) { return; }
        view.setTiles(id, {
            colors: entries.flatMap(({ category, color: fill }) => category && fill ? [{ category, color: fill }] : []),
            otherColor, version, report: setStatus,
        });
        return () => {
            view.setTiles(id, null);
            setStatus(undefined);
        };
    }, [view, id, visible, entries, version, otherColor]);

    const reload = () => setAttempt((value) => value + 1);
    useAutomaticRetry({ failed: visible && Boolean(error) && error !== UNAUTHORIZED, loaded: Boolean(entries), retry: reload });
    useAutomaticRetry({
        failed: visible && Boolean(status?.failed) && !status?.loading && status?.error !== UNAUTHORIZED,
        loaded: visible && Boolean(status) && !status?.failed && !status?.loading,
        retry: () => { if (status?.error === OUTDATED) { reload(); } else { view?.retryTiles(id); } },
    });

    return { visible, setVisible, entries, version, error, status };
}

function TileLayerCard({ layer: { label, color }, state: { visible, setVisible, entries, version, error, status }, view, closeEnough }: { layer: TileLayer; state: ReturnType<typeof useTileLayer>; view: GisView | null; closeEnough: boolean }) {
    function message() {
        const problem = error ?? status?.error;
        if (problem === UNAUTHORIZED) { return problem; }
        if (error) { return `${error} ${retryNote}`; }
        if (!status || status.loading || !version) { return 'Memuatkan kawasan peta…'; }
        if (problem === OUTDATED) { return `${problem} ${retryNote}`; }
        if (status.failed) { return `${status.failed} bahagian peta gagal dimuatkan. ${retryNote}`; }
        return `Salinan data GIS diambil ${receivedAt(version)}${closeEnough ? '' : ' · zum masuk untuk pecahan setiap lot'}`;
    }

    const categories = entries?.filter(({ category }) => category !== undefined) ?? [];
    return <div className={cardClass}>
        <Toggle checked={visible} color={color} label={label} onChange={setVisible} />
        {visible && <>
            <p className="opacity-80" role="status">{message()}</p>
            {!closeEnough && <button className="mt-2 min-h-11 rounded border border-current px-3 py-2 text-xs disabled:opacity-60" disabled={!view} onClick={() => view?.zoomToParcels()} type="button">Zum masuk</button>}
            {categories.length > 0 && <ul aria-label="Petunjuk zoning" className="mt-2 grid gap-1">
                {categories.map(({ category, color: fill, total }) => <li className="flex items-center gap-2" key={category ?? 'none'}>
                    <span aria-hidden="true" className="inline-block size-3 shrink-0 border border-slate-700" style={{ backgroundColor: fill ?? unknownZoningColor }} />
                    <span className="min-w-0 flex-1">{category ?? 'Kategori tidak direkodkan'}</span>
                    <span className="tabular-nums opacity-80">{number(total)}</span>
                </li>)}
            </ul>}
        </>}
    </div>;
}

const cardClass = 'rounded-lg border border-slate-500/40 px-3 pb-2 text-xs';

export function GisMap({ controlsInMap = false, fillHeight = false }: { controlsInMap?: boolean; fillHeight?: boolean }) {
    const { role } = useAuth();
    const canViewCctv = canAccessModule(role, ['enforcement', 'it']);
    const [view, setView] = useState<GisView | null>(null);
    const [visible, setVisible] = useState<Record<LayerId, boolean>>({ district: true, council: true, signals: true, 'flood-hotspots': true });
    const [cctvVisible, setCctvVisible] = useState(false);
    const [facilitiesVisible, setFacilitiesVisible] = useState(false);
    const [selected, setSelected] = useState(defaultFacilities);
    const [closeEnough, setCloseEnough] = useState(false);
    const zoning = useTileLayer(view, zoningLayer);
    const lots = useTileLayer(view, lotLayer);

    const showCctv = canViewCctv && cctvVisible;
    const paths = [
        ...layers.map(({ id }) => 'gis-features/' + id),
        ...(showCctv ? [cctvPath] : []),
        ...(facilitiesVisible ? selected.map(facilityPath) : []),
    ];
    const states = useGisLayers(paths);

    const onMapChange = useCallback((map: InteractiveMap | null) => {
        setView(map ? map.showGis({ onCloseEnough: setCloseEnough, describeParcel: parcelPopup }) : null);
    }, []);

    const scene = useMemo<GisSceneLayer[]>(() => {
        const featuresOf = (path: string) => states[path]?.data?.features;
        const shown: GisSceneLayer[] = [];
        mapLayers.forEach(({ id, color, label, description }) => {
            const features = featuresOf('gis-features/' + id);
            if (!visible[id] || !features) { return; }
            shown.push({
                key: id, color, features,
                role: id === 'signals' ? 'point' : boundaryLayers.includes(id) ? 'boundary' : 'area',
                outline: '#1e293b',
                width: id === 'signals' ? 7 : id === 'flood-hotspots' ? 2 : 3,
                dashed: id === 'district',
                popup: (feature) => gisPopup(String(feature.properties.LOKASI || feature.properties.nam || label), description, []),
            });
        });
        facilities.filter(({ id }) => facilitiesVisible && selected.includes(id)).forEach(({ id, label, color, shape, corridor }) => {
            const features = featuresOf(facilityPath(id));
            if (features) {
                shown.push({ key: id, role: 'facility', color, shape, width: 6, corridor, features, popup: (feature) => recordPopup(feature, label, isPlanned(feature) ? 'Tapak rezab atau cadangan, bukan kemudahan sedia ada.' : undefined) });
            }
        });
        const cameras = featuresOf(cctvPath);
        if (showCctv && cameras) {
            shown.push({ key: 'cctv', role: 'point', color: cctvColor, outline: '#22d3ee', width: 6, features: cameras, popup: (feature) => recordPopup(feature, 'Lokasi CCTV dalam GIS MBDK', 'Lokasi sahaja. Rekod ini belum dipadankan dengan kamera siaran langsung DSS.') });
        }
        return shown;
    }, [states, visible, facilitiesVisible, selected, showCctv]);
    useEffect(() => { view?.setLayers(scene); }, [view, scene]);

    const controls = <fieldset className={controlsInMap ? 'grid gap-2' : 'grid gap-2 sm:grid-cols-2'}>
        <legend className={controlsInMap ? 'mb-2 text-xs font-semibold' : 'sr-only'}>Lapisan GIS MBDK</legend>
        {layers.map(({ id, label, color }) => <div className={cardClass} key={id}>
            <Toggle checked={visible[id]} color={color} label={label} onChange={(checked) => setVisible((current) => ({ ...current, [id]: checked }))} />
            <LayerStatus shown={visible[id]} state={states['gis-features/' + id]} />
        </div>)}
        <TileLayerCard closeEnough={closeEnough} layer={zoningLayer} state={zoning} view={view} />
        <TileLayerCard closeEnough={closeEnough} layer={lotLayer} state={lots} view={view} />
        <div className={cardClass}>
            <Toggle checked={facilitiesVisible} color="#475569" label="Kemudahan awam" onChange={setFacilitiesVisible} />
            {facilitiesVisible && <>
                <p className="opacity-80">{selected.length ? `${selected.length} daripada ${facilities.length} jenis dipilih · putih / garis putus-putus = rezab / cadangan` : 'Pilih sekurang-kurangnya satu jenis kemudahan.'}</p>
                {facilityGroups.map(({ label, color, categories }) => {
                    const chosen = categories.filter(({ id }) => selected.includes(id)).length;
                    return <details className="border-t border-slate-500/40" key={label} open={categories.some(({ id }) => defaultFacilities.includes(id))}>
                        <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-medium">
                            <span aria-hidden="true" className="inline-block size-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                            <span className="flex-1">{label}</span>
                            <span className="tabular-nums opacity-80">{chosen}/{categories.length}</span>
                        </summary>
                        {categories.map(({ id, label: name, shape }) => <div className="pb-1 pl-2" key={id}>
                            <Toggle checked={selected.includes(id)} color={color} label={name} mark={<FacilityMark color={color} shape={shape} />} onChange={(checked) => setSelected((current) => checked ? [...current, id] : current.filter((other) => other !== id))} />
                            {selected.includes(id) && <LayerStatus shown state={states[facilityPath(id)]} />}
                        </div>)}
                    </details>;
                })}
            </>}
        </div>
        {canViewCctv && <div className={cardClass}>
            <Toggle checked={cctvVisible} color={cctvColor} label="Lokasi CCTV Klang Selatan" onChange={setCctvVisible} />
            {cctvVisible && <LayerStatus shown state={states[cctvPath]} />}
        </div>}
        {controlsInMap && <p className="border-t border-slate-500/40 pt-2 text-xs">Sumber GIS MBDK · Hotspot menunjukkan rekod kawasan, status banjir semasa perlu disahkan dengan JPS.</p>}
    </fieldset>;

    return <div className={fillHeight ? 'flex min-h-0 flex-1 flex-col' : 'grid gap-3'}>
        <div className={fillHeight ? 'min-h-0 flex-1' : 'h-[max(26rem,70vh)]'}><OperationsMap fullScreen layerControls={controlsInMap ? controls : undefined} onMapChange={onMapChange} /></div>
        {!controlsInMap && <div className="px-4 pb-3">{controls}</div>}
        {!controlsInMap && <p className="px-4 pb-3 text-xs text-slate-400 light:text-slate-600">Sumber GIS MBDK · Hotspot menunjukkan rekod kawasan, status banjir semasa perlu disahkan dengan JPS.</p>}
    </div>;
}
