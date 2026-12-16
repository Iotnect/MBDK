import { useEffect, useState } from 'react';
import { FileInput } from 'lucide-react';
import { isDemoAuth } from '../auth';
import {
    readIndicatorReport, type IndicatorCatalog, type IndicatorProgram, type IndicatorRecord, type IndicatorReport,
    type LowCarbonMeasurement, type SafeCityCrimeRecord, type SmartCityInitiative,
} from '../services/executiveIndicators';
import { ExecutiveIndicatorForm } from './ExecutiveIndicatorForm';
import { MetricCard, Panel } from './ui';

const yearNow = Number(new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date()));
const formatNumber = new Intl.NumberFormat('ms-MY', { maximumFractionDigits: 3 });
const primaryButton = 'inline-flex shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white';
const selectClass = 'rounded-lg border border-slate-700 bg-ink-950 px-3 py-2 text-sm text-white light:border-slate-300 light:text-slate-900';

type BarValue = { label: string; value: number; unit?: string };

function IndicatorBars({ title, rows }: { title: string; rows: BarValue[] }) {
    const maximum = Math.max(1, ...rows.map(({ value }) => value));
    return <Panel title={title}>
        <ul className="grid gap-3 p-4">
            {rows.map(({ label, value, unit }) => <li className="grid gap-1.5" key={label}>
                <div className="flex justify-between gap-3 text-sm">
                    <span>{label}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{formatNumber.format(value)}{unit ? ` ${unit}` : ''}</span>
                </div>
                <div aria-hidden className="h-2 rounded-full bg-slate-700/55 light:bg-slate-200">
                    <div className="h-full rounded-full bg-cyan-400 light:bg-cyan-700" style={{ width: `${100 * value / maximum}%` }} />
                </div>
            </li>)}
        </ul>
    </Panel>;
}

function SmartCitySummary({ records, catalog }: { records: SmartCityInitiative[]; catalog: IndicatorCatalog }) {
    const completed = records.filter(({ status }) => status === 'completed').length;
    const indicators = new Set(records.flatMap(({ indicator_codes }) => indicator_codes)).size;
    const domains = new Set(records.map(({ domain }) => domain)).size;
    const statuses = catalog.statuses ?? { planned: 'Dirancang', 'in-progress': 'Dalam pelaksanaan', completed: 'Selesai' };
    return <>
        <MetricCards values={[
            ['Inisiatif direkodkan', records.length, 'Tahun laporan'],
            ['Inisiatif siap', completed, 'Status selesai'],
            ['Domain direkodkan', domains, 'Domain dengan inisiatif'],
            ['Indikator dipetakan', indicators, 'Indikator unik'],
        ]} />
        <IndicatorBars title="Inisiatif mengikut status" rows={Object.entries(statuses).map(([status, label]) => ({
            label, value: records.filter((record) => record.status === status).length,
        }))} />
    </>;
}

function SafeCitySummary({ records, catalog }: { records: SafeCityCrimeRecord[]; catalog: IndicatorCatalog }) {
    const sumCases = (rows: SafeCityCrimeRecord[]) => rows.reduce((sum, row) => sum + row.cases, 0);
    const violent = sumCases(records.filter(({ category }) => catalog.categories?.[category]?.group === 'violent'));
    const property = sumCases(records.filter(({ category }) => catalog.categories?.[category]?.group === 'property'));
    return <>
        <MetricCards values={[
            ['Jenayah indeks', violent + property, 'Jumlah kes direkodkan'],
            ['Jenayah kekerasan', violent, 'Kes direkodkan'],
            ['Jenayah harta benda', property, 'Kes direkodkan'],
            ['Kawasan direkodkan', new Set(records.map(({ area }) => area)).size, 'Klang Utara dan Klang Selatan'],
        ]} />
        <IndicatorBars title="Kes mengikut daerah" rows={['Klang Utara', 'Klang Selatan'].map((label) => ({
            label, value: sumCases(records.filter(({ area }) => catalog.areas?.[area]?.district === label)), unit: 'kes',
        }))} />
    </>;
}

