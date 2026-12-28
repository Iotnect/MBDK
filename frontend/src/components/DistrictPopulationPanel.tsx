import { useEffect, useRef, useState, type FormEvent } from 'react';
import { isDemoAuth } from '../auth';
import { readStaffSession } from '../services/session';
import { Panel } from './ui';
import { PopulationSummaryCards } from './PopulationSummaryCards';

export interface DistrictYear {
    year: number;
    residents: number;
    women: number | null;
    men: number | null;
    density: number;
    median_household_income: number;
    mean_household_income: number;
    age_0_14: number | null;
    age_15_64: number | null;
    age_65_plus: number | null;
    ethnic_malay: number | null;
    ethnic_other_bumiputera: number | null;
    ethnic_chinese: number | null;
    ethnic_indian: number | null;
    ethnic_other_citizen: number | null;
    non_citizen: number | null;
    ethnicity_source_url: string | null;
    poverty_rate: number | null;
    poverty_source_url: string | null;
    source_url: string;
}

const fields: { key: keyof DistrictYear; label: string; optional?: boolean }[] = [
    { key: 'year', label: 'Tahun rujukan' },
    { key: 'residents', label: 'Jumlah penduduk' },
    { key: 'women', label: 'Perempuan', optional: true },
    { key: 'men', label: 'Lelaki', optional: true },
    { key: 'density', label: 'Kepadatan (penduduk/km²)' },
    { key: 'median_household_income', label: 'Pendapatan isi rumah penengah (RM)' },
    { key: 'mean_household_income', label: 'Pendapatan isi rumah purata (RM)' },
    { key: 'age_0_14', label: 'Umur 0–14', optional: true },
    { key: 'age_15_64', label: 'Umur 15–64', optional: true },
    { key: 'age_65_plus', label: 'Umur 65 ke atas', optional: true },
    { key: 'ethnic_malay', label: 'Melayu', optional: true },
    { key: 'ethnic_other_bumiputera', label: 'Bumiputera lain', optional: true },
    { key: 'ethnic_chinese', label: 'Cina', optional: true },
    { key: 'ethnic_indian', label: 'India', optional: true },
    { key: 'ethnic_other_citizen', label: 'Warganegara lain', optional: true },
    { key: 'non_citizen', label: 'Bukan warganegara', optional: true },
    { key: 'ethnicity_source_url', label: 'Sumber data etnik (pautan)', optional: true },
    { key: 'poverty_rate', label: 'Kadar kemiskinan mutlak (%)', optional: true },
    { key: 'poverty_source_url', label: 'Sumber kadar kemiskinan (pautan)', optional: true },
    { key: 'source_url', label: 'Pautan sumber' },
];

const inputClass = 'w-full rounded-lg border border-slate-700 bg-ink-950 px-3 py-2 text-sm text-slate-100 light:border-slate-300 light:text-slate-900';
const blank: DistrictYear = {
    year: new Date().getFullYear(), residents: 0, women: null, men: null, density: 0,
    median_household_income: 0, mean_household_income: 0,
    age_0_14: null, age_15_64: null, age_65_plus: null,
    ethnic_malay: null, ethnic_other_bumiputera: null, ethnic_chinese: null, ethnic_indian: null,
    ethnic_other_citizen: null, non_citizen: null, ethnicity_source_url: null,
    poverty_rate: null, poverty_source_url: null, source_url: '',
};

