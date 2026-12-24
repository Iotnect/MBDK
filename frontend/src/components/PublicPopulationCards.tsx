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

    const [total, women, men] = cards;
    const separateDatasets = cards.length > 0 && [women, men].some((card) => card.value !== null && (card.scope !== total.scope || card.year !== total.year));
    const renderCard = ({ label, value, year, scope }: PopulationCard, index: number) => <article className={index === 0 ? 'min-w-0 max-sm:col-span-2' : 'min-w-0'} key={label}>
        <h2 className="text-sm font-semibold text-slate-100">{label}</h2>
        <p className={`mt-0.5 font-extrabold tabular-nums tracking-tight ${index === 0 ? 'text-4xl/10 text-diraja-300 lg:text-3xl/10 xl:text-4xl/10' : 'text-2xl/10 text-white xl:text-3xl/10'}`}>{value === null ? 'Belum ada data' : format.format(value)}</p>
        <p className="mt-1 text-xs leading-4 text-slate-200">{scope}{year !== null ? `\u00a0·\u00a0${year}` : ''}</p>
    </article>;

    return <section aria-label="Statistik penduduk" className="mt-5 rounded-xl bg-[#0e1c1f] px-5 py-4 text-white lg:absolute lg:right-5 lg:top-[6.5rem] lg:mt-0 lg:w-[48%]">
        {error ? <p className="text-sm font-semibold" role="alert">{error}</p> : cards.length === 0 ? <p className="text-sm" role="status">Memuatkan statistik penduduk…</p> : <>
            <div className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-[1.3fr_1fr_1fr]">{cards.map(renderCard)}</div>
            {separateDatasets && <p className="mt-2 text-xs leading-4 text-slate-200">Pecahan jantina daripada set data berasingan, bukan pecahan jumlah penduduk {total.scope} {total.year}.</p>}
        </>}
    </section>;
}
