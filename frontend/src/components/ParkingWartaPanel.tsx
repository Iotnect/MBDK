import { useEffect, useId, useRef, useState } from 'react';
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
type ParkingBreakdown = ParkingSummary & {
    regions: { name: string; total: number; areaCount: number }[];
    zones: { number: number; total: number }[];
    areaCount: number;
};
type ParkingRegister = { data: ParkingLocation[]; meta: ParkingSummary };
type ParkingCategory = 'Bahagian' | 'Zon' | 'Kawasan';

const dateFormat = new Intl.DateTimeFormat('ms-MY', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
const numberFormat = new Intl.NumberFormat('ms-MY');
const pageSize = 20;
const parkingRetryDelay = 10_000;
const parkingRetryMessage = 'Mencuba semula secara automatik setiap 10 saat.';
const fieldClass = 'min-h-11 w-full min-w-0 rounded-lg border border-slate-700 bg-ink-800 px-3 text-sm text-slate-100 light:border-slate-300 light:text-slate-900';
const buttonClass = 'inline-flex min-h-11 items-center rounded-lg border border-slate-700 px-3 text-sm font-semibold text-cyan-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 light:border-slate-300 light:text-cyan-800 light:hover:bg-slate-100';

const areaKey = (row: ParkingLocation) => `${row.areaCode}/${row.area}`;

function summarizeParkingRegister(register: ParkingRegister): ParkingBreakdown {
    const regions = new Map<string, { total: number; areas: Set<string> }>();
    const zones = new Map<number, number>();
    const areas = new Set<string>();
    for (const location of register.data) {
        const region = regions.get(location.region) ?? { total: 0, areas: new Set<string>() };
        region.total += 1;
        region.areas.add(areaKey(location));
        regions.set(location.region, region);
        zones.set(location.zone, (zones.get(location.zone) ?? 0) + 1);
        areas.add(areaKey(location));
    }
    return {
        total: register.data.length,
        sourceUpdatedOn: register.meta.sourceUpdatedOn,
        regions: [...regions].map(([name, region]) => ({ name, total: region.total, areaCount: region.areas.size }))
            .sort((first, second) => first.name.localeCompare(second.name, 'ms-MY')),
        zones: [...zones].map(([number, total]) => ({ number, total })).sort((first, second) => first.number - second.number),
        areaCount: areas.size,
    };
}

function ParkingWartaSummary({ summary, locations }: { summary: ParkingBreakdown; locations?: ParkingLocation[] }) {
    const [category, setCategory] = useState<ParkingCategory | null>(null);
    const detailsId = useId();
    const details = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (category) { details.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    }, [category]);
    const cards: { title: ParkingCategory; count: number; unit: string; rows: { label: string; count: number }[] }[] = [
        { title: 'Bahagian', count: summary.regions.length, unit: 'lokasi', rows: summary.regions.map((region) => ({ label: region.name, count: region.total })) },
        { title: 'Zon', count: summary.zones.length, unit: 'lokasi', rows: summary.zones.map((zone) => ({ label: `Zon ${zone.number}`, count: zone.total })) },
        { title: 'Kawasan', count: summary.areaCount, unit: 'kawasan', rows: summary.regions.map((region) => ({ label: region.name, count: region.areaCount })) },
    ];

    return <div className="space-y-3 p-4">
        <p className="text-xs text-slate-400 light:text-slate-600">{numberFormat.format(summary.total)} rekod lokasi diwartakan</p>
        <div className="grid gap-3 md:grid-cols-3">
            {cards.map((card) => <article aria-label={card.title} className={`relative flex min-w-0 flex-col rounded-xl border bg-ink-800 p-4 hover:border-cyan-500 light:hover:border-cyan-600 ${category === card.title ? 'border-cyan-400 light:border-cyan-700' : 'border-slate-700/60 light:border-slate-300'}`} key={card.title}>
                <button aria-controls={detailsId} aria-expanded={category === card.title} aria-label={`Lihat senarai ${card.title}`} className="absolute inset-0 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400" onClick={() => setCategory((previous) => previous === card.title ? null : card.title)} type="button" />
                <h3 className="text-sm font-medium text-slate-300 light:text-slate-700">{card.title}</h3>
                <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight">{numberFormat.format(card.count)}</p>
                <dl className="mt-3 space-y-2 border-t border-slate-700/50 pt-3 text-xs light:border-slate-300/60">
                    {card.rows.map((row) => <div className="flex items-baseline justify-between gap-3" key={row.label}>
                        <dt className="text-slate-400 light:text-slate-600">{row.label}</dt>
                        <dd className="shrink-0 tabular-nums">{numberFormat.format(row.count)} {card.unit}</dd>
                    </div>)}
                </dl>
                <span aria-hidden="true" className="mt-auto pt-3 text-xs font-semibold text-cyan-300 light:text-cyan-800">{category === card.title ? 'Tutup butiran ↑' : 'Lihat butiran →'}</span>
            </article>)}
        </div>
        <div className="scroll-mt-40" id={detailsId} ref={details}>
            {category && <div className="rounded-xl border border-slate-700/60 light:border-slate-300">
                <div className="flex items-center justify-between gap-3 border-b border-slate-700/50 px-4 py-3 light:border-slate-300/60">
                    <h3 className="text-sm font-semibold">Senarai mengikut {category}</h3>
                    <button className={buttonClass} onClick={() => setCategory(null)} type="button">Tutup butiran</button>
                </div>
                <ParkingCategoryDetails category={category} initialLocations={locations} />
            </div>}
        </div>
    </div>;
}

