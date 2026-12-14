import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { canAccessModule, useAuth } from '../auth';
import { Panel, SourceFooter } from './ui';

type ParkingLocation = {
    id: number;
    region: string;
    zone: number;
    areaCode: number;
    area: string;
    location: string;
    gazetteDates: string[];
};

type ParkingSummary = { total: number; sourceUpdatedOn: string | null };
type ParkingRegister = { data: ParkingLocation[]; meta: ParkingSummary };

const dateFormat = new Intl.DateTimeFormat('ms-MY', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
const numberFormat = new Intl.NumberFormat('ms-MY');
const pageSize = 20;
const fieldClass = 'min-h-11 w-full min-w-0 rounded-lg border border-slate-700 bg-ink-800 px-3 text-sm text-slate-100 light:border-slate-300 light:text-slate-900';
const buttonClass = 'inline-flex min-h-11 items-center rounded-lg border border-slate-700 px-3 text-sm font-semibold text-cyan-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 light:border-slate-300 light:text-cyan-800 light:hover:bg-slate-100';

const areaKey = (row: ParkingLocation) => `${row.areaCode}/${row.area}`;

function ParkingWartaTable({ locations }: { locations: ParkingLocation[] }) {
    const [search, setSearch] = useState('');
    const [region, setRegion] = useState('');
    const [zone, setZone] = useState('');
    const [area, setArea] = useState('');
    const [page, setPage] = useState(1);

    const regions = [...new Set(locations.map((row) => row.region))];
    const regionRows = locations.filter((row) => !region || row.region === region);
    const zones = [...new Set(regionRows.map((row) => row.zone))].sort((first, second) => first - second);
    const zoneRows = regionRows.filter((row) => !zone || String(row.zone) === zone);
    const areas = new Map(zoneRows.map((row) => [areaKey(row), row.area]));
    const query = search.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ms-MY');
    const matches = zoneRows.filter((row) => (!area || areaKey(row) === area) && row.location.toLocaleLowerCase('ms-MY').includes(query));
    const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
    const currentPage = Math.min(page, totalPages);
    const start = (currentPage - 1) * pageSize;
    const visibleRows = matches.slice(start, start + pageSize);

    return (
        <div className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
                <label className="grid gap-1.5 text-sm font-medium">
                    Cari nama jalan atau lokasi
                    <input className={fieldClass} onChange={(event) => { setSearch(event.target.value); setPage(1); }} type="search" value={search} />
                </label>
                <div className="grid gap-1.5 text-sm font-medium">
                    <label htmlFor="parking-warta-region">Bahagian</label>
                    <select className={fieldClass} id="parking-warta-region" onChange={(event) => { setRegion(event.target.value); setZone(''); setArea(''); setPage(1); }} value={region}>
                        <option value="">Semua bahagian</option>
                        {regions.map((name) => <option key={name} value={name}>{name}</option>)}
                    </select>
                </div>
                <div className="grid gap-1.5 text-sm font-medium">
                    <label htmlFor="parking-warta-zone">Zon</label>
                    <select className={fieldClass} id="parking-warta-zone" onChange={(event) => { setZone(event.target.value); setArea(''); setPage(1); }} value={zone}>
                        <option value="">Semua zon</option>
                        {zones.map((number) => <option key={number} value={number}>Zon {number}</option>)}
                    </select>
                </div>
                <div className="grid gap-1.5 text-sm font-medium">
                    <label htmlFor="parking-warta-area">Kawasan</label>
                    <select className={fieldClass} id="parking-warta-area" onChange={(event) => { setArea(event.target.value); setPage(1); }} value={area}>
                        <option value="">Semua kawasan</option>
                        {[...areas].map(([key, name]) => <option key={key} value={key}>{name} · {key.split('/')[0]}</option>)}
                    </select>
                </div>
            </div>
            <p className="text-sm text-slate-400 light:text-slate-600" role="status">
                {matches.length ? `${start + 1}–${start + visibleRows.length} daripada ${numberFormat.format(matches.length)} rekod` : 'Tiada lokasi sepadan dengan carian atau tapisan.'}
            </p>
            {matches.length > 0 && <>
                <div className="overflow-x-auto rounded-lg border border-slate-800 light:border-slate-300" role="region" aria-label="Jadual warta parkir" tabIndex={0}>
                    <table className="w-full min-w-[42rem] text-left text-sm">
                        <caption className="sr-only">Lokasi parkir berbayar dan tarikh warta</caption>
                        <thead className="bg-ink-800 text-slate-300 light:text-slate-700">
                            <tr>{['Lokasi', 'Bahagian', 'Zon dan kawasan', 'Tarikh warta'].map((label) => <th className="px-3 py-2.5 font-semibold" key={label} scope="col">{label}</th>)}</tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800 light:divide-slate-200">
                            {visibleRows.map((row) => <tr key={row.id}>
                                <th className="px-3 py-2.5 font-medium" scope="row">{row.location}</th>
                                <td className="px-3 py-2.5">{row.region}</td>
                                <td className="px-3 py-2.5"><span className="block">{row.area}</span><span className="text-xs text-slate-400 light:text-slate-600">Zon {row.zone} · Kawasan {row.areaCode}</span></td>
                                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">{row.gazetteDates.map((date) => <time className="block" dateTime={date} key={date}>{dateFormat.format(new Date(date))}</time>)}</td>
                            </tr>)}
                        </tbody>
                    </table>
                </div>
                {totalPages > 1 && <nav aria-label="Halaman senarai parkir" className="flex flex-wrap items-center justify-end gap-3">
                    <button className={buttonClass} disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} type="button">Sebelumnya</button>
                    <span className="text-sm">Halaman {currentPage} daripada {totalPages}</span>
                    <button className={buttonClass} disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)} type="button">Seterusnya</button>
                </nav>}
            </>}
        </div>
    );
}

