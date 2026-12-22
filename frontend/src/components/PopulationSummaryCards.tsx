import type { StatMetric } from '../types';
import { useEffect, useState } from 'react';
import { isDemoAuth } from '../auth';
import type { DistrictYear } from './DistrictPopulationPanel';
import type { PopulationProfile } from './PopulationProfilePanel';
import { MetricCard } from './ui';

type SharedField = 'residents' | 'women' | 'men' | 'density';
type DistrictField = 'median_household_income' | 'mean_household_income' | 'age_0_14' | 'age_15_64' | 'age_65_plus';
type ProfileField = 'labour_participation' | 'employed' | 'unemployed' | 'area_km2';

const numberFormat = new Intl.NumberFormat('ms-MY', { maximumFractionDigits: 2 });

function latestWithValue<T extends { year: number }>(records: T[], value: (record: T) => number | null): T | undefined {
    return records.reduce<T | undefined>((latest, record) => {
        if (value(record) == null) { return latest; }
        return !latest || record.year > latest.year ? record : latest;
    }, undefined);
}

export function PopulationSummaryCards({ districtYears }: { districtYears: DistrictYear[] }) {
    const [profiles, setProfiles] = useState<PopulationProfile[] | null>(null);
    const [error, setError] = useState('');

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
                    setProfiles([]);
                    setError('Data pelengkap tidak dapat dimuatkan. Muat semula halaman untuk mencuba lagi.');
                }
            }
        }
        void loadProfiles();
        return () => controller.abort();
    }, []);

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

    function addDistrict(field: DistrictField, label: string, formatValue = (value: number) => numberFormat.format(value)) {
        const record = latestWithValue(districtYears, (item) => item[field]);
        if (!record) { return; }
        cards.push({ label: `${label} · ${record.year}`, value: formatValue(record[field] ?? 0), detail: 'Daerah Klang' });
    }

    function addProfile(field: ProfileField, label: string, formatValue = (value: number) => numberFormat.format(value)) {
        const record = latestWithValue(profiles ?? [], (item) => item[field]);
        if (!record) { return; }
        cards.push({ label: `${label} · ${record.year}`, value: formatValue(record[field]), detail: 'Kawasan pentadbiran MBDK' });
    }

    addShared('residents', 'Jumlah penduduk');
    addShared('women', 'Perempuan');
    addShared('men', 'Lelaki');
    addShared('density', 'Kepadatan penduduk', ' · penduduk / km²');
    addDistrict('median_household_income', 'Pendapatan isi rumah penengah', (value) => `RM ${numberFormat.format(value)}`);
    addDistrict('mean_household_income', 'Pendapatan isi rumah purata', (value) => `RM ${numberFormat.format(value)}`);
    addDistrict('age_0_14', 'Umur 0–14');
    addDistrict('age_15_64', 'Umur 15–64');
    addDistrict('age_65_plus', 'Umur 65 ke atas');
    addProfile('labour_participation', 'Kadar penyertaan tenaga buruh', (value) => `${numberFormat.format(value)}%`);
    addProfile('employed', 'Penduduk bekerja');
    addProfile('unemployed', 'Tidak bekerja');
    addProfile('area_km2', 'Luas kawasan', (value) => `${numberFormat.format(value)} km²`);

    if (profiles === null) { return <p role="status">Memuatkan ringkasan populasi…</p>; }

    const groups = [
        { title: 'Penduduk & kawasan', columns: 'xl:grid-cols-5', labels: ['Jumlah penduduk', 'Perempuan', 'Lelaki', 'Kepadatan penduduk', 'Luas kawasan'] },
        { title: 'Pecahan umur', columns: 'xl:grid-cols-3', labels: ['Umur 0–14', 'Umur 15–64', 'Umur 65 ke atas'] },
        { title: 'Pendapatan isi rumah', columns: 'xl:grid-cols-2', labels: ['Pendapatan isi rumah penengah', 'Pendapatan isi rumah purata'] },
        { title: 'Tenaga buruh', columns: 'xl:grid-cols-3', labels: ['Kadar penyertaan tenaga buruh', 'Penduduk bekerja', 'Tidak bekerja'] },
    ];

    return <div className="flex flex-col gap-6">
        {error && <p className="text-sm text-amber-300 light:text-amber-800" role="alert">{error}</p>}
        {cards.length === 0 && <p className="text-sm text-slate-400 light:text-slate-600">Belum ada rekod populasi. Tambah rekod melalui butang Key in data tahun baharu.</p>}
        {groups.map(({ title, labels, columns }) => {
            const metrics = cards.filter((metric) => labels.includes(metric.label.split(' · ')[0]));
            return metrics.length > 0 && <section className="flex flex-col gap-3" key={title} aria-label={title}>
                <h3 className="text-sm font-semibold text-slate-200 light:text-slate-800">{title}</h3>
                <div className={`grid gap-3 sm:grid-cols-2 ${columns}`}>
                    {metrics.map((metric) => <MetricCard key={metric.label} metric={metric} wrapText />)}
                </div>
            </section>;
        })}
    </div>;
}
