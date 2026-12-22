import { useEffect, useState } from 'react';
import { FileInput } from 'lucide-react';
import { isDemoAuth } from '../auth';
import {
    readIndicatorReport, type IndicatorCatalog, type IndicatorProgram, type IndicatorRecord, type IndicatorReport,
    type LowCarbonMeasurement, type SafeCityCrimeRecord, type SmartCityInitiative,
} from '../services/executiveIndicators';
import { formatIndicatorNumber } from './ExecutiveIndicatorCharts';
import { ExecutiveIndicatorForm } from './ExecutiveIndicatorForm';
import { LowCarbonSummary, SafeCitySummary, SmartCitySummary } from './ExecutiveIndicatorSummary';
import { Panel } from './ui';

const yearNow = Number(new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date()));
const primaryButton = 'inline-flex shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white';
const selectClass = 'rounded-lg border border-slate-700 bg-ink-950 px-3 py-2 text-sm text-white light:border-slate-300 light:text-slate-900';

const columnLabels: Record<IndicatorProgram, string[]> = {
    'smart-city': ['Inisiatif', 'Domain', 'Status', 'Agensi', 'Indikator', 'Rujukan'],
    'safe-city': ['Kawasan dan kategori', 'Daerah', 'Kes', 'Rujukan'],
    'low-carbon-city': ['Sektor', 'Kaedah', 'Aktiviti', 'Karbon (tCO₂e)', 'Rujukan'],
};

function recordCells(record: IndicatorRecord, catalog: IndicatorCatalog): string[] {
    const source = record.source ?? '–';
    if ('code' in record) {
        return [`${record.code} · ${record.name}`, catalog.domains?.[record.domain] ?? record.domain,
            catalog.statuses?.[record.status] ?? record.status, record.agency ?? '–',
            [...record.indicator_codes].sort((a, b) => a - b).join(', ') || '–', source];
    }
    if ('cases' in record) {
        const area = catalog.areas?.[record.area];
        const category = catalog.categories?.[record.category];
        return [`${area?.label ?? record.area} · ${category?.label ?? record.category}`, area?.district ?? '–',
            formatIndicatorNumber.format(record.cases), source];
    }
    const sector = catalog.sectors?.[record.sector];
    const activity = record.activity_value === null ? '–' : `${formatIndicatorNumber.format(record.activity_value)} ${sector?.unit ?? ''}`;
    return [sector?.label ?? record.sector, sector?.methods[record.method] ?? record.method, activity,
        record.carbon_tonnes === null ? '–' : formatIndicatorNumber.format(record.carbon_tonnes), source];
}

function SavedRecords({ program, records, catalog, canWrite, onEdit }: {
    program: IndicatorProgram; records: IndicatorRecord[]; catalog: IndicatorCatalog;
    canWrite: boolean; onEdit: (record: IndicatorRecord) => void;
}) {
    const columns = columnLabels[program];
    return <Panel hardcoded={isDemoAuth} title="Rekod tersimpan">
        <div className="grid gap-3 p-3 sm:hidden">
            {records.length === 0 && <p className="text-sm">Belum ada rekod bagi tahun ini.</p>}
            {records.map((record) => {
                const [label, ...cells] = recordCells(record, catalog);
                return <div className="flex flex-col gap-3 border-b border-slate-700 pb-3 light:border-slate-200" key={record.id}>
                    <div className="flex items-start justify-between gap-3"><strong className="min-w-0 break-words text-sm">{label}</strong>
                        {canWrite && <button className="panel shrink-0 px-3 py-2 text-xs" aria-label={`Kemaskini ${label}`} type="button" onClick={() => onEdit(record)}>Kemaskini</button>}
                    </div>
                    <dl className="grid grid-cols-2 gap-2 text-xs">{cells.map((cell, index) => <div key={columns[index + 1]}><dt className="text-slate-400 light:text-slate-600">{columns[index + 1]}</dt><dd className="break-words">{cell}</dd></div>)}</dl>
                </div>;
            })}
        </div>
        <div className="hidden max-h-96 overflow-auto sm:block" role="region" aria-label="Jadual rekod tersimpan" tabIndex={0}>
            <table aria-label="Rekod tersimpan" className="w-full min-w-[35rem] text-left text-sm">
                <thead className="sticky top-0 border-b border-slate-700/50 bg-ink-850 text-xs text-slate-400 light:border-slate-300/50 light:text-slate-600">
                    <tr>
                        {columns.map((label) => <th className="px-4 py-3 font-medium" key={label} scope="col">{label}</th>)}
                        {canWrite && <th className="px-4 py-3 font-medium" scope="col">Tindakan</th>}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/50 light:divide-slate-300/50">
                    {records.length === 0 && <tr><td className="px-4 py-5" colSpan={columns.length + Number(canWrite)}>Belum ada rekod bagi tahun ini.</td></tr>}
                    {records.map((record) => {
                        const [label, ...cells] = recordCells(record, catalog);
                        return <tr key={record.id}>
                            <th className="min-w-32 break-words px-4 py-3 font-semibold" scope="row">{label}</th>
                            {cells.map((cell, index) => <td className="max-w-56 break-words px-4 py-3 text-slate-300 light:text-slate-700" key={columns[index + 1]}>{cell}</td>)}
                            {canWrite && <td className="px-4 py-3">
                                <button aria-label={`Kemaskini ${label}`} className="panel px-3 py-2" onClick={() => onEdit(record)} type="button">Kemaskini</button>
                            </td>}
                        </tr>;
                    })}
                </tbody>
            </table>
        </div>
    </Panel>;
}