function ParkingCategoryDetails({ category, initialLocations }: { category: ParkingCategory; initialLocations?: ParkingLocation[] }) {
    const [locations, setLocations] = useState<ParkingLocation[] | null>(initialLocations ?? null);
    const [error, setError] = useState('');
    const [retrying, setRetrying] = useState(false);

    useEffect(() => {
        if (initialLocations?.length) { return; }
        const controller = new AbortController();
        let retryTimer: ReturnType<typeof setTimeout> | undefined;
        async function load() {
            let retryable = true;
            try {
                const response = await fetch('/api/v1/dashboard/parking-warta', {
                    cache: 'no-store', headers: { Accept: 'application/json' }, signal: controller.signal,
                });
                retryable = response.status !== 401 && response.status !== 403;
                if (response.status === 401) { throw new Error('Sesi telah tamat. Sila log masuk semula.'); }
                if (!response.ok) { throw new Error('Butiran warta parkir belum dapat dimuatkan.'); }
                const payload = await response.json();
                if (!Array.isArray(payload?.data)) { throw new Error('Format rekod warta parkir tidak dapat dibaca.'); }
                if (!controller.signal.aborted) {
                    setLocations(payload.data);
                    setError('');
                    setRetrying(payload.data.length === 0);
                    if (!payload.data.length) { retryTimer = setTimeout(() => { void load(); }, parkingRetryDelay); }
                }
            } catch (cause) {
                if (controller.signal.aborted) { return; }
                setError(cause instanceof Error ? cause.message : 'Butiran warta parkir belum dapat dimuatkan.');
                setRetrying(retryable);
                if (retryable) { retryTimer = setTimeout(() => { void load(); }, parkingRetryDelay); }
            }
        }
        void load();
        return () => {
            controller.abort();
            clearTimeout(retryTimer);
        };
    }, [initialLocations]);

    const availableLocations = initialLocations?.length ? initialLocations : locations;
    if (error && !initialLocations?.length) {
        return <p className="p-4 text-sm" role="status">{error} {retrying && parkingRetryMessage}</p>;
    }
    if (!availableLocations) { return <p className="p-4 text-sm" role="status">Memuatkan butiran warta parkir…</p>; }
    if (!availableLocations.length) { return <p className="p-4 text-sm" role="status">Tiada rekod warta parkir tersedia. {parkingRetryMessage}</p>; }

    return <ParkingCategoryList category={category} key={category} locations={availableLocations} />;
}

function ParkingCategoryList({ category, locations }: { category: ParkingCategory; locations: ParkingLocation[] }) {
    const [selection, setSelection] = useState('');
    const groups = new Map<string, { label: string; locations: ParkingLocation[] }>();
    for (const row of locations) {
        const key = category === 'Bahagian' ? row.region : category === 'Zon' ? String(row.zone) : areaKey(row);
        const label = category === 'Bahagian' ? row.region : category === 'Zon' ? `Zon ${row.zone}` : `${row.area} · ${row.areaCode}`;
        const group = groups.get(key) ?? { label, locations: [] };
        group.locations.push(row);
        groups.set(key, group);
    }
    const options = [...groups].sort((first, second) => first[1].label.localeCompare(second[1].label, 'ms-MY', { numeric: true }));
    const selectedKey = groups.has(selection) ? selection : options[0][0];

    return <>
        <label className="grid gap-1.5 px-4 pt-4 text-sm font-medium">
            Pilih {category.toLocaleLowerCase('ms-MY')}
            <select className={fieldClass} onChange={(event) => setSelection(event.target.value)} value={selectedKey}>
                {options.map(([key, group]) => <option key={key} value={key}>{group.label} ({numberFormat.format(group.locations.length)} lokasi)</option>)}
            </select>
        </label>
        <ParkingWartaTable key={selectedKey} locations={groups.get(selectedKey)!.locations} showFilters={false} />
    </>;
}

