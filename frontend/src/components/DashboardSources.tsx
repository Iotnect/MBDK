import { useCallback, useEffect, useState, type ReactNode } from 'react';
import L from 'leaflet';
import { CloudSun, MapPinned, TrafficCone, Waves, Wind } from 'lucide-react';
import { MapVisual } from './MapVisual';
import { isDemoAuth } from '../auth';
import type { ApiEnvelope } from '../services/api';
import { Panel, SourceFooter, StatusBadge } from './ui';

const sources = {
    weather: { name: 'MET Malaysia / data.gov.my', title: 'Ramalan cuaca Klang', url: 'https://developer.data.gov.my/realtime-api/weather', link: 'Rujukan MET Malaysia', icon: CloudSun, iconColor: 'text-amber-400 light:text-amber-700' },
    gis: { name: 'ArcGIS MBDK', title: 'Katalog lapisan GIS', url: 'https://gesweb.mpklang.gov.my/portal/apps/webappviewer/index.html?id=ea886e0dd157448c953128f6b7cb3196', link: 'Buka peta GIS MBDK', icon: MapPinned, iconColor: 'text-cyan-400 light:text-cyan-700' },
    traffic: { name: 'PPK Technology', title: 'Status persimpangan', url: 'https://mbdk.ppktechnology.org/', link: 'Buka portal PPK', icon: TrafficCone, iconColor: 'text-emerald-400 light:text-emerald-700' },
    'flood-cameras': { name: 'Info Banjir JPS Selangor', title: 'Kamera banjir daerah Klang', url: 'https://infobanjirjps.selangor.gov.my/camera-district.html?districtId=6&lang=en', link: 'Lihat imej kamera di portal JPS', icon: Waves, iconColor: 'text-blue-400 light:text-blue-700' },
    'air-quality': { name: 'APIMS · Jabatan Alam Sekitar', title: 'Indeks Pencemar Udara Klang', url: 'https://eqms.doe.gov.my/APIMS/main', link: 'Buka portal APIMS', icon: Wind, iconColor: 'text-violet-400 light:text-violet-700' },
};

