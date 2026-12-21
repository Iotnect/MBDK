import { useEffect, useState } from 'react';

interface PopulationRecord {
    year: number;
    residents: number;
    women: number | null;
    men: number | null;
}

interface PopulationCard {
    label: string;
    value: number | null;
    year: number | null;
    scope: string;
}

const format = new Intl.NumberFormat('ms-MY');

async function loadRecords(path: string, fallback: string, signal: AbortSignal): Promise<PopulationRecord[]> {
    try {
        const response = await fetch(path, { headers: { Accept: 'application/json' }, signal });
        if (!response.ok) { throw new Error('API tidak tersedia.'); }
        return ((await response.json()) as { data: PopulationRecord[] }).data;
    } catch (error) {
        if (signal.aborted) { throw error; }
        const response = await fetch(`${import.meta.env.BASE_URL}${fallback}`, { signal });
        if (!response.ok) { throw new Error('Statistik penduduk gagal dimuatkan.'); }
        return ((await response.json()) as { data: PopulationRecord[] }).data;
    }
}

export function PublicPopulationCards() {
    const [cards, setCards] = useState<PopulationCard[]>([]);
    const [error, setError] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        void Promise.all([
            loadRecords('/api/v1/district-population-years', 'district-population-years.json', controller.signal),
            loadRecords('/api/v1/population-profiles', 'population-profile.json', controller.signal),
        ]).then(([districtYears, councilProfiles]) => {
            if (controller.signal.aborted) { return; }
            const district = [...districtYears].sort((a, b) => b.year - a.year);
            const council = [...councilProfiles].sort((a, b) => b.year - a.year);
            const total = district[0] ?? council[0];
            const genderCard = (field: 'women' | 'men', label: string): PopulationCard => {
                const districtRecord = district.find((record) => record[field] != null);
                const source = districtRecord ?? council.find((record) => record[field] != null);
                return { label, value: source?.[field] ?? null, year: source?.year ?? null, scope: districtRecord ? 'Daerah Klang' : 'Kawasan pentadbiran MBDK' };
            };
            setCards([
                { label: 'Jumlah penduduk', value: total?.residents ?? null, year: total?.year ?? null, scope: district[0] ? 'Daerah Klang' : 'Kawasan pentadbiran MBDK' },
                genderCard('women', 'Perempuan'),
                genderCard('men', 'Lelaki'),
            ]);
        }).catch(() => {
            if (!controller.signal.aborted) { setError('Statistik penduduk tidak dapat dimuatkan.'); }
        });
        return () => controller.abort();
    }, []);

    return <section aria-label="Statistik penduduk" className="mt-8">
        {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : cards.length === 0 ? <p className="text-sm text-slate-500" role="status">Memuatkan statistik penduduk…</p> :
            <div className="grid gap-3 sm:grid-cols-3">
                {cards.map(({ label, value, year, scope }) => <article className="rounded-xl border border-amber-200 bg-white p-4 shadow-sm" key={label}>
                    <h2 className="text-xs font-semibold text-slate-600">{label}</h2>
                    <p className="mt-2 text-xl font-bold tabular-nums text-slate-900 xl:text-2xl">{value === null ? 'Belum ada data' : format.format(value)}</p>
                    <p className="mt-2 text-[11px] text-slate-500">{scope}{year !== null ? ` · ${year}` : ''}</p>
                </article>)}
            </div>}
    </section>;
}