const demoReport: IndicatorReport = { data: [], meta: { catalog: {}, canWrite: false } };

function IndicatorYear({ program, year }: { program: IndicatorProgram; year: number }) {
    const [report, setReport] = useState<IndicatorReport | null>(isDemoAuth ? demoReport : null);
    const [attempt, setAttempt] = useState(0);
    const [loadError, setLoadError] = useState('');
    const [form, setForm] = useState<{ record: IndicatorRecord | null } | null>(null);
    const [status, setStatus] = useState('');
    const [zoneKey, setZoneKey] = useState('');
    const [showRecords, setShowRecords] = useState(false);

    useEffect(() => {
        if (status) { window.scrollTo({ top: 0 }); }
    }, [status]);

    useEffect(() => {
        if (isDemoAuth) { return; }
        const controller = new AbortController();
        readIndicatorReport(program, year, controller.signal).then((result) => {
            if (!controller.signal.aborted) { setReport(result); }
        }).catch((cause) => {
            if (!controller.signal.aborted) {
                setLoadError(cause instanceof Error ? cause.message : 'Rekod gagal dimuatkan.');
            }
        });
        return () => controller.abort();
    }, [program, year, attempt]);

    if (loadError) {
        return <Panel className="col-span-2" title="Rekod indikator">
            <div className="flex flex-wrap items-center gap-3 p-4 text-sm">
                <p role="alert">{loadError}</p>
                <button className="panel px-3 py-2" onClick={() => { setLoadError(''); setAttempt((value) => value + 1); }} type="button">Cuba semula</button>
            </div>
        </Panel>;
    }
    if (!report) { return <p className="col-span-2 px-1 text-sm" role="status">Memuatkan rekod indikator…</p>; }

    const { catalog, canWrite, history = [] } = report.meta;
    const carbonRecords = report.data.filter((row): row is LowCarbonMeasurement => 'zone_key' in row);
    const zones = new Map<string, string>();
    for (const point of history) {
        if (point.zone_key && point.zone) { zones.set(point.zone_key, point.zone); }
    }
    for (const record of carbonRecords) {
        zones.set(record.zone_key, record.zone);
    }
    const selectedZone = zones.has(zoneKey) ? zoneKey : carbonRecords[0]?.zone_key ?? zones.keys().next().value ?? '';
    const records = program === 'low-carbon-city' ? carbonRecords.filter((row) => row.zone_key === selectedZone) : report.data;

    function saved(record: IndicatorRecord) {
        setReport((current) => current && { ...current, data: [record, ...current.data.filter(({ id }) => id !== record.id)] });
        if ('zone_key' in record) { setZoneKey(record.zone_key); }
        setForm(null);
        setStatus('Rekod berjaya disimpan.');
    }

    return <>
        <div className="col-start-2 row-start-1 flex min-w-0 flex-wrap items-end justify-end gap-2">
            {zones.size > 0 && <label className="grid min-w-0 max-w-60 gap-1 text-sm">
                Zon LCC / PBT
                <select className={selectClass} onChange={(event) => { setForm(null); setZoneKey(event.target.value); }} value={selectedZone}>
                    {Array.from(zones, ([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
            </label>}
            {canWrite && <button className={primaryButton} onClick={() => { setStatus(''); setForm({ record: null }); }} type="button">
                <FileInput aria-hidden size={16} />Key-in
            </button>}
            <button className="panel px-3 py-2 text-sm" type="button" aria-expanded={showRecords} onClick={() => setShowRecords((current) => !current)}>Rekod & kemas kini</button>
            {status && <p className="self-center text-xs text-emerald-300 light:text-emerald-700" role="status">{status}</p>}
        </div>
        <div className="col-span-2 flex min-w-0 flex-col gap-3">
            {!canWrite && !isDemoAuth && <p className="px-1 text-sm text-slate-400 light:text-slate-600">
                Akses bacaan. Log masuk dengan akaun kakitangan MBDK untuk key-in.
            </p>}
            {form && <ExecutiveIndicatorForm
                catalog={catalog} key={form.record?.id ?? 'new'} onClose={() => setForm(null)} onSaved={saved}
                program={program} record={form.record} year={year} zone={zones.get(selectedZone) ?? ''}
            />}
            {program === 'smart-city' && <SmartCitySummary catalog={catalog} records={records.filter((row): row is SmartCityInitiative => 'code' in row)} />}
            {program === 'safe-city' && <SafeCitySummary catalog={catalog} history={history} year={year}
                records={records.filter((row): row is SafeCityCrimeRecord => 'cases' in row)} />}
            {program === 'low-carbon-city' && <LowCarbonSummary catalog={catalog} history={history.filter((point) => point.zone_key === selectedZone)} year={year}
                records={carbonRecords.filter((row) => row.zone_key === selectedZone)} />}
            <div hidden={!showRecords}>
                <SavedRecords program={program} records={records} catalog={catalog} canWrite={canWrite}
                    onEdit={(record) => { setStatus(''); setForm({ record }); }} />
            </div>
        </div>
    </>;
}

export function ExecutiveIndicatorPanel({ program }: { program: IndicatorProgram }) {
    const [year, setYear] = useState(yearNow);
    return <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-3">
        <label className="col-start-1 row-start-1 flex w-fit items-center self-end gap-2 text-xs">
            Tahun laporan
            <select className={selectClass} onChange={(event) => setYear(Number(event.target.value))} value={year}>
                {Array.from({ length: yearNow - 1999 }, (_, index) => yearNow - index).map((number) => <option key={number}>{number}</option>)}
            </select>
        </label>
        <IndicatorYear key={`${program}-${year}`} program={program} year={year} />
    </div>;
}
