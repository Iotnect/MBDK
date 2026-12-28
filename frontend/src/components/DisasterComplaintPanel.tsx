import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { MessageSquarePlus, Save, X } from 'lucide-react';
import { isDemoAuth } from '../auth';
import { disasterCategories, disasterSeverities, saveDisasterComplaint } from '../services/disasterComplaints';

const inputClass = 'w-full min-w-0 rounded-lg border border-slate-700 bg-ink-950 px-3 py-2 text-sm text-white light:border-slate-300 light:text-slate-900';
const fieldClass = 'grid min-w-0 content-start gap-1.5 text-sm text-slate-300 light:text-slate-700';

function Section({ title, children }: { title: string; children: ReactNode }) {
    return <fieldset className="grid min-w-0 gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold text-cyan-300 light:text-cyan-700">{title}</legend>
        {children}
    </fieldset>;
}

function options(labels: Record<string, string>) {
    return Object.entries(labels).map(([code, label]) => <option key={code} value={code}>{label}</option>);
}

export function DisasterComplaintPanel({ onSaved }: { onSaved: () => void }) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const formRef = useRef<HTMLFormElement>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    function open() {
        setMessage('');
        dialogRef.current?.showModal();
    }

    function cancel() {
        formRef.current?.reset();
        setError('');
        dialogRef.current?.close();
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving) { return; }
        const input = Object.fromEntries(new FormData(event.currentTarget));
        setSaving(true);
        setError('');
        try {
            const reference = await saveDisasterComplaint(input);
            cancel();
            onSaved();
            setMessage(isDemoAuth ? 'Mod demo: borang lengkap, tetapi aduan tidak disimpan.' : `Aduan disimpan. No. rujukan: ${reference}`);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Aduan gagal disimpan. Sila cuba semula.');
        } finally {
            setSaving(false);
        }
    }

    return <>
        <div className="flex flex-wrap items-center justify-end gap-3">
            <p className="text-sm text-emerald-300 light:text-emerald-700" role="status">{message}</p>
            <button className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white" onClick={open} type="button">
                <MessageSquarePlus aria-hidden size={16} />Aduan
            </button>
        </div>
        <dialog aria-labelledby="disaster-complaint-title" className="panel m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto p-0 text-slate-200 backdrop:bg-black/70 light:text-slate-800"
            onCancel={(event) => { if (saving) { event.preventDefault(); } }} ref={dialogRef}>
            <header className="flex items-start justify-between gap-4 border-b border-slate-700/50 p-4 light:border-slate-300/50">
                <div>
                    <h2 className="text-base font-semibold text-white light:text-slate-900" id="disaster-complaint-title">Borang Aduan Bencana</h2>
                    <p className="mt-1 text-sm text-slate-400 light:text-slate-600">Rekod maklumat kejadian untuk tindakan pasukan bencana. Ruangan bertanda * wajib diisi.</p>
                </div>
                <button aria-label="Tutup borang" className="rounded-lg p-2" disabled={saving} onClick={() => dialogRef.current?.close()} type="button"><X aria-hidden size={18} /></button>
            </header>
            <form className="p-4" onSubmit={save} ref={formRef}>
                <fieldset className="grid min-w-0 gap-6" disabled={saving}>
                    {isDemoAuth && <p className="text-sm font-semibold text-amber-300 light:text-amber-800">Mod demo: aduan tidak akan disimpan.</p>}
                    <Section title="Maklumat kejadian">
                        <label className={fieldClass}>Jenis bencana *
                            <select className={inputClass} defaultValue="" name="category" required>
                                <option disabled value="">Pilih jenis bencana</option>
                                {options(disasterCategories)}
                            </select>
                        </label>
                        <label className={fieldClass}>Tahap keterukan
                            <select className={inputClass} defaultValue="" name="severity">
                                <option value="">Belum dinilai</option>
                                {options(disasterSeverities)}
                            </select>
                        </label>
                        <label className={fieldClass}>Tarikh dan masa kejadian *
                            <input className={inputClass} min="2000-01-01T00:00" name="occurred_at" required type="datetime-local" />
                        </label>
                        <label className={fieldClass}>Lokasi kejadian *
                            <input className={inputClass} maxLength={255} name="location" placeholder="Cth. Jalan, taman atau mercu tanda" required />
                        </label>
                        <label className={`${fieldClass} sm:col-span-2`}>Keterangan kejadian *
                            <textarea className={inputClass} maxLength={3000} name="description" placeholder="Terangkan keadaan semasa di lokasi" required rows={4} />
                        </label>
                    </Section>
                    <Section title="Kesan dan bantuan">
                        <label className={fieldClass}>Anggaran mangsa terjejas
                            <input className={inputClass} max={1000000} min={0} name="victims" step={1} type="number" />
                        </label>
                        <label className={fieldClass}>Bantuan diperlukan
                            <input className={inputClass} maxLength={500} name="assistance" placeholder="Cth. Bot, pusat pemindahan, makanan" />
                        </label>
                    </Section>
                    <Section title="Maklumat pengadu">
                        <label className={fieldClass}>Nama pengadu
                            <input autoComplete="off" className={inputClass} maxLength={120} name="complainant_name" />
                        </label>
                        <label className={fieldClass}>Nombor telefon
                            <input autoComplete="off" className={inputClass} maxLength={20} name="complainant_phone" placeholder="Cth. 012-345 6789" type="tel" />
                        </label>
                        <label className={`${fieldClass} sm:col-span-2`}>Maklumat tambahan
                            <textarea className={inputClass} maxLength={2000} name="notes" placeholder="Apa-apa maklumat lain yang berkaitan" rows={3} />
                        </label>
                    </Section>
                    {error && <p className="text-sm text-red-300 light:text-red-700" role="alert">{error}</p>}
                    <div className="flex flex-wrap justify-end gap-3">
                        <button className="panel px-4 py-2 text-sm" onClick={cancel} type="button">Batal</button>
                        <button className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" type="submit">
                            <Save aria-hidden size={16} />{saving ? 'Menyimpan…' : 'Simpan aduan'}
                        </button>
                    </div>
                </fieldset>
            </form>
        </dialog>
    </>;
}
