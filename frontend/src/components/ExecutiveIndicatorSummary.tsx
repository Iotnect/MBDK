import type {
    IndicatorCatalog, IndicatorHistoryPoint, LowCarbonMeasurement, SafeCityCrimeRecord, SmartCityInitiative,
} from '../services/executiveIndicators';
import { formatIndicatorNumber, IndicatorComparison, IndicatorDonut, IndicatorTrend } from './ExecutiveIndicatorCharts';
import { MetricCard } from './ui';
import { isDemoAuth } from '../auth';

const graphGrid = 'grid gap-4 xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]';
const statusSeries = [
    { key: 'planned', name: 'Dirancang', color: '#94a3b8' },
    { key: 'in-progress', name: 'Dalam pelaksanaan', color: '#38bdf8' },
    { key: 'completed', name: 'Selesai', color: '#34d399' },
];
const districts = [
    { key: 'north', name: 'Klang Utara', color: '#3b82f6' },
    { key: 'south', name: 'Klang Selatan', color: '#22d3ee' },
];
const emissionSectors = [
    { key: 'energy', name: 'Tenaga', color: '#34d399' },
    { key: 'water', name: 'Air', color: '#38bdf8' },
    { key: 'waste', name: 'Sisa', color: '#fbbf24' },
    { key: 'mobility', name: 'Mobiliti', color: '#a78bfa' },
];

function MetricCards({ values }: { values: [string, number, string][] }) {
    return <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {values.map(([label, value, detail]) => <MetricCard hardcoded={isDemoAuth} key={label} metric={{ label, value: formatIndicatorNumber.format(value), detail }} wrapText />)}
    </div>;
}

function trendPoints(year: number, history: IndicatorHistoryPoint[], current: number) {
    const from = Math.max(2000, year - 4);
    const totals = new Map(history.map((point) => [point.year, point.value]));
    return Array.from({ length: year - from + 1 }, (_, index) => {
        const reportYear = from + index;
        return { year: reportYear, value: reportYear === year ? current : totals.get(reportYear) ?? 0 };
    });
}

export function SmartCitySummary({ records, catalog }: { records: SmartCityInitiative[]; catalog: IndicatorCatalog }) {
    const series = statusSeries.map((item) => ({ ...item, name: catalog.statuses?.[item.key] ?? item.name }));
    const count = (status: string, domain?: string) => records.filter((row) =>
        row.status === status && (!domain || row.domain === domain)).length;
    const completed = count('completed');
    const completionRate = records.length ? Math.round(completed * 1000 / records.length) / 10 : 0;
    const domains = Object.entries(catalog.domains ?? {});

    return <>
        <MetricCards values={[
            ['Inisiatif direkodkan', records.length, 'Tahun laporan'],
            ['Inisiatif siap', completed, `${formatIndicatorNumber.format(completionRate)}% daripada inisiatif direkodkan`],
            ['Domain direkodkan', new Set(records.map(({ domain }) => domain)).size, 'Domain dengan inisiatif'],
            ['Indikator dipetakan', new Set(records.flatMap(({ indicator_codes }) => indicator_codes)).size, 'Indikator unik'],
        ]} />
        <div className={graphGrid}>
            <IndicatorComparison title="Pelaksanaan mengikut domain Bandar Pintar" series={series} stacked
                rows={domains.map(([domain, name]) => ({
                    name: name.replace(/^Smart /i, ''),
                    ...Object.fromEntries(series.map(({ key }) => [key, count(key, domain)])),
                }))} />
            <IndicatorDonut title="Inisiatif mengikut status" unit="inisiatif"
                values={series.map(({ key, name, color }) => ({ name, color, value: count(key) }))} />
        </div>
    </>;
}

