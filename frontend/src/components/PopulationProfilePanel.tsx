import { useEffect, useState, type FormEvent } from 'react';
import { FileInput } from 'lucide-react';
import { isDemoAuth } from '../auth';
import { readStaffSession } from '../services/session';
import { MetricCard, Panel } from './ui';
import type { DistrictYear } from './DistrictPopulationPanel';

interface PopulationProfile {
    year: number;
    residents: number;
    women: number;
    men: number;
    labour_participation: number;
    employed: number;
    unemployed: number;
    area_km2: number;
    density: number;
    mukim_one: string;
    mukim_two: string;
    settlements: string;
    source: string;
    source_url: string;
}

const fields: { key: keyof PopulationProfile; label: string; type: 'number' | 'text' | 'url'; step?: string }[] = [
    { key: 'year', label: 'Tahun rujukan', type: 'number' },
    { key: 'residents', label: 'Jumlah penduduk', type: 'number' },
    { key: 'women', label: 'Perempuan', type: 'number' },
    { key: 'men', label: 'Lelaki', type: 'number' },
    { key: 'labour_participation', label: 'Kadar penyertaan tenaga buruh (%)', type: 'number', step: '0.01' },
    { key: 'employed', label: 'Penduduk bekerja', type: 'number' },
    { key: 'unemployed', label: 'Tidak bekerja', type: 'number' },
    { key: 'area_km2', label: 'Luas kawasan (km²)', type: 'number', step: '0.01' },
    { key: 'density', label: 'Kepadatan (penduduk/km²)', type: 'number' },
    { key: 'mukim_one', label: 'Mukim pertama', type: 'text' },
    { key: 'mukim_two', label: 'Mukim kedua', type: 'text' },
    { key: 'settlements', label: 'Penempatan utama (pisahkan dengan |)', type: 'text' },
    { key: 'source', label: 'Sumber laporan', type: 'text' },
    { key: 'source_url', label: 'Pautan sumber', type: 'url' },
];

const numberFormat = new Intl.NumberFormat('ms-MY', { maximumFractionDigits: 2 });
const inputClass = 'w-full rounded-lg border border-slate-700 bg-ink-950 px-3 py-2 text-sm text-slate-100 light:border-slate-300 light:text-slate-900';
const emptyProfile: PopulationProfile = {
    year: new Date().getFullYear(), residents: 0, women: 0, men: 0, labour_participation: 0,
    employed: 0, unemployed: 0, area_km2: 0, density: 0,
    mukim_one: '', mukim_two: '', settlements: '', source: '', source_url: '',
};