const parkingRetryDelays = [500, 1500];

export function ParkingWartaPanel({ compact = false }: { compact?: boolean }) {
    const { role } = useAuth();
    const [result, setResult] = useState<ParkingRegister | null>(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        let retryTimer: ReturnType<typeof setTimeout> | undefined;

        async function load(retry = 0) {
            let retryable = true;
            try {
                const response = await fetch('/api/v1/dashboard/parking-warta' + (compact ? '/summary' : ''), {
                    cache: 'no-store', headers: { Accept: 'application/json' }, signal: controller.signal,
                });
                retryable = response.status >= 500;
                if (response.status === 401) { throw new Error('Sesi telah tamat. Sila log masuk semula.'); }
                if (!response.ok) { throw new Error('Rekod warta parkir belum dapat dimuatkan.'); }

                const payload = await response.json();
                const register: ParkingRegister = compact ? { data: [], meta: payload.data } : payload;
                if (!Array.isArray(register?.data) || !Number.isSafeInteger(register.meta?.total)) {
                    throw new Error('Format rekod warta parkir tidak dapat dibaca.');
                }
                if (!controller.signal.aborted) {
                    setResult(register);
                }
            } catch (cause) {
                if (controller.signal.aborted) { return; }

                const delay = parkingRetryDelays[retry];
                if (retryable && delay !== undefined) {
                    retryTimer = setTimeout(() => { void load(retry + 1); }, delay);
                    return;
                }

                setError(cause instanceof Error ? cause.message : 'Rekod warta parkir belum dapat dimuatkan.');
            }
        }

        void load();
        return () => {
            controller.abort();
            clearTimeout(retryTimer);
        };
    }, [attempt, compact]);

    const updatedOn = result?.meta.sourceUpdatedOn;

    return (
        <Panel action={compact && canAccessModule(role, ['enforcement', 'it']) && <Link className={buttonClass} to="/parking">Lihat senarai</Link>} title="Lokasi Parkir Berbayar">
            {error ? <div className="space-y-2 p-4 text-sm">
                <p role="status">{error}</p>
                <button className={buttonClass} onClick={() => { setError(''); setAttempt((previous) => previous + 1); }} type="button">Cuba semula</button>
            </div> : !result ? <p className="p-4 text-sm" role="status">Memuatkan rekod warta parkir…</p> : <>
                {compact ? <p className="flex flex-wrap items-baseline gap-x-2 px-4 py-3 text-sm"><strong className="text-2xl font-bold tabular-nums">{numberFormat.format(result.meta.total)}</strong> rekod lokasi diwartakan</p>
                    : result.data.length ? <ParkingWartaTable locations={result.data} /> : <p className="p-4 text-sm" role="status">Tiada rekod warta parkir tersedia.</p>}
                {updatedOn && <SourceFooter source="Jabatan Penguatkuasa MBDK" updated={`Dikemas kini ${dateFormat.format(new Date(updatedOn))}`} />}
            </>}
        </Panel>
    );
}