export function DistrictPopulationPanel() {
    const [records, setRecords] = useState<DistrictYear[]>([]);
    const [form, setForm] = useState<DistrictYear | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [usingFallback, setUsingFallback] = useState(false);
    const [editYear, setEditYear] = useState<number | null>(null);
    const formContainer = useRef<HTMLDivElement>(null);
    const formIsOpen = form !== null;

    useEffect(() => {
        if (formIsOpen) { formContainer.current?.scrollIntoView({ block: 'start' }); }
    }, [formIsOpen]);

    useEffect(() => {
        const controller = new AbortController();
        function present(data: DistrictYear[], fallback = false) {
            if (controller.signal.aborted) { return; }
            let years = data;
            if (isDemoAuth) {
                try {
                    const draft = JSON.parse(localStorage.getItem('mbdk-district-population') ?? '[]') as DistrictYear[];
                    if (Array.isArray(draft)) { years = [...draft, ...data.filter(({ year }) => !draft.some((item) => item.year === year))]; }
                } catch { /* Ignore invalid local drafts. */ }
            }
            setRecords(years.sort((a, b) => b.year - a.year));
            setUsingFallback(fallback);
            setLoading(false);
        }
        fetch('/api/v1/district-population-years', { headers: { Accept: 'application/json' }, signal: controller.signal })
            .then(async (response) => {
                if (!response.ok) { throw new Error('Rekod daerah gagal dimuatkan.'); }
                return response.json() as Promise<{ data: DistrictYear[] }>;
            }).then(({ data }) => present(data)).catch(async (cause) => {
                if (controller.signal.aborted) { return; }
                try {
                    const response = await fetch(`${import.meta.env.BASE_URL}district-population-years.json`, { signal: controller.signal });
                    if (response.ok) { present((await response.json() as { data: DistrictYear[] }).data, true); return; }
                } catch { /* Show the loading error below. */ }
                setError(cause instanceof Error ? cause.message : 'Rekod daerah gagal dimuatkan.');
                setLoading(false);
            });
        return () => controller.abort();
    }, []);

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!form) { return; }
        setSaving(true);
        setError('');
        try {
            let saved = form;
            if (!isDemoAuth) {
                const session = await readStaffSession();
                if (!session.authorized) { throw new Error('Sesi tamat. Sila log masuk semula.'); }
                const response = await fetch('/api/v1/district-population-years', {
                    method: 'PUT', credentials: 'same-origin',
                    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': session.csrfToken },
                    body: JSON.stringify(form),
                });
                if (!response.ok) { throw new Error(response.status === 403 ? 'Akaun ini tiada kebenaran key-in.' : 'Rekod gagal disimpan. Semak semua medan.'); }
                saved = ((await response.json()) as { data: DistrictYear }).data;
            }
            const next = [saved, ...records.filter((item) => item.year !== saved.year)].sort((a, b) => b.year - a.year);
            if (isDemoAuth) { localStorage.setItem('mbdk-district-population', JSON.stringify(next)); }
            setRecords(next);
            setEditYear(saved.year);
            setForm(null);
            setMessage(isDemoAuth ? 'Rekod daerah disimpan dalam pelayar ini.' : 'Rekod daerah berjaya disimpan.');
        } catch (cause) { setError(cause instanceof Error ? cause.message : 'Rekod gagal disimpan.'); }
        finally { setSaving(false); }
    }

    if (loading) { return <p role="status">Memuatkan siri tahunan daerah…</p>; }

    return <div className="flex flex-col gap-3">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="text-lg font-semibold">Populasi daerah Klang</h2><p className="text-xs text-slate-400 light:text-slate-600">{records[0] ? `Tahun rujukan terkini: ${records[0].year}` : 'Belum ada rekod populasi.'}</p></div>
            {(!usingFallback || isDemoAuth) && <div className="flex flex-wrap items-center gap-2">
                {records.length > 0 && <>
                    <select aria-label="Tahun untuk dikemas kini" className={inputClass} style={{ width: 'auto' }} onChange={(event) => setEditYear(Number(event.target.value))} value={editYear ?? records[0].year}>
                        {records.map((record) => <option key={record.year} value={record.year}>{record.year}</option>)}
                    </select>
                    <button className="panel px-3 py-2 text-sm" type="button" onClick={() => { const record = records.find((item) => item.year === (editYear ?? records[0].year)); if (record) { setForm({ ...record }); } }}>Kemaskini {editYear ?? records[0].year}</button>
                </>}
                <button className="shrink-0 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500" onClick={() => { setMessage(''); setForm({ ...blank, year: new Date().getFullYear() }); }} type="button">Key in data tahun baharu</button>
            </div>}
        </header>
        {usingFallback && !isDemoAuth && <p className="text-sm text-amber-300 light:text-amber-800" role="status">API belum tersedia. Data rujukan dipaparkan; key-in akan tersedia selepas backend dikemas kini.</p>}
        {error && <p className="text-sm text-red-300 light:text-red-700" role="alert">{error}</p>}
        {message && <p className="text-sm text-emerald-300 light:text-emerald-700" role="status">{message}</p>}
        {form && <div className="scroll-mt-6" ref={formContainer}><Panel title={`Key-in daerah Klang · ${form.year}`}><form className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-4" onSubmit={(event) => void save(event)}>
            {fields.map(({ key, label, optional }) => <label className="grid gap-1 text-xs text-slate-300 light:text-slate-700" key={key}>{label}
                <input className={inputClass} min={key === 'year' ? 2000 : 0} max={key === 'poverty_rate' ? 100 : undefined} onChange={(event) => setForm((current) => current && ({ ...current, [key]: event.target.value === '' && optional ? null : key.endsWith('source_url') ? event.target.value : Number(event.target.value) }))} required={!optional} step={key.includes('income') || key === 'poverty_rate' ? '0.01' : '1'} type={key.endsWith('source_url') ? 'url' : 'number'} value={form[key] ?? ''} />
            </label>)}
            <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-4"><button className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={saving} type="submit">Simpan rekod</button><button className="panel px-4 py-2 text-sm" onClick={() => setForm(null)} type="button">Batal</button></div>
        </form></Panel></div>}
        <section aria-label="Ringkasan populasi penduduk" className="flex flex-col gap-3">
            <PopulationSummaryCards districtYears={records} />
        </section>
    </div>;
}
