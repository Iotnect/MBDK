import type { StatMetric } from '../types';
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

export function PopulationSummaryCards({ districtYears, profiles }: { districtYears: DistrictYear[]; profiles: PopulationProfile[] }) {
    const cards: StatMetric[] = [];

    function addShared(field: SharedField, label: string, unit = '') {
        const district = latestWithValue(districtYears, (record) => record[field]);
        const profile = latestWithValue(profiles, (record) => record[field]);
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
        const record = latestWithValue(profiles, (item) => item[field]);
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

    return cards.length > 0 ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((metric) => <MetricCard key={metric.label} metric={metric} />)}
    </div> : <p className="text-sm text-slate-400 light:text-slate-600">Belum ada rekod populasi.</p>;
}