function LowCarbonSummary({ records, catalog }: { records: LowCarbonMeasurement[]; catalog: IndicatorCatalog }) {
    const emissions = records.filter(({ sector }) => sector !== 'greenery');
    const total = emissions.reduce((sum, record) => sum + Math.round((record.carbon_tonnes ?? 0) * 1000), 0) / 1000;
    const absorption = records.find(({ sector }) => sector === 'greenery')?.carbon_tonnes ?? 0;
    const sectors = catalog.sectors ?? {};
    const sectorLabels = [
        ['energy', 'Tenaga'], ['water', 'Air'], ['waste', 'Sisa'], ['mobility', 'Mobiliti'],
    ];
    return <>
        <MetricCards values={[
            ['Pelepasan karbon direkodkan', total, 'tCO₂e'],
            ['Serapan karbon direkodkan', absorption, 'tCO₂e · Kehijauan dan badan air'],
            ['Sektor direkodkan', records.length, 'Zon dan tahun dipilih'],
        ]} />
        <IndicatorBars title="Pelepasan karbon mengikut sektor" rows={sectorLabels.map(([key, label]) => ({
            label: sectors[key]?.label ?? label,
            value: emissions.find(({ sector }) => sector === key)?.carbon_tonnes ?? 0,
            unit: 'tCO₂e',
        }))} />
        {records.some(({ carbon_tonnes }) => carbon_tonnes === null) && <p className="px-1 text-sm text-slate-400 light:text-slate-600">
            Ada rekod aktiviti yang belum mempunyai angka karbon. Jumlah mengambil kira angka karbon yang telah dimasukkan.
        </p>}
    </>;
}

function MetricCards({ values }: { values: [string, number, string][] }) {
    return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {values.map(([label, value, detail]) => <MetricCard key={label} metric={{ label, value: formatNumber.format(value), detail }} />)}
    </div>;
}

function recordLabel(record: IndicatorRecord, catalog: IndicatorCatalog): { label: string; detail: string } {
    if ('code' in record) {
        return {
            label: `${record.code} · ${record.name}`,
            detail: [catalog.domains?.[record.domain], catalog.statuses?.[record.status], record.agency,
                record.indicator_codes.length ? `Indikator ${[...record.indicator_codes].sort((a, b) => a - b).join(', ')}` : ''].filter(Boolean).join(' · '),
        };
    }
    if ('cases' in record) {
        return {
            label: `${catalog.areas?.[record.area]?.label ?? record.area} · ${catalog.categories?.[record.category]?.label ?? record.category}`,
            detail: `${formatNumber.format(record.cases)} kes`,
        };
    }
    const sector = catalog.sectors?.[record.sector];
    return {
        label: sector?.label ?? record.sector,
        detail: [sector?.methods[record.method],
            record.activity_value === null ? null : `${formatNumber.format(record.activity_value)} ${sector?.unit ?? ''}`,
            record.carbon_tonnes === null ? null : `${formatNumber.format(record.carbon_tonnes)} tCO₂e`].filter(Boolean).join(' · '),
    };
}

const demoReport: IndicatorReport = { data: [], meta: { catalog: {}, canWrite: false } };