const dateLabel = new Intl.DateTimeFormat('ms-MY', { day: 'numeric', month: 'short', weekday: 'short', timeZone: 'Asia/Kuala_Lumpur' });
const timestampLabel = new Intl.DateTimeFormat('ms-MY', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Kuala_Lumpur' });
const linkClass = 'inline-flex min-h-11 items-center rounded px-1 text-sm font-medium text-cyan-300 underline underline-offset-4 light:text-cyan-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500';
const messageClass = 'px-4 py-3 text-sm text-slate-300 light:text-slate-700';
const listClass = 'divide-y divide-slate-700/50 px-4 text-sm text-slate-200 light:divide-slate-300/60 light:text-slate-800';

function SourceLink({ url, children }: { url: string; children: ReactNode }) {
    return <a className={linkClass} href={url} rel="noopener noreferrer" target="_blank">{children}</a>;
}

function SourcePanel<T>({ resource, empty, children, showLink = true }: {
    showLink?: boolean;
    resource: keyof typeof sources;
    empty: string;
    children: (rows: T[]) => ReactNode;
}) {
    const source = sources[resource];
    const Icon = source.icon;
    const [result, setResult] = useState<ApiEnvelope<T[]> | null>(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        if (isDemoAuth) { return; }
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout>;
        async function load() {
            try {
                const response = await fetch('/api/v1/dashboard/' + resource, {
                    headers: { Accept: 'application/json' }, signal: controller.signal, cache: 'no-store',
                });
                const messages: Record<number, string> = {
                    401: 'Sesi telah tamat. Sila log masuk semula.',
                    403: 'Akaun ini tiada akses kepada sumber ini.',
                    404: 'Endpoint dashboard belum tersedia pada pelayan.',
                    429: 'Had permintaan dicapai. Cuba lagi sebentar.',
                    502: 'Pelayan gagal mendapatkan data daripada penyedia.',
                    503: 'Perkhidmatan data belum tersedia.',
                };
                if (!response.ok) {
                    if (response.status === 401 || response.status === 403) { setResult(null); }
                    throw new Error(messages[response.status] ?? 'Ralat pelayan HTTP ' + response.status + '.');
                }
                if (!response.headers.get('content-type')?.includes('application/json')) {
                    throw new Error('Pelayan tidak memulangkan respons API JSON.');
                }
                const data = await response.json() as ApiEnvelope<T[]>;
                if (!Array.isArray(data.data)) { throw new Error('Format data tidak dikenali.'); }
                if (!controller.signal.aborted) { setResult(data); setError(''); }
            } catch (cause) {
                if (controller.signal.aborted) { return; }
                if (cause instanceof TypeError) { setError('Sambungan rangkaian ke dashboard gagal.'); }
                else { setError(cause instanceof Error ? cause.message : 'Permintaan data gagal.'); }
            } finally {
                if (!controller.signal.aborted) { timer = setTimeout(load, 300_000); }
            }
        }
        void load();
        return () => { controller.abort(); clearTimeout(timer); };
    }, [resource, attempt]);

    const receivedAt = result?.meta?.receivedAt;
    return <Panel action={<Icon aria-hidden="true" className={source.iconColor} size={20} />} hardcoded={isDemoAuth} title={source.title}>
        {isDemoAuth && <p className={messageClass}>Data sumber tersedia dalam sesi kakitangan.</p>}
        {!isDemoAuth && !result && !error && <p className={messageClass} role="status">Memuatkan data sumber…</p>}
        {error && <div className={messageClass}>
            <p role="status">{error} {result && 'Paparan menggunakan data terakhir yang diterima.'}</p>
            <button className={linkClass} type="button" onClick={() => {
                setError('');
                setAttempt((previous) => previous + 1);
            }}>Cuba semula</button>
        </div>}
        {result && (result.data.length ? children(result.data) : <div className="flex items-center gap-3 px-4 py-3"><Icon aria-hidden="true" className={`shrink-0 ${source.iconColor}`} size={28} /><p className="text-sm text-slate-300 light:text-slate-700">{empty}</p></div>)}
        {showLink && <div className="px-4"><SourceLink url={source.url}>{source.link}</SourceLink></div>}
        {receivedAt && <SourceFooter source={source.name} updated={'Data diterima ' + timestampLabel.format(new Date(receivedAt))} />}
    </Panel>;
}

type ForecastDay = { date: string; summary: string; minTemp: number | null; maxTemp: number | null };
type Junction = { id: string; name: string; status: 'active' | 'inactive' | 'unknown'; latitude?: number | null; longitude?: number | null; alarmStatus?: string | null; alarmDate?: string | null };
type FloodCamera = { id: string; name: string; online: boolean | null };
type AirReading = { station: string; index: number; category: string | null; observedAt: string };

const junctionStatus = {
    active: { tone: 'normal', label: 'Aktif' },
    inactive: { tone: 'offline', label: 'Tidak aktif' },
    unknown: { tone: 'info', label: 'Status tidak diketahui' },
} as const;

export function KlangWeatherPanel() {
    return <SourcePanel<ForecastDay> resource="weather" empty="Tiada ramalan untuk daerah Klang.">
        {(rows) => <ul className={listClass}>{rows.map((day) => <li className="grid gap-1 py-2 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:gap-3" key={day.date}>
            <time className="font-semibold" dateTime={day.date}>{dateLabel.format(new Date(day.date + 'T00:00:00+08:00'))}</time>
            <span>{day.summary}</span>
            {day.minTemp !== null && day.maxTemp !== null && <span className="tabular-nums">{day.minTemp}–{day.maxTemp} °C</span>}
        </li>)}</ul>}
    </SourcePanel>;
}

