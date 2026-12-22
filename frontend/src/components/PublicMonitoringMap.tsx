import { useCallback, useEffect, useState } from 'react';
import L from 'leaflet';
import type { Geometry } from 'geojson';
import { Camera, TrafficCone, Wind } from 'lucide-react';
import { MapVisual } from './MapVisual';
import { addPublicCameraLayer } from './PublicCameraLayer';
import { isDemoAuth } from '../auth';
import { isWithinMapBoundary } from '../data/mapCoverage';

type SourceId = 'traffic' | 'flood-cameras' | 'air-quality';
type MapLayerId = Exclude<SourceId, 'air-quality'>;
interface MapRecord { id: string; name: string; details: string[]; latitude: number | null; longitude: number | null; color: string }
interface SourceState { rows?: MapRecord[]; receivedAt?: string; error?: string; loading?: boolean }

const sources = [
    { id: 'traffic', label: 'Status lampu isyarat', source: 'PPK Technology', color: '#047857', icon: TrafficCone, symbol: '<rect x="8" y="2" width="8" height="20" rx="3"/><circle cx="12" cy="7" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="17" r="1"/>', url: 'https://mbdk.ppktechnology.org/' },
    { id: 'flood-cameras', label: 'Kamera banjir Klang', source: 'JPS Selangor', color: '#0369a1', icon: Camera, symbol: '<rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 10 6-3v10l-6-3z"/>', url: 'https://infobanjirjps.selangor.gov.my/camera-district.html?districtId=6&lang=en' },
    { id: 'air-quality', label: 'Indeks Pencemar Udara', source: 'APIMS · Jabatan Alam Sekitar', color: '#7e22ce', icon: Wind, symbol: '<path d="M3 8h12a3 3 0 1 0-3-3M2 12h17a3 3 0 1 1-3 3M4 16h5a3 3 0 1 1-3 3"/>', url: 'https://eqms.doe.gov.my/APIMS/main' },
] as const;
type MapSource = Extract<typeof sources[number], { id: MapLayerId }>;
const mapSources = sources.filter((source): source is MapSource => source.id !== 'air-quality');
const timestamp = new Intl.DateTimeFormat('ms-MY', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Kuala_Lumpur' });

function formatTime(value: unknown): string | undefined {
    return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? timestamp.format(new Date(value)) : undefined;
}

function hasCoordinates(row: MapRecord): row is MapRecord & { latitude: number; longitude: number } {
    return typeof row.latitude === 'number' && Number.isFinite(row.latitude) && Math.abs(row.latitude) <= 90
        && typeof row.longitude === 'number' && Number.isFinite(row.longitude) && Math.abs(row.longitude) <= 180
        && !(row.latitude === 0 && row.longitude === 0);
}

function normalizeRows(id: SourceId, rows: Record<string, unknown>[]): MapRecord[] {
    return rows.map((row, index) => {
        const coordinates = { latitude: typeof row.latitude === 'number' ? row.latitude : null, longitude: typeof row.longitude === 'number' ? row.longitude : null };
        if (id === 'traffic') {
            const status = row.status === 'active' ? 'Aktif' : row.status === 'inactive' ? 'Tidak aktif' : 'Status tidak diketahui';
            const alarm = row.alarmStatus === 'No Recent Alarm' ? 'Tiada alarm terkini' : typeof row.alarmStatus === 'string' ? row.alarmStatus : 'Tidak tersedia';
            return { ...coordinates, id: String(row.id ?? index), name: String(row.name ?? 'Persimpangan'), color: row.status === 'active' ? '#047857' : row.status === 'inactive' ? '#b91c1c' : '#64748b', details: [status, `Alarm: ${alarm}`, ...(typeof row.alarmDate === 'string' ? [`Waktu alarm: ${row.alarmDate}`] : [])] };
        }
        if (id === 'flood-cameras') {
            return { ...coordinates, id: String(row.id ?? index), name: String(row.name ?? 'Kamera banjir'), color: '#0369a1', details: [row.online === true ? 'Dalam talian' : row.online === false ? 'Luar talian' : 'Status tidak diketahui'] };
        }
        return { ...coordinates, id: String(row.station ?? index), name: `Stesen ${String(row.station ?? 'IPU')}`, color: '#7e22ce', details: [`IPU ${row.index}`, ...(typeof row.category === 'string' ? [row.category] : []), ...(formatTime(row.observedAt) ? [`Waktu bacaan: ${formatTime(row.observedAt)}`] : [])] };
    });
}

function popupFor(row: MapRecord, source: typeof sources[number]): HTMLElement {
    const popup = document.createElement('article');
    const title = document.createElement('strong');
    title.textContent = row.name;
    popup.append(title);
    for (const text of [...row.details, `Sumber: ${source.source}`]) {
        const line = document.createElement('p');
        line.textContent = text;
        popup.append(line);
    }
    const link = document.createElement('a');
    link.href = source.url;
    link.textContent = 'Lihat portal sumber (tab baharu)';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    popup.append(link);
    return popup;
}

export function PublicMonitoringMap() {
    const [map, setMap] = useState<L.Map | null>(null);
    const [boundaries, setBoundaries] = useState<Geometry[]>([]);
    const [states, setStates] = useState<Partial<Record<SourceId, SourceState>>>({});
    const [visible, setVisible] = useState<Record<MapLayerId, boolean>>({ traffic: true, 'flood-cameras': true });
    const [attempt, setAttempt] = useState(0);
    const [markers, setMarkers] = useState<Map<string, L.Marker>>(new Map());
    const onMapReady = useCallback((instance: L.Map, mapBoundaries: Geometry[]) => {
        if (isDemoAuth) { addPublicCameraLayer(instance); }
        setMap(instance);
        setBoundaries(mapBoundaries);
    }, []);
    const hasMapLocation = useCallback((row: MapRecord): row is MapRecord & { latitude: number; longitude: number } => hasCoordinates(row) && isWithinMapBoundary(row.latitude, row.longitude, boundaries), [boundaries]);

    useEffect(() => {
        const controller = new AbortController();
        const timers: ReturnType<typeof setTimeout>[] = [];
        async function load(id: SourceId) {
            setStates((current) => ({ ...current, [id]: { ...current[id], loading: true } }));
            try {
                const response = await fetch('/api/v1/public/monitoring/' + id, { headers: { Accept: 'application/json' }, signal: controller.signal, cache: 'no-store' });
                if (!response.ok) { throw new Error(response.status === 429 ? 'Had permintaan dicapai. Cuba sebentar lagi.' : 'Data sumber tidak dapat dimuatkan.'); }
                const result = await response.json() as { data?: Record<string, unknown>[]; meta?: { receivedAt?: string } };
                if (!Array.isArray(result.data) || result.data.some((row) => !row || typeof row !== 'object') || !formatTime(result.meta?.receivedAt)) { throw new Error('Format data sumber tidak dikenali.'); }
                const rows = normalizeRows(id, result.data);
                if (!controller.signal.aborted) { setStates((current) => ({ ...current, [id]: { rows, receivedAt: result.meta!.receivedAt } })); }
            } catch (cause) {
                if (!controller.signal.aborted) { setStates((current) => ({ ...current, [id]: { ...current[id], loading: false, error: cause instanceof Error ? cause.message : 'Sambungan sumber gagal.' } })); }
            } finally {
                if (!controller.signal.aborted) { timers.push(setTimeout(() => void load(id), 300_000)); }
            }
        }
        sources.forEach(({ id }) => void load(id));
        return () => { controller.abort(); timers.forEach(clearTimeout); };
    }, [attempt]);

    useEffect(() => {
        if (!map) { return; }
        const overlays: L.LayerGroup[] = [];
        const nextMarkers = new Map<string, L.Marker>();
        for (const source of mapSources) {
            if (!visible[source.id]) { continue; }
            const group = L.layerGroup().addTo(map);
            overlays.push(group);
            for (const row of states[source.id]?.rows ?? []) {
                if (!hasMapLocation(row)) { continue; }
                const marker = L.marker([row.latitude, row.longitude], {
                    title: `${source.label}: ${row.name}`,
                    icon: L.divIcon({ className: 'public-monitoring-pin', iconSize: [36, 36], iconAnchor: [18, 18], popupAnchor: [0, -20], html: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${source.symbol}</svg>` }),
                }).bindPopup(() => popupFor(row, source), { maxWidth: 280, autoPanPaddingTopLeft: [12, 80] }).addTo(group);
                marker.getElement()?.style.setProperty('--monitoring-pin-color', row.color);
                marker.getElement()?.setAttribute('aria-label', `${source.label}: ${row.name}`);
                nextMarkers.set(`${source.id}:${row.id}`, marker);
            }
        }
        setMarkers(nextMarkers);
        return () => { overlays.forEach((layer) => layer.remove()); };
    }, [map, states, visible, hasMapLocation]);

    const controls = <div className="grid gap-3">
        <div><h2 className="text-sm font-bold">Pemantauan Awam</h2><p className="mt-1 text-xs">Pilih lapisan atau lokasi untuk melihat maklumat.</p></div>
        {mapSources.map(({ id, label, color, icon: Icon, source, url }) => {
            const state = states[id];
            const located = state?.rows?.filter(hasMapLocation).length ?? 0;
            const unlocated = state?.rows?.filter((row) => !hasCoordinates(row)).length ?? 0;
            const outside = boundaries.length ? state?.rows?.filter((row) => hasCoordinates(row) && !hasMapLocation(row)).length ?? 0 : 0;
            return <fieldset className="min-w-0 rounded-lg border border-slate-300 px-3 pb-2 text-xs" key={id}>
                <legend className="sr-only">{label}</legend>
                <label className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
                    <input checked={visible[id]} type="checkbox" onChange={({ currentTarget: { checked } }) => setVisible((current) => ({ ...current, [id]: checked }))} />
                    <Icon aria-hidden="true" className="shrink-0" size={16} style={{ color }} />{label}
                </label>
                {id === 'traffic' && <p className="mb-2 flex flex-wrap gap-x-3 gap-y-1">{[['#047857', 'Aktif'], ['#b91c1c', 'Tidak aktif'], ['#64748b', 'Tidak diketahui']].map(([tone, text]) => <span className="flex items-center gap-1" key={text}><span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: tone }} />{text}</span>)}</p>}
                {!state?.rows && !state?.error && <p role="status">Memuatkan…</p>}
                {state?.error && <p role="status">{state.error}{state.rows && ' Data terakhir dipaparkan.'}</p>}
                {state?.rows && <>
                    <p>{located} penanda{unlocated > 0 && ` · ${unlocated} tanpa koordinat`}{outside > 0 && ` · ${outside} lokasi perlu disahkan`}</p>
                    {!state.rows.length && <p className="mt-1">Tiada rekod daripada sumber.</p>}
                    {!!state.rows.length && <details className="mt-1">
                        <summary className="min-h-11 cursor-pointer py-3 font-medium">Senarai {id === 'flood-cameras' ? 'kamera' : 'lokasi'} ({state.rows.length})</summary>
                        <ul className="max-h-52 divide-y divide-slate-200 overflow-y-auto overscroll-contain">
                            {state.rows.map((row) => <li className="py-2" key={row.id}>
                                {hasMapLocation(row) ? <button className="w-full rounded text-left font-semibold underline underline-offset-2 disabled:opacity-60" disabled={!visible[id] || !markers.has(`${id}:${row.id}`)} onClick={() => { const marker = markers.get(`${id}:${row.id}`); if (marker && map) { map.setView(marker.getLatLng(), 15, { animate: false }); marker.openPopup(); } }} type="button">{row.name}</button> : <p className="font-semibold">{row.name}</p>}
                                {row.details.map((detail, index) => <p className="mt-1 break-words" key={index}>{detail}</p>)}
                                {!hasCoordinates(row) && <p className="mt-1 text-slate-500">Koordinat belum tersedia · senarai sahaja</p>}
                                {hasCoordinates(row) && !hasMapLocation(row) && <p className="mt-1 text-amber-800">{boundaries.length ? 'Koordinat sumber di luar liputan Klang · lokasi perlu disahkan' : 'Menunggu pengesahan liputan peta'} · senarai sahaja</p>}
                            </li>)}
                        </ul>
                        <a className="mt-1 inline-flex min-h-11 items-center underline underline-offset-2" href={url} target="_blank" rel="noopener noreferrer">{source}<span className="sr-only"> (tab baharu)</span></a>
                        {state.receivedAt && <p className="text-[10px] text-slate-500">Data diterima {formatTime(state.receivedAt)}</p>}
                    </details>}
                </>}
                {!state?.rows?.length && <a className="mt-1 inline-flex min-h-11 items-center underline underline-offset-2" href={url} target="_blank" rel="noopener noreferrer">{source}<span className="sr-only"> (tab baharu)</span></a>}
            </fieldset>;
        })}
        {mapSources.some(({ id }) => states[id]?.error) && <button className="min-h-11 rounded border border-slate-400 px-3 text-xs font-semibold disabled:opacity-60" disabled={sources.some(({ id }) => states[id]?.loading)} onClick={() => setAttempt((value) => value + 1)} type="button">Cuba semula data pemantauan</button>}
    </div>;

    const air = states['air-quality'];
    const reading = air?.rows?.[0];
    return <div className="flex h-full min-h-0 flex-col bg-slate-50">
        <section aria-labelledby="public-air-quality-title" className="mx-3 my-2 flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 sm:mx-4">
            <h2 className="flex items-center gap-2 text-xs font-bold" id="public-air-quality-title"><Wind aria-hidden="true" className="text-violet-700" size={18} />Indeks Pencemar Udara Klang</h2>
            {reading && <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><strong className="text-2xl font-bold tabular-nums">{reading.details[0]}</strong><span className="text-xs text-slate-600">{reading.details.slice(1).join(' · ')}</span></div>}
            {!air?.rows && !air?.error && <p className="text-xs" role="status">Memuatkan bacaan IPU…</p>}
            {air?.rows && !reading && <p className="text-xs">Tiada bacaan IPU daripada stesen Klang.</p>}
            {air?.error && <div className="flex flex-wrap items-center gap-2 text-xs"><p role="status">{air.error}{reading && ' Bacaan terakhir dipaparkan.'}</p><button className="min-h-11 rounded border border-slate-300 px-3 font-semibold disabled:opacity-60" disabled={air.loading} onClick={() => setAttempt((value) => value + 1)} type="button">Cuba semula IPU</button></div>}
            <a className="inline-flex min-h-11 items-center text-xs text-violet-800 underline underline-offset-2" href="https://eqms.doe.gov.my/APIMS/main" target="_blank" rel="noopener noreferrer">Sumber: APIMS<span className="sr-only"> (tab baharu)</span></a>
        </section>
        <div className="min-h-0 flex-1"><MapVisual fullScreen publicView onMapReady={onMapReady} layerControls={controls} /></div>
    </div>;
}