export function PopulationProfilePanel({ districtYears = [] }: { districtYears?: DistrictYear[] }) {
    const [records, setRecords] = useState<PopulationProfile[]>([]);
    const [year, setYear] = useState<number | null>(null);
    const [form, setForm] = useState<PopulationProfile | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [status, setStatus] = useState('');
    const [usingFallback, setUsingFallback] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        function present(data: PopulationProfile[], fallback = false) {
            if (controller.signal.aborted) { return; }
            let profiles = data;
            if (isDemoAuth) {
                try {
                    const draft = JSON.parse(localStorage.getItem('mbdk-population-profiles') ?? '[]') as PopulationProfile[];
                    if (Array.isArray(draft)) { profiles = [...draft, ...data.filter(({ year }) => !draft.some((item) => item.year === year))]; }
                } catch { /* Ignore invalid local drafts. */ }
            }
            profiles.sort((a, b) => b.year - a.year);
            setRecords(profiles);
            setYear(profiles[0]?.year ?? null);
            setUsingFallback(fallback);
            setLoading(false);
        }
        fetch('/api/v1/population-profiles', { headers: { Accept: 'application/json' }, signal: controller.signal })
            .then(async (response) => {
                if (!response.ok) { throw new Error('Rekod populasi gagal dimuatkan.'); }
                return response.json() as Promise<{ data: PopulationProfile[] }>;
            }).then(({ data }) => present(data)).catch(async (cause) => {
                if (controller.signal.aborted) { return; }
                try {
                    const response = await fetch(`${import.meta.env.BASE_URL}population-profile.json`, { signal: controller.signal });
                    if (response.ok) { present((await response.json() as { data: PopulationProfile[] }).data, true); return; }
                } catch { /* Show the loading error below. */ }
                setError(cause instanceof Error ? cause.message : 'Rekod populasi gagal dimuatkan.');
                setLoading(false);
            });
        return () => controller.abort();
    }, []);

    const record = records.find((item) => item.year === year);
    const hasNewerDistrictValue = (field: 'residents' | 'women' | 'men' | 'density'): boolean =>
        !!record && districtYears.some((item) => item.year >= record.year && item[field] != null);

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
                const response = await fetch('/api/v1/population-profiles', {
                    method: 'PUT', credentials: 'same-origin',
                    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': session.csrfToken },
                    body: JSON.stringify(form),
                });
                if (!response.ok) { throw new Error(response.status === 403 ? 'Akaun ini tiada kebenaran key-in.' : 'Rekod gagal disimpan. Semak semua medan.'); }
                saved = ((await response.json()) as { data: PopulationProfile }).data;
            }
            const next = [saved, ...records.filter((item) => item.year !== saved.year)].sort((a, b) => b.year - a.year);
            if (isDemoAuth) { localStorage.setItem('mbdk-population-profiles', JSON.stringify(next)); }
            setRecords(next);
            setYear(saved.year);
            setForm(null);
            setStatus(isDemoAuth ? 'Rekod disimpan dalam pelayar ini.' : 'Rekod populasi berjaya disimpan.');
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Rekod gagal disimpan.');
        } finally { setSaving(false); }
    }

    if (loading) { return <p role="status">Memuatkan rekod populasi…</p>; }

    return <div className="flex flex-col gap-4">
        <div><h2 className="text-lg font-semibold">Kawasan pentadbiran MBDK</h2><p className="text-xs text-slate-400 light:text-slate-600">Profil kawasan majlis daripada pelan tindakan dan <a className="underline" href="https://dashboard.mbdk.gov.my/profil_pentadbiran" rel="noopener noreferrer" target="_blank">Dashboard MBDK · Profil Pentadbiran</a>.</p></div>
        {usingFallback && !isDemoAuth && <p className="text-sm text-amber-300 light:text-amber-800" role="status">API belum tersedia. Data rujukan dipaparkan; key-in akan tersedia selepas backend dikemas kini.</p>}
        <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
                {records.length > 0 && <label className="grid gap-1 text-sm">Tahun rujukan
                    <select className={inputClass} onChange={(event) => setYear(Number(event.target.value))} value={year ?? ''}>
                        {records.map((item) => <option key={item.year} value={item.year}>{item.year}</option>)}
                    </select>
                </label>}
                {isDemoAuth && <p className="text-xs text-amber-300 light:text-amber-800">Mod demo: perubahan key-in disimpan dalam pelayar ini sahaja.</p>}
            </div>
            {(!usingFallback || isDemoAuth) && <div className="flex gap-2">
                {record && <button className="panel px-3 py-2 text-sm" onClick={() => { setStatus(''); setForm({ ...record }); }} type="button">Kemaskini</button>}
                <button className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white" onClick={() => { setStatus(''); setForm({ ...emptyProfile }); }} type="button"><FileInput size={16} />Key-in tahun baharu</button>
            </div>}
        </div>
        {error && <p className="text-sm text-red-300 light:text-red-700" role="alert">{error}</p>}
        {status && <p className="text-sm text-emerald-300 light:text-emerald-700" role="status">{status}</p>}
        {form && <Panel title={`Key-in populasi · ${form.year}`}>
            <form className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-4" onSubmit={(event) => void save(event)}>
                {fields.map(({ key, label, type, step }) => <label className={`grid gap-1 text-xs text-slate-300 light:text-slate-700 ${key === 'source' || key === 'source_url' ? 'sm:col-span-2' : ''}`} key={key}>{label}
                    <input className={inputClass} min={type === 'number' ? 0 : undefined} onChange={(event) => setForm((current) => current && ({ ...current, [key]: type === 'number' ? Number(event.target.value) : event.target.value }))} required step={step ?? (type === 'number' ? '1' : undefined)} type={type} value={form[key] ?? ''} />
                </label>)}
                <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-4"><button className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={saving} type="submit">Simpan rekod</button><button className="panel px-4 py-2 text-sm" onClick={() => setForm(null)} type="button">Batal</button></div>
            </form>
        </Panel>}
        {record ? <>
            <p className="text-sm text-slate-400 light:text-slate-600">Data tahun {record.year} · <a className="underline" href={record.source_url} rel="noopener noreferrer" target="_blank">{record.source}</a></p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {([
                    ...(!hasNewerDistrictValue('residents') ? [['Jumlah penduduk', record.residents, 'Orang']] as const : []),
                    ...(!hasNewerDistrictValue('women') ? [['Perempuan', record.women, `${record.residents ? (record.women / record.residents * 100).toFixed(1) : 0}% penduduk`]] as const : []),
                    ...(!hasNewerDistrictValue('men') ? [['Lelaki', record.men, `${record.residents ? (record.men / record.residents * 100).toFixed(1) : 0}% penduduk`]] as const : []),
                    ['Kadar penyertaan tenaga buruh', `${numberFormat.format(record.labour_participation)}%`, 'Penduduk'],
                    ['Penduduk bekerja', record.employed, 'Orang'],
                    ['Tidak bekerja', record.unemployed, 'Orang'],
                    ['Luas kawasan', `${numberFormat.format(record.area_km2)} km²`, 'Kawasan pentadbiran'],
                    ...(!hasNewerDistrictValue('density') ? [['Kepadatan penduduk', record.density, 'Penduduk / km²']] as const : []),
                ] as const).map(([label, value, detail]) => <MetricCard key={label} metric={{ label: `${label} · ${record.year}`, value: typeof value === 'number' ? numberFormat.format(value) : value, detail: detail === 'Kawasan pentadbiran' ? 'Kawasan pentadbiran MBDK' : `Kawasan pentadbiran MBDK · ${detail}` }} />)}
            </div>
            <Panel title="Mukim utama"><p className="p-4 text-sm">{record.mukim_one} · {record.mukim_two}</p></Panel>
            {record.settlements && <Panel title="Penempatan utama"><p className="p-4 text-sm">{record.settlements.split('|').map((item) => item.trim()).join(' · ')}</p></Panel>}
        </> : <Panel title="Populasi Penduduk"><p className="p-4 text-sm">Belum ada rekod populasi. Pilih Key-in tahun baharu untuk bermula.</p></Panel>}
    </div>;
}