function IndicatorYear({ program, year }: { program: IndicatorProgram; year: number }) {
    const [report, setReport] = useState<IndicatorReport | null>(isDemoAuth ? demoReport : null);
    const [attempt, setAttempt] = useState(0);
    const [loadError, setLoadError] = useState('');
    const [form, setForm] = useState<{ record: IndicatorRecord | null } | null>(null);
    const [status, setStatus] = useState('');
    const [zoneKey, setZoneKey] = useState('');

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
        return <Panel title="Rekod indikator">
            <div className="flex flex-wrap items-center gap-3 p-4 text-sm">
                <p role="alert">{loadError}</p>
                <button className="panel px-3 py-2" onClick={() => { setLoadError(''); setAttempt((value) => value + 1); }} type="button">Cuba semula</button>
            </div>
        </Panel>;
    }
    if (!report) { return <p className="px-1 text-sm" role="status">Memuatkan rekod indikator…</p>; }

    const { catalog, canWrite } = report.meta;
    const carbonRecords = report.data.filter((row): row is LowCarbonMeasurement => 'zone_key' in row);
    const zones = new Map(carbonRecords.map(({ zone_key, zone }) => [zone_key, zone]));
    const selectedZone = zones.has(zoneKey) ? zoneKey : zones.keys().next().value ?? '';
    const records = program === 'low-carbon-city' ? carbonRecords.filter((row) => row.zone_key === selectedZone) : report.data;

    function saved(record: IndicatorRecord) {
        setReport((current) => current && { ...current, data: [record, ...current.data.filter(({ id }) => id !== record.id)] });
        if ('zone_key' in record) { setZoneKey(record.zone_key); }
        setForm(null);
        setStatus('Rekod berjaya disimpan.');
    }

    return <>
        {!canWrite && !isDemoAuth && <p className="px-1 text-sm text-slate-400 light:text-slate-600">
            Akses bacaan. Log masuk dengan akaun kakitangan MBDK untuk key-in.
        </p>}
        {(canWrite || zones.size > 0) && <div className="flex flex-wrap items-end justify-between gap-3">
            {zones.size > 0 && <label className="grid gap-1 text-sm">
                Zon LCC / PBT
                <select className={selectClass} onChange={(event) => { setForm(null); setZoneKey(event.target.value); }} value={selectedZone}>
                    {Array.from(zones, ([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
            </label>}
            {canWrite && <button className={`${primaryButton} ml-auto`} onClick={() => { setStatus(''); setForm({ record: null }); }} type="button">
                <FileInput aria-hidden size={16} />Key-in
            </button>}
        </div>}
        {status && <p className="px-1 text-sm text-emerald-300 light:text-emerald-700" role="status">{status}</p>}
        {form && <ExecutiveIndicatorForm
            catalog={catalog} key={form.record?.id ?? 'new'} onClose={() => setForm(null)} onSaved={saved}
            program={program} record={form.record} year={year} zone={zones.get(selectedZone) ?? ''}
        />}
        {program === 'smart-city' && <SmartCitySummary catalog={catalog} records={records.filter((row): row is SmartCityInitiative => 'code' in row)} />}
        {program === 'safe-city' && <SafeCitySummary catalog={catalog} records={records.filter((row): row is SafeCityCrimeRecord => 'cases' in row)} />}
        {program === 'low-carbon-city' && <LowCarbonSummary catalog={catalog} records={carbonRecords.filter((row) => row.zone_key === selectedZone)} />}
        <Panel title="Rekod tersimpan">
            {records.length === 0 ? <p className="p-4 text-sm">Belum ada rekod bagi tahun ini.</p> : <ul className="max-h-96 divide-y divide-slate-700/50 overflow-auto light:divide-slate-300/50">
                {records.map((record) => {
                    const { label, detail } = recordLabel(record, catalog);
                    return <li className="flex items-start justify-between gap-3 p-4 text-sm" key={record.id}>
                        <div className="min-w-0 break-words">
                            <p className="font-semibold">{label}</p>
                            <p className="mt-1 text-slate-400 light:text-slate-600">{detail}</p>
                            {record.source && <p className="mt-1 text-slate-400 light:text-slate-600">{record.source}</p>}
                        </div>
                        {canWrite && <button aria-label={`Kemaskini ${label}`} className="panel shrink-0 px-3 py-2" onClick={() => { setStatus(''); setForm({ record }); }} type="button">Kemaskini</button>}
                    </li>;
                })}
            </ul>}
        </Panel>
    </>;
}

export function ExecutiveIndicatorPanel({ program }: { program: IndicatorProgram }) {
    const [year, setYear] = useState(yearNow);
    return <>
        <label className="grid w-fit gap-1 text-sm">
            Tahun laporan
            <select className={selectClass} onChange={(event) => setYear(Number(event.target.value))} value={year}>
                {Array.from({ length: yearNow - 1999 }, (_, index) => yearNow - index).map((number) => <option key={number}>{number}</option>)}
            </select>
        </label>
        <IndicatorYear key={`${program}-${year}`} program={program} year={year} />
    </>;
}
