import { useEffect, useState, type FormEvent } from 'react';
import { isDemoAuth } from '../auth';
import { readStaffSession } from '../services/session';
import { MetricCard, Panel } from './ui';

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
    { key: 'source_url', label: 'Pautan sumber' },
];

const format = new Intl.NumberFormat('ms-MY', { maximumFractionDigits: 2 });
const inputClass = 'w-full rounded-lg border border-slate-700 bg-ink-950 px-3 py-2 text-sm text-slate-100 light:border-slate-300 light:text-slate-900';
const blank: DistrictYear = {
    year: new Date().getFullYear(), residents: 0, women: null, men: null, density: 0,
    median_household_income: 0, mean_household_income: 0,
    age_0_14: null, age_15_64: null, age_65_plus: null, source_url: '',
};

export function DistrictPopulationPanel({ onRecordsChange }: { onRecordsChange?: (records: DistrictYear[]) => void }) {
    const [records, setRecords] = useState<DistrictYear[]>([]);
    const [form, setForm] = useState<DistrictYear | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [usingFallback, setUsingFallback] = useState(false);

    useEffect(() => { onRecordsChange?.(records); }, [onRecordsChange, records]);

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
            setForm(null);
            setMessage(isDemoAuth ? 'Rekod daerah disimpan dalam pelayar ini.' : 'Rekod daerah berjaya disimpan.');
        } catch (cause) { setError(cause instanceof Error ? cause.message : 'Rekod gagal disimpan.'); }
        finally { setSaving(false); }
    }

    if (loading) { return <p role="status">Memuatkan siri tahunan daerah…</p>; }

    return <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-semibold">Populasi daerah Klang</h2><p className="text-xs text-slate-400 light:text-slate-600">{records[0] ? `Tahun rujukan terkini: ${records[0].year}` : 'Belum ada rekod populasi.'}</p></div>{(!usingFallback || isDemoAuth) && <button className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white" onClick={() => setForm({ ...blank })} type="button">Key-in tahun baharu</button>}</div>
        {usingFallback && !isDemoAuth && <p className="text-sm text-amber-300 light:text-amber-800" role="status">API belum tersedia. Data rujukan dipaparkan; key-in akan tersedia selepas backend dikemas kini.</p>}
        {error && <p className="text-sm text-red-300 light:text-red-700" role="alert">{error}</p>}
        {message && <p className="text-sm text-emerald-300 light:text-emerald-700" role="status">{message}</p>}
        {records[0] && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard metric={{ label: `Jumlah penduduk · ${records[0].year}`, value: format.format(records[0].residents), detail: 'Daerah Klang' }} />
            {(['women', 'men'] as const).map((field) => {
                const item = records.find((year) => year[field] != null);
                return item && <MetricCard key={field} metric={{ label: `${field === 'women' ? 'Perempuan' : 'Lelaki'} · ${item.year}`, value: format.format(item[field] ?? 0), detail: 'Daerah Klang' }} />;
            })}
            <MetricCard metric={{ label: `Kepadatan penduduk · ${records[0].year}`, value: format.format(records[0].density), detail: 'Daerah Klang · penduduk / km²' }} />
            <MetricCard metric={{ label: `Pendapatan isi rumah penengah · ${records[0].year}`, value: `RM ${format.format(records[0].median_household_income)}`, detail: 'Daerah Klang' }} />
            <MetricCard metric={{ label: `Pendapatan isi rumah purata · ${records[0].year}`, value: `RM ${format.format(records[0].mean_household_income)}`, detail: 'Daerah Klang' }} />
        </div>}
        {form && <Panel title={`Key-in daerah Klang · ${form.year}`}><form className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-4" onSubmit={(event) => void save(event)}>
            {fields.map(({ key, label, optional }) => <label className="grid gap-1 text-xs text-slate-300 light:text-slate-700" key={key}>{label}
                <input className={inputClass} min={key === 'year' ? 2000 : 0} onChange={(event) => setForm((current) => current && ({ ...current, [key]: key === 'source_url' ? event.target.value : event.target.value === '' && optional ? null : Number(event.target.value) }))} required={!optional} step={key.includes('income') ? '0.01' : '1'} type={key === 'source_url' ? 'url' : 'number'} value={form[key] ?? ''} />
            </label>)}
            <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-4"><button className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={saving} type="submit">Simpan rekod</button><button className="panel px-4 py-2 text-sm" onClick={() => setForm(null)} type="button">Batal</button></div>
        </form></Panel>}
        <Panel title="Penduduk, kepadatan dan pendapatan isi rumah">
            <div className="overflow-x-auto" role="region" aria-label="Siri tahunan penduduk daerah Klang" tabIndex={0}><table className="w-full min-w-[42rem] text-left text-sm"><thead className="border-b border-slate-700 light:border-slate-300"><tr>{['Tahun', 'Penduduk', 'Kepadatan / km²', 'Penengah isi rumah', 'Purata isi rumah', 'Tindakan'].map((label) => <th className="px-4 py-3" key={label} scope="col">{label}</th>)}</tr></thead><tbody>{records.map((item) => <tr className="border-b border-slate-800 light:border-slate-200" key={item.year}><th className="px-4 py-3" scope="row">{item.year}</th><td className="px-4 py-3">{format.format(item.residents)}</td><td className="px-4 py-3">{format.format(item.density)}</td><td className="px-4 py-3">RM {format.format(item.median_household_income)}</td><td className="px-4 py-3">RM {format.format(item.mean_household_income)}</td><td className="px-4 py-3">{(!usingFallback || isDemoAuth) && <button className="underline" onClick={() => setForm({ ...item })} type="button">Kemaskini {item.year}</button>}</td></tr>)}</tbody></table></div>
        </Panel>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {records.filter((item) => item.age_0_14 !== null).slice(0, 1).map((item) => <div className="contents" key={item.year}>
                <MetricCard metric={{ label: `Umur 0–14 · ${item.year}`, value: format.format(item.age_0_14 ?? 0), detail: 'Penduduk daerah Klang' }} />
                <MetricCard metric={{ label: `Umur 15–64 · ${item.year}`, value: format.format(item.age_15_64 ?? 0), detail: 'Penduduk daerah Klang' }} />
                <MetricCard metric={{ label: `Umur 65 ke atas · ${item.year}`, value: format.format(item.age_65_plus ?? 0), detail: 'Penduduk daerah Klang' }} />
            </div>)}
        </div>
        <Panel title="Pecahan umur mengikut tahun"><div className="overflow-x-auto" role="region" aria-label="Siri tahunan umur penduduk daerah Klang" tabIndex={0}><table className="w-full min-w-[30rem] text-left text-sm"><thead><tr>{['Tahun', 'Umur 0–14', 'Umur 15–64', 'Umur 65 ke atas'].map((label) => <th className="px-4 py-3" key={label} scope="col">{label}</th>)}</tr></thead><tbody>{records.filter((item) => item.age_0_14 !== null).map((item) => <tr className="border-t border-slate-800 light:border-slate-200" key={item.year}><th className="px-4 py-3" scope="row">{item.year}</th><td className="px-4 py-3">{format.format(item.age_0_14 ?? 0)}</td><td className="px-4 py-3">{format.format(item.age_15_64 ?? 0)}</td><td className="px-4 py-3">{format.format(item.age_65_plus ?? 0)}</td></tr>)}</tbody></table></div></Panel>
        <a className="text-xs text-cyan-300 underline light:text-cyan-700" href="https://dashboard.mbdk.gov.my/penduduk" rel="noopener noreferrer" target="_blank">Sumber: Dashboard MBDK · Penduduk</a>
    </div>;
}