export function SafeCitySummary({ records, catalog, year, history }: {
    records: SafeCityCrimeRecord[]; catalog: IndicatorCatalog; year: number; history: IndicatorHistoryPoint[];
}) {
    const sum = (rows: SafeCityCrimeRecord[]) => rows.reduce((total, row) => total + row.cases, 0);
    const violent = sum(records.filter(({ category }) => catalog.categories?.[category]?.group === 'violent'));
    const property = sum(records.filter(({ category }) => catalog.categories?.[category]?.group === 'property'));
    const total = sum(records);
    const categories = Object.entries(catalog.categories ?? {});
    const areas = Object.entries(catalog.areas ?? {});

    return <>
        <MetricCards values={[
            ['Jenayah indeks', total, 'Jumlah kes direkodkan'],
            ['Jenayah kekerasan', violent, 'Kes direkodkan'],
            ['Jenayah harta benda', property, 'Kes direkodkan'],
            ['Kawasan direkodkan', new Set(records.map(({ area }) => area)).size, 'Klang Utara dan Klang Selatan'],
        ]} />
        <div className={graphGrid}>
            <IndicatorTrend title="Trend jumlah kes jenayah" rows={trendPoints(year, history, total)}
                color="#fb7185" unit="kes" line />
            <IndicatorDonut title="Pecahan jenayah indeks" unit="kes" values={[
                { name: 'Jenayah kekerasan', color: '#fb7185', value: violent },
                { name: 'Jenayah harta benda', color: '#fbbf24', value: property },
            ]} />
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
            <IndicatorComparison title="Jenis jenayah mengikut daerah" series={districts}
                rows={categories.map(([category, item]) => ({
                    name: item.label,
                    ...Object.fromEntries(districts.map((district) => [
                        district.key,
                        sum(records.filter((row) => row.category === category && catalog.areas?.[row.area]?.district === district.name)),
                    ])),
                }))} />
            <IndicatorComparison title="Kes mengikut kawasan" series={[{ key: 'cases', name: 'Jumlah kes', color: '#22d3ee' }]}
                rows={areas.map(([key, area]) => ({ name: area.label, cases: sum(records.filter((row) => row.area === key)) }))
                    .sort((left, right) => right.cases - left.cases)} />
        </div>
    </>;
}

export function LowCarbonSummary({ records, catalog, year, history }: {
    records: LowCarbonMeasurement[]; catalog: IndicatorCatalog; year: number; history: IndicatorHistoryPoint[];
}) {
    const breakdown = emissionSectors.map(({ key, name, color }) => ({
        name: catalog.sectors?.[key]?.label ?? name,
        color,
        value: records.find(({ sector }) => sector === key)?.carbon_tonnes ?? 0,
    }));
    const total = breakdown.reduce((sum, item) => sum + Math.round(item.value * 1000), 0) / 1000;
    const greenery = records.find(({ sector }) => sector === 'greenery');
    const recycled = records.find(({ sector, method }) => sector === 'waste' && method === 'estimate')?.activity_value ?? 0;

    return <>
        <MetricCards values={[
            ['Pelepasan karbon direkodkan', total, 'tCO₂e'],
            ['Serapan karbon direkodkan', greenery?.carbon_tonnes ?? 0, 'tCO₂e · Kehijauan dan badan air'],
            ['Sisa dikitar semula', recycled, 'Tan · Kaedah kitar semula'],
            ['Kehijauan dan badan air', greenery?.activity_value ?? 0, 'Hektar direkodkan'],
        ]} />
        <div className={graphGrid}>
            <IndicatorTrend title="Trend pelepasan karbon tahunan" rows={trendPoints(year, history, total)}
                color="#34d399" unit="tCO₂e" />
            <IndicatorDonut title="Pelepasan karbon mengikut sektor" values={breakdown} unit="tCO₂e" />
        </div>
        {records.some(({ carbon_tonnes }) => carbon_tonnes === null) && <p className="px-1 text-sm text-slate-400 light:text-slate-600">
            Jumlah pelepasan dan serapan menggunakan nilai karbon yang telah dimasukkan.
        </p>}
    </>;
}