export function GisCatalogPanel() {
    return <SourcePanel<string> resource="gis" empty="Tiada lapisan terpilih dalam katalog GIS.">
        {(rows) => <ul className={listClass}>{rows.map((title) => <li className="py-2" key={title}>{title}</li>)}</ul>}
    </SourcePanel>;
}

function JunctionMap({ rows }: { rows: Junction[] }) {
    const addMarkers = useCallback((map: L.Map) => {
        const points: L.LatLngExpression[] = [];
        rows.forEach((junction) => {
            if (junction.latitude == null || junction.longitude == null) { return; }
            const point: L.LatLngExpression = [junction.latitude, junction.longitude];
            points.push(point);
            const popup = document.createElement('div');
            popup.textContent = junction.name + ' · ' + junctionStatus[junction.status].label;
            L.circleMarker(point, { radius: 8, color: junction.status === 'active' ? '#059669' : '#dc2626', fillOpacity: 0.85 }).addTo(map).bindPopup(popup);
        });
        if (points.length) { map.fitBounds(L.latLngBounds(points), { maxZoom: 15, padding: [35, 35] }); }
    }, [rows]);
    return <MapVisual compact onMapReady={addMarkers} />;
}

export function TrafficStatusPanel({ detailed = false }: { detailed?: boolean }) {
    return <SourcePanel<Junction> resource="traffic" showLink={!detailed} empty="PPK belum menyenaraikan sebarang persimpangan.">
        {(rows) => <>{detailed && <JunctionMap rows={rows} />}<ul className={listClass}>{rows.map((junction) => <li className="flex flex-wrap items-start justify-between gap-2 py-3" key={junction.id}>
            <div><span>{junction.name}</span>{detailed && <div className="mt-1 text-xs text-slate-400 light:text-slate-600">
                <p>Alarm: {junction.alarmStatus === 'No Recent Alarm' ? 'Tiada alarm terkini' : junction.alarmStatus || 'Tidak tersedia'}</p>
                {junction.alarmDate && <p>Waktu alarm: {junction.alarmDate}</p>}
                {junction.latitude != null && junction.longitude != null && <p>Koordinat: {junction.latitude}, {junction.longitude}</p>}
            </div>}</div>
            <StatusBadge tone={junctionStatus[junction.status].tone}>{junctionStatus[junction.status].label}</StatusBadge>
        </li>)}</ul></>}
    </SourcePanel>;
}

export function FloodCamerasPanel() {
    return <SourcePanel<FloodCamera> resource="flood-cameras" empty="JPS belum menyenaraikan sebarang kamera untuk daerah Klang.">
        {(rows) => <details className="px-4">
            <summary className="min-h-11 cursor-pointer rounded py-3 text-sm text-slate-200 light:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500">
                {rows.length} kamera, {rows.filter((camera) => camera.online === true).length} dalam talian
            </summary>
            <ul className={listClass}>{rows.map((camera) => <li className="flex flex-wrap items-center justify-between gap-2 py-2" key={camera.id}>
                <span>{camera.name}</span>
                <span>{camera.online === null ? 'Status tidak diketahui' : camera.online ? 'Dalam talian' : 'Luar talian'}</span>
            </li>)}</ul>
        </details>}
    </SourcePanel>;
}

export function AirQualityPanel() {
    return <SourcePanel<AirReading> resource="air-quality" empty="Tiada bacaan IPU daripada stesen Klang.">
        {([reading]) => <div className="grid gap-1 px-4 pt-3 text-sm text-slate-300 light:text-slate-700">
            <p className="flex flex-wrap items-baseline gap-2">
                <strong className="text-2xl font-semibold tabular-nums text-slate-100 light:text-slate-900">IPU {reading.index}</strong>
                {reading.category && <span>{reading.category}</span>}
            </p>
            <time dateTime={reading.observedAt}>Waktu bacaan {timestampLabel.format(new Date(reading.observedAt))}</time>
        </div>}
    </SourcePanel>;
}
