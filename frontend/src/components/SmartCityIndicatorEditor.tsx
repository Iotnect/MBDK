import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { saveSmartCityIndicator, type CatalogIndicator, type SmartCityCatalogReport } from '../services/smartCityCatalog';

const input = 'min-w-0 rounded-lg border border-slate-600 bg-ink-950 px-3 py-2 text-sm text-white light:border-slate-300 light:bg-white light:text-slate-900';
const field = 'grid min-w-0 gap-1.5 text-sm';

export function SmartCityIndicatorEditor({ indicator, catalog, onSaved, onClose }: {
    indicator: CatalogIndicator; catalog: SmartCityCatalogReport['data'];
    onSaved: (indicator: CatalogIndicator) => void; onClose: () => void;
}) {
    const [draft, setDraft] = useState<CatalogIndicator>({ ...indicator, links: indicator.links.map((link) => ({ ...link })) });
    const [search, setSearch] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const form = useRef<HTMLFormElement>(null);
    useEffect(() => { form.current?.focus(); form.current?.scrollIntoView({ block: 'start' }); }, []);

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (saving) { return; }
        setSaving(true); setError('');
        try { onSaved(await saveSmartCityIndicator(draft)); }
        catch (cause) { setError(cause instanceof Error ? cause.message : 'Pemetaan gagal disimpan.'); }
        finally { setSaving(false); }
    }

    function toggleInitiative(code: string, checked: boolean) {
        setDraft((current) => ({ ...current,
            domain_mapping_note: null, domain_confirmed: false,
            initiative_codes: checked ? [...current.initiative_codes, code] : current.initiative_codes.filter((value) => value !== code),
            links: current.links.map((link) => !checked && link.initiative_code === code ? { ...link, initiative_code: null } : link),
        }));
    }

    return <form aria-label={`Kemaskini pemetaan indikator ${indicator.code}`} className="grid scroll-mt-24 gap-4 rounded-xl border border-cyan-500/40 bg-ink-850 p-4 text-slate-200 light:bg-white light:text-slate-800 sm:p-5" onSubmit={submit} ref={form} tabIndex={-1}>
        <div><h3 className="font-bold">Kemaskini indikator {indicator.code} · {indicator.name}</h3><p className="mt-1 text-sm text-slate-400 light:text-slate-600">Perubahan pemetaan dan pautan akan dipaparkan di portal awam.</p></div>
        <fieldset className="grid min-w-0 gap-4" disabled={saving}>
            <label className={field}>Domain indikator
                <select className={input} value={draft.domain ?? ''} onChange={(event) => setDraft({ ...draft, domain: event.target.value || null, domain_confirmed: false, domain_mapping_note: null })}>
                    <option value="">Belum dipetakan</option>
                    {Object.entries(catalog.domains).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </select>
            </label>
            <label className="flex items-start gap-2 text-sm"><input checked={draft.domain_confirmed} disabled={!draft.domain} onChange={(event) => setDraft({ ...draft, domain_confirmed: event.target.checked })} type="checkbox" /><span>Domain, inisiatif dan pautan telah disahkan JPB</span></label>
            <label className={field}>Asas pemetaan domain (pilihan)<textarea className={input} maxLength={2000} rows={3} value={draft.domain_mapping_note ?? ''} onChange={(event) => setDraft({ ...draft, domain_mapping_note: event.target.value || null })} /></label>
            <fieldset className="grid gap-3 rounded-lg border border-slate-700 p-3 light:border-slate-200">
                <legend className="px-1 text-sm font-semibold">Inisiatif berkaitan · {draft.initiative_codes.length} dipilih</legend>
                <label className={field}>Cari inisiatif mengikut kod atau nama<input className={input} onChange={(event) => setSearch(event.target.value)} type="search" value={search} /></label>
                <div className="grid max-h-64 gap-3 overflow-y-auto sm:grid-cols-2">
                    {catalog.initiatives.filter((item) => `${item.code} ${item.name}`.toLowerCase().includes(search.toLowerCase().trim())).map((item) => <label className="flex items-start gap-2 text-sm" key={item.code}>
                        <input checked={draft.initiative_codes.includes(item.code)} className="mt-1" onChange={(event) => toggleInitiative(item.code, event.target.checked)} type="checkbox" />
                        <span>{item.source_code} · {item.name}<span className="block text-xs text-slate-400 light:text-slate-500">{catalog.domains[item.domain]}</span></span>
                    </label>)}
                </div>
            </fieldset>
            {indicator.unresolved_codes.length > 0 && <div className="rounded-lg border border-amber-500/40 p-3 text-sm">
                <p>Rujukan Excel belum dikenal pasti: {indicator.unresolved_codes.join(', ')}. Pilih inisiatif yang betul di atas selepas semakan.</p>
                <label className="mt-2 flex items-start gap-2"><input checked={draft.unresolved_codes.length === 0} type="checkbox" onChange={(event) => setDraft({ ...draft, unresolved_codes: event.target.checked ? [] : indicator.unresolved_codes })} />Rujukan ini telah disemak; keluarkan daripada senarai menunggu.</label>
            </div>}
            <fieldset className="grid gap-3 rounded-lg border border-slate-700 p-3 light:border-slate-200">
                <legend className="px-1 text-sm font-semibold">Pautan rujukan dan inisiatif</legend>
                <p className="text-xs text-slate-400 light:text-slate-600">Pilih pemilik inisiatif jika sudah dikenal pasti. Pautan lain kekal sebagai rujukan indikator.</p>
                {draft.links.map((link, index) => <div className="grid min-w-0 gap-2 rounded-lg border border-slate-700 p-3 light:border-slate-200" key={index}>
                    <label className={field}>Nama pautan {index + 1}<input className={input} maxLength={160} required value={link.label} onChange={(event) => setDraft({ ...draft, links: draft.links.map((value, position) => position === index ? { ...value, label: event.target.value } : value) })} /></label>
                    <label className={field}>URL pautan {index + 1}<input className={input} maxLength={2048} placeholder="https://" required type="url" value={link.url} onChange={(event) => setDraft({ ...draft, links: draft.links.map((value, position) => position === index ? { ...value, url: event.target.value } : value), domain_confirmed: false })} /></label>
                    <label className={field}>Inisiatif pemilik pautan {index + 1}<select className={input} value={link.initiative_code ?? ''} onChange={(event) => setDraft({ ...draft, links: draft.links.map((value, position) => position === index ? { ...value, initiative_code: event.target.value || null } : value), domain_confirmed: false })}>
                        <option value="">Rujukan indikator · belum dipadankan kepada inisiatif</option>
                        {catalog.initiatives.filter((item) => draft.initiative_codes.includes(item.code)).map((item) => <option key={item.code} value={item.code}>{item.source_code} · {item.name}</option>)}
                    </select></label>
                    <label className="flex items-start gap-2 text-sm"><input checked={link.staff_only ?? false} className="mt-1" onChange={(event) => setDraft({ ...draft, links: draft.links.map((value, position) => position === index ? { ...value, staff_only: event.target.checked } : value), domain_confirmed: false })} type="checkbox" /><span>Pautan {index + 1} memerlukan log masuk pegawai</span></label>
                    <button className="flex w-fit items-center gap-2 py-1 text-sm text-red-400 light:text-red-700" type="button" onClick={() => setDraft({ ...draft, links: draft.links.filter((_, position) => position !== index), domain_confirmed: false })}><Trash2 size={15} />Buang pautan {index + 1}</button>
                </div>)}
                <button className="flex w-fit items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-sm light:border-slate-300" type="button" onClick={() => setDraft({ ...draft, links: [...draft.links, { label: '', url: '', initiative_code: null, staff_only: false }], domain_confirmed: false })}><Plus size={15} />Tambah pautan</button>
            </fieldset>
            <label className={field}>Catatan pautan<textarea className={input} maxLength={4000} rows={2} value={draft.link_notes ?? ''} onChange={(event) => setDraft({ ...draft, link_notes: event.target.value || null })} /></label>
            {error && <p className="text-sm text-red-400 light:text-red-700" role="alert">{error}</p>}
            <div className="flex flex-wrap gap-3"><button className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white" type="submit"><Save size={15} />{saving ? 'Menyimpan…' : 'Simpan pemetaan'}</button><button className="rounded-lg border border-slate-600 px-4 py-2 text-sm light:border-slate-300" onClick={onClose} type="button">Batal</button></div>
        </fieldset>
    </form>;
}
