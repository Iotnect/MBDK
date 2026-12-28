import type { StatMetric } from '../types';
import { useEffect, useState } from 'react';
import { isDemoAuth } from '../auth';
import { retryNote, useAutomaticRetry } from '../services/automaticRetry';
import type { DistrictYear } from './DistrictPopulationPanel';
import type { PopulationProfile } from './PopulationProfilePanel';
import { MetricCard } from './ui';
import { PopulationChart, type PopulationChartData } from './PopulationChart';

type SharedField = 'residents' | 'women' | 'men' | 'density';

const ethnicGroups = [
    { key: 'ethnic_malay', name: 'Melayu', fill: '#2563eb' },
    { key: 'ethnic_other_bumiputera', name: 'Bumiputera lain', fill: '#0891b2' },
    { key: 'ethnic_chinese', name: 'Cina', fill: '#d97706' },
    { key: 'ethnic_indian', name: 'India', fill: '#7c3aed' },
    { key: 'ethnic_other_citizen', name: 'Warganegara lain', fill: '#059669' },
    { key: 'non_citizen', name: 'Bukan warganegara', fill: '#64748b' },
] as const;

const numberFormat = new Intl.NumberFormat('ms-MY', { maximumFractionDigits: 2 });

function latestWithValue<T extends { year: number }>(records: T[], value: (record: T) => number | null): T | undefined {
    return records.reduce<T | undefined>((latest, record) => {
        if (value(record) == null) { return latest; }
        return !latest || record.year > latest.year ? record : latest;
    }, undefined);
}