function ParkingWartaTable({ locations, showFilters = true }: { locations: ParkingLocation[]; showFilters?: boolean }) {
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
            <div className={showFilters ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]' : 'grid gap-3'}>
                <label className="grid gap-1.5 text-sm font-medium">
                    Cari nama jalan atau lokasi
                    <input className={fieldClass} onChange={(event) => { setSearch(event.target.value); setPage(1); }} type="search" value={search} />
                </label>
                {showFilters && <><div className="grid gap-1.5 text-sm font-medium">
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
                </div></>}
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

export function ParkingWartaPanel({ compact = false }: { compact?: boolean }) {
    const { role } = useAuth();
    const [result, setResult] = useState<ParkingRegister | null>(null);
    const [summary, setSummary] = useState<ParkingBreakdown | null>(null);
    const [error, setError] = useState('');
    const [retrying, setRetrying] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        let retryTimer: ReturnType<typeof setTimeout> | undefined;

        async function load() {
            let retryable = true;
            try {
                const response = await fetch('/api/v1/dashboard/parking-warta' + (compact ? '/summary' : ''), {
                    cache: 'no-store', headers: { Accept: 'application/json' }, signal: controller.signal,
                });
                retryable = response.status !== 401 && response.status !== 403;
                if (response.status === 401) { throw new Error('Sesi telah tamat. Sila log masuk semula.'); }
                if (!response.ok) { throw new Error('Rekod warta parkir belum dapat dimuatkan.'); }

                const payload = await response.json();
                let register: ParkingRegister = compact ? { data: [], meta: payload.data } : payload;
                if (!Array.isArray(register?.data) || !Number.isSafeInteger(register.meta?.total)) {
                    throw new Error('Format rekod warta parkir tidak dapat dibaca.');
                }
                let breakdown: ParkingBreakdown | null = null;
                if (compact) {
                    if (Array.isArray(payload.data.regions) && Array.isArray(payload.data.zones) && Number.isSafeInteger(payload.data.areaCount)) {
                        breakdown = payload.data;
                    } else {
                        const detailsResponse = await fetch('/api/v1/dashboard/parking-warta', {
                            cache: 'no-store', headers: { Accept: 'application/json' }, signal: controller.signal,
                        });
                        retryable = detailsResponse.status !== 401 && detailsResponse.status !== 403;
                        if (detailsResponse.status === 401) { throw new Error('Sesi telah tamat. Sila log masuk semula.'); }
                        if (!detailsResponse.ok) { throw new Error('Rekod warta parkir belum dapat dimuatkan.'); }
                        register = await detailsResponse.json();
                        if (!Array.isArray(register?.data) || !Number.isSafeInteger(register.meta?.total) || register.meta.total !== register.data.length) {
                            throw new Error('Format rekod warta parkir tidak dapat dibaca.');
                        }
                        breakdown = summarizeParkingRegister(register);
                    }
                }
                if (!controller.signal.aborted) {
                    setResult(register);
                    setSummary(breakdown);
                    setError('');
                    setRetrying(register.meta.total === 0);
                    if (register.meta.total === 0) { retryTimer = setTimeout(() => { void load(); }, parkingRetryDelay); }
                }
            } catch (cause) {
                if (controller.signal.aborted) { return; }

                setError(cause instanceof Error ? cause.message : 'Rekod warta parkir belum dapat dimuatkan.');
                setRetrying(retryable);
                if (retryable) { retryTimer = setTimeout(() => { void load(); }, parkingRetryDelay); }
            }
        }

        void load();
        return () => {
            controller.abort();
            clearTimeout(retryTimer);
        };
    }, [compact]);

    const updatedOn = result?.meta.sourceUpdatedOn;

    return (
        <Panel action={compact && canAccessModule(role, ['enforcement', 'it']) && <Link className={buttonClass} to="/parking">Lihat senarai</Link>} title="Lokasi Parkir Berbayar">
            {error ? <p className="p-4 text-sm" role="status">{error} {retrying && parkingRetryMessage}</p>
                : !result ? <p className="p-4 text-sm" role="status">Memuatkan rekod warta parkir…</p> : <>
                {compact && summary ? <ParkingWartaSummary locations={result.data.length ? result.data : undefined} summary={summary} />
                    : result.data.length ? <ParkingWartaTable locations={result.data} /> : <p className="p-4 text-sm" role="status">Tiada rekod warta parkir tersedia. {retrying && parkingRetryMessage}</p>}
                {compact && retrying && <p className="px-4 pb-4 text-sm" role="status">Tiada rekod warta parkir tersedia. {parkingRetryMessage}</p>}
                {updatedOn && <SourceFooter source="Jabatan Penguatkuasa MBDK" updated={`Dikemas kini ${dateFormat.format(new Date(updatedOn))}`} />}
            </>}
        </Panel>
    );
}