export function PopulationSummaryCards({ districtYears }: { districtYears: DistrictYear[] }) {
    const [profiles, setProfiles] = useState<PopulationProfile[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        async function loadProfiles() {
            try {
                let data: PopulationProfile[];
                try {
                    const response = await fetch('/api/v1/population-profiles', { headers: { Accept: 'application/json' }, signal: controller.signal });
                    if (!response.ok) { throw new Error('API tidak tersedia.'); }
                    data = ((await response.json()) as { data: PopulationProfile[] }).data;
                } catch (cause) {
                    if (controller.signal.aborted) { return; }
                    const response = await fetch(`${import.meta.env.BASE_URL}population-profile.json`, { signal: controller.signal });
                    if (!response.ok) { throw cause; }
                    data = ((await response.json()) as { data: PopulationProfile[] }).data;
                }
                if (isDemoAuth) {
                    try {
                        const drafts = JSON.parse(localStorage.getItem('mbdk-population-profiles') ?? '[]') as PopulationProfile[];
                        if (Array.isArray(drafts)) { data = [...drafts, ...data.filter(({ year }) => !drafts.some((item) => item.year === year))]; }
                    } catch { /* Ignore invalid local drafts. */ }
                }
                if (!controller.signal.aborted) { setProfiles(data); }
            } catch {
                if (!controller.signal.aborted) {
                    setProfiles((current) => current ?? []);
                    setFailed(true);
                }
            }
        }
        void loadProfiles();
        return () => controller.abort();
    }, [attempt]);

    useAutomaticRetry({ failed, loaded: !!profiles?.length, retry: () => { setFailed(false); setAttempt((value) => value + 1); } });

    const cards: StatMetric[] = [];

    function addShared(field: SharedField, label: string, unit = '') {
        const district = latestWithValue(districtYears, (record) => record[field]);
        const profile = latestWithValue(profiles ?? [], (record) => record[field]);
        const useDistrict = district && (!profile || district.year >= profile.year);
        const selected = useDistrict ? district : profile;
        if (!selected) { return; }
        const scope = useDistrict ? 'Daerah Klang' : 'Kawasan pentadbiran MBDK';
        cards.push({ label: `${label} · ${selected.year}`, value: numberFormat.format(selected[field] ?? 0), detail: `${scope}${unit}` });
    }

    addShared('residents', 'Jumlah penduduk');

    if (profiles === null) { return <p role="status">Memuatkan ringkasan populasi…</p>; }

    const genderSources = [
        ...districtYears.map((record) => ({ ...record, scope: 'Daerah Klang' })),
        ...profiles.map((record) => ({ ...record, scope: 'Kawasan pentadbiran MBDK' })),
    ].filter((record) => record.women != null && record.men != null).sort((a, b) => b.year - a.year);
    const gender = genderSources[0];
    const age = [...districtYears].sort((a, b) => b.year - a.year).find((record) => record.age_0_14 != null && record.age_15_64 != null && record.age_65_plus != null);
    const income = latestWithValue(districtYears, (record) => record.median_household_income != null && record.mean_household_income != null ? record.year : null);
    const ethnicity = latestWithValue(districtYears, (record) => ethnicGroups.every(({ key }) => record[key] != null) ? record.year : null);
    const poverty = latestWithValue(districtYears, (record) => record.poverty_rate);
    const employment = latestWithValue(profiles, (record) => record.employed != null && record.unemployed != null ? record.year : null);
    const area = latestWithValue(profiles, (record) => record.area_km2);
    const participation = latestWithValue(profiles, (record) => record.labour_participation);
    const ageTotal = age ? age.age_0_14! + age.age_15_64! + age.age_65_plus! : 0;
    const workingAgeShare = age && ageTotal > 0 ? (age.age_15_64! / ageTotal * 100).toFixed(1) : null;
    if (age) {
        cards.push({ label: `Penduduk umur bekerja · ${age.year}`, value: numberFormat.format(age.age_15_64!), detail: `Umur 15–64${workingAgeShare ? ` · ${workingAgeShare}%` : ''}` });
    }
    if (income) {
        cards.push({ label: `Pendapatan penengah · ${income.year}`, value: `RM ${numberFormat.format(income.median_household_income)}`, detail: 'Isi rumah · Daerah Klang' });
    }
    if (poverty) {
        cards.push({ label: `Kadar kemiskinan mutlak · ${poverty.year}`, value: `${Number(poverty.poverty_rate).toFixed(1)}%`, detail: 'Isi rumah · Daerah Klang' });
    }
    addShared('density', 'Kepadatan penduduk', ' · penduduk / km²');
    const districtChart = (record: DistrictYear, values: PopulationChartData['values']): PopulationChartData => ({ year: record.year, scope: 'Daerah Klang', sourceUrl: record.source_url, values });

    return <div className="flex flex-col gap-3">
        {failed && <p className="text-sm text-amber-300 light:text-amber-800" role="alert">Data pelengkap tidak dapat dimuatkan. {retryNote}</p>}
        {cards.length === 0 && <p className="text-sm text-slate-400 light:text-slate-600">Belum ada rekod populasi. Tambah rekod melalui butang Key in data tahun baharu.</p>}
        <div className={`grid gap-2 sm:grid-cols-2 ${cards.length > 4 ? 'lg:grid-cols-3 xl:grid-cols-5' : 'lg:grid-cols-4'}`}>
            {cards.map((metric) => <MetricCard key={metric.label} metric={metric} wrapText compact />)}
        </div>
        <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
            <PopulationChart title="Populasi mengikut umur" summary={workingAgeShare ? `${workingAgeShare}% daripada pecahan umur direkodkan berada dalam lingkungan umur bekerja (15–64 tahun).` : undefined} data={age ? districtChart(age, [
                { name: 'Umur 0–14', value: age.age_0_14!, fill: '#2563eb' },
                { name: 'Umur 15–64', value: age.age_15_64!, fill: '#0891b2' },
                { name: 'Umur 65 ke atas', value: age.age_65_plus!, fill: '#d97706' },
            ]) : undefined} />
            <PopulationChart title="Pendapatan isi rumah" currency data={income ? districtChart(income, [
                { name: 'Penengah', value: income.median_household_income, fill: '#2563eb' },
                { name: 'Purata', value: income.mean_household_income, fill: '#0891b2' },
            ]) : undefined} />
            <PopulationChart title="Komposisi jantina" donut data={gender ? {
                year: gender.year, scope: gender.scope, sourceUrl: gender.source_url, values: [
                    { name: 'Perempuan', value: gender.women!, fill: '#0891b2' },
                    { name: 'Lelaki', value: gender.men!, fill: '#2563eb' },
                ],
            } : undefined} />
            <PopulationChart title="Komposisi etnik" wide data={ethnicity ? {
                year: ethnicity.year, scope: 'Daerah Klang', sourceUrl: ethnicity.ethnicity_source_url || ethnicity.source_url,
                values: ethnicGroups.map(({ key, name, fill }) => ({ name, value: ethnicity[key]!, fill })),
            } : undefined} />
            <PopulationChart title="Rekod pekerjaan" data={employment ? {
                year: employment.year, scope: 'Kawasan pentadbiran MBDK', sourceUrl: employment.source_url, values: [
                    { name: 'Penduduk bekerja', value: employment.employed, fill: '#0891b2' },
                    { name: 'Tidak bekerja', value: employment.unemployed, fill: '#d97706' },
                ],
            } : undefined} />
        </div>
        {(area || participation || poverty) && <dl className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-400 light:text-slate-600">
            {area && <div><dt>Luas kawasan · {area.year}</dt><dd className="mt-1 font-medium text-slate-200 light:text-slate-800">{numberFormat.format(area.area_km2)} km² · Kawasan pentadbiran MBDK</dd></div>}
            {participation && <div><dt>Kadar penyertaan tenaga buruh · {participation.year}</dt><dd className="mt-1 font-medium text-slate-200 light:text-slate-800">{numberFormat.format(participation.labour_participation)}% · Kawasan pentadbiran MBDK</dd></div>}
            {poverty && <div><dt>Sumber kadar kemiskinan · {poverty.year}</dt><dd className="mt-1 font-medium"><a className="text-cyan-300 underline light:text-cyan-700" href={poverty.poverty_source_url || poverty.source_url} target="_blank" rel="noopener noreferrer">{new URL(poverty.poverty_source_url || poverty.source_url).hostname}</a></dd></div>}
        </dl>}
    </div>;
}
