import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { isDemoAuth, useAuth } from '../auth';
import { readStaffSession } from '../services/session';
import { exportFinancialReport, financeCategories, manualReport, money, skbReport, type Comparison, type FinancialEntry, type FinancialReport } from '../services/finance';
import { MetricCard, Panel, SourceFooter } from './ui';
import { EisPanel } from './EisPanel';

const control = 'min-h-11 cursor-pointer rounded-md border border-slate-500 bg-ink-800 px-3 py-2 text-sm text-slate-100 light:text-slate-900 focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:cursor-not-allowed disabled:opacity-50';
const demoKey = 'mbdk-demo-finance-entries-v1';
class FinanceAccessError extends Error {}
const todayInKlang = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
const earlierDate = (date: string, days: number) => {
    const value = new Date(`${date}T00:00:00Z`);
    value.setUTCDate(value.getUTCDate() - days);
    return value.toISOString().slice(0, 10);
};
function isEmptySkbSummary(data: unknown): boolean {
    if (!Array.isArray(data) || data.length !== 1 || !data[0] || typeof data[0] !== 'object') { return false; }
    const row = data[0] as Record<string, unknown>;
    return Array.isArray(row.anggaranJumlahHasil) && row.anggaranJumlahHasil.length === 0
        && Array.isArray(row.anggaranJumlahBelanja) && row.anggaranJumlahBelanja.length === 0;
}
const cardMoney = (value: number | null) => value !== null && Math.abs(value) >= 1_000_000 ? `RM ${(value / 1_000_000).toLocaleString('ms-MY', { maximumFractionDigits: 2 })} Juta` : money(value);
function demoEntries(): FinancialEntry[] {
    try { const value = JSON.parse(localStorage.getItem(demoKey) ?? '[]'); return Array.isArray(value) ? value : []; }
    catch { return []; }
}

function ComparisonPanel({ title, rows }: { title: string; rows: Comparison[] }) {
    const available = rows.some((row) => row.actual !== null || row.estimate !== null);
    return <Panel hardcoded={isDemoAuth} title={title} eyebrow="RM · anggaran tahunan dan sebenar terkumpul">
        {available ? <div className="p-3"><ResponsiveContainer width="100%" height={260}><BarChart data={rows} accessibilityLayer margin={{ top: 12, right: 8, left: 0, bottom: 20 }}>
            <CartesianGrid stroke="#64748b" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" tick={{ fill: 'currentColor', fontSize: 10 }} interval={0} />
            <YAxis tick={{ fill: 'currentColor', fontSize: 10 }} tickFormatter={(value: number) => Math.abs(value) >= 1_000_000 ? `${(value / 1_000_000).toLocaleString('ms-MY', { maximumFractionDigits: 1 })} Juta` : Math.abs(value) >= 1000 ? `${(value / 1000).toLocaleString('ms-MY', { maximumFractionDigits: 1 })}K` : value.toLocaleString('ms-MY')} width={65} />
            <Tooltip contentStyle={{ background: 'var(--color-ink-900)', color: 'inherit', border: '1px solid #64748b' }} itemStyle={{ color: 'inherit' }} formatter={(value) => money(typeof value === 'number' ? value : null)} />
            <Legend formatter={(value) => <span className="text-slate-200 light:text-slate-800">{value}</span>} /><Bar dataKey="estimate" name="Anggaran" fill="#94a3b8" isAnimationActive={false} /><Bar dataKey="actual" name="Sebenar" fill="#3b82f6" isAnimationActive={false} />
        </BarChart></ResponsiveContainer></div> : <p className="p-4 text-sm">Tiada data untuk sumber dan tarikh yang dipilih.</p>}
        <div className="overflow-auto" tabIndex={0} aria-label={`Butiran ${title}`}><table className="w-full text-left text-xs"><caption className="sr-only">{title}, butiran nilai dan sumber</caption><thead><tr>{['Kategori', 'Anggaran (RM)', 'Sebenar (RM)', 'Tarikh / sumber'].map((head) => <th className="px-3 py-2" key={head} scope="col">{head}</th>)}</tr></thead><tbody>{rows.map((row) => <tr className="border-t border-slate-600" key={row.name}><th className="px-3 py-2 font-medium" scope="row">{row.name}</th><td className="whitespace-nowrap px-3 py-2">{money(row.estimate)}</td><td className="whitespace-nowrap px-3 py-2">{money(row.actual)}</td><td className="px-3 py-2">{row.date ?? 'Mengikut tarikh permintaan'}{row.source && <span className="block">{row.source}</span>}</td></tr>)}</tbody></table></div>
    </Panel>;
}

function EntryForm({ date, onSaved, recent }: { date: string; onSaved: (date: string) => void; recent: FinancialEntry[] }) {
    const { user, expireSession } = useAuth();
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const formRef = useRef<HTMLFormElement>(null);
    async function save(form: HTMLFormElement) {
        setBusy(true); setMessage('');
        const fields = new FormData(form);
        const body = Object.fromEntries(fields.entries());
        try {
            if (isDemoAuth) {
                const rows = demoEntries();
                const entry: FinancialEntry = { id: Date.now(), report_date: body.report_date as string, category: body.category as string, estimate: body.estimate as string, actual: body.actual as string, source: body.source as string, author: 'Pegawai demo', created_at: new Date().toISOString() };
                localStorage.setItem(demoKey, JSON.stringify([...rows, entry]));
            } else {
                const session = await readStaffSession();
                const response = await fetch('/api/v1/finance/entries', { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': session.csrfToken }, body: JSON.stringify(body) });
                if (response.status === 401) { expireSession(); return; }
                const result = await response.json();
                if (!response.ok) { throw new Error(result.errors ? Object.values(result.errors).flat().join(' ') : result.message ?? 'Rekod gagal disimpan.'); }
            }
            setMessage(isDemoAuth ? 'Rekod demo disimpan pada pelayar ini sahaja.' : `Rekod disimpan oleh ${user?.name ?? 'pegawai'}.`);
            onSaved(body.report_date as string);
        } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Rekod gagal disimpan.'); }
        finally { setBusy(false); }
    }
    return <Panel hardcoded={isDemoAuth} title="Kemasukan Data Hasil & Belanja (Key-in)" eyebrow="Laporan rasmi berkala">
        <div className="space-y-4 p-4">
            <p className="text-sm">Masukkan anggaran tahunan dan nilai sebenar terkumpul dari 1 Januari sehingga tarikh laporan. Untuk pembetulan, simpan rekod baharu; sejarah terdahulu dikekalkan.</p>
            {isDemoAuth && <p className="text-sm font-semibold">Demo setempat: jangan masukkan data rasmi atau sulit.</p>}
            <form ref={formRef} onSubmit={(event) => { event.preventDefault(); void save(event.currentTarget); }} onReset={() => setMessage('')}>
                <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
                    <label className="flex flex-col gap-2 text-sm">Tarikh laporan<input className={control} name="report_date" type="date" min="2000-01-01" max={todayInKlang()} defaultValue={date} required /></label>
                    <label className="flex flex-col gap-2 text-sm">Kategori<select className={control} name="category">{Object.entries(financeCategories).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
                    <label className="flex flex-col gap-2 text-sm">Anggaran tahunan (RM)<input className={control} name="estimate" type="number" min="0" max="999999999999.99" step="0.01" required /></label>
                    <label className="flex flex-col gap-2 text-sm">Sebenar terkumpul (RM)<input className={control} name="actual" type="number" min="0" max="999999999999.99" step="0.01" required /></label>
                    <label className="flex flex-col gap-2 text-sm sm:col-span-2">Rujukan laporan rasmi<input className={control} name="source" maxLength={500} required placeholder="Nombor rujukan dan tajuk laporan" /></label>
                    <div className="flex flex-wrap gap-2 sm:col-span-2"><button className={control} type="reset">Set semula</button><button className={control} type="submit">{busy ? 'Menyimpan…' : 'Simpan rekod kewangan'}</button></div>
                </fieldset>
            </form>
            {message && <p role="status">{message}</p>}
            <h3 className="font-semibold">Kemasukan terkini dalam tahun dipilih</h3>
            {recent.length === 0 ? <p className="text-sm">Belum ada rekod.</p> : <ul className="max-h-72 space-y-2 overflow-auto">{recent.map((entry) => <li key={entry.id} className="rounded-md border border-slate-600 p-3 text-sm"><b>{financeCategories[entry.category]} · {entry.report_date}</b><p>{money(Number(entry.actual))} · {entry.source}</p><p>{entry.author} · {new Date(entry.created_at).toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur' })}</p></li>)}</ul>}
        </div>
    </Panel>;
}

export function SkbPanel({ compact = false }: { compact?: boolean }) {
    const { permissions, expireSession } = useAuth();
    const canView = permissions.includes('view-skb');
    const canWrite = permissions.includes('write-finance');
    const [date, setDate] = useState(todayInKlang);
    const [mode, setMode] = useState<'auto' | 'manual'>('auto');
    const [report, setReport] = useState<FinancialReport | null>(null);
    const [recent, setRecent] = useState<FinancialEntry[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [entryOpen, setEntryOpen] = useState(false);
    const [revision, setRevision] = useState(0);
    const expireRef = useRef(expireSession);
    expireRef.current = expireSession;
    const load = useCallback(async (signal: AbortSignal) => {
        if (!canView) { return; }
        setBusy(true); setError('');
        async function request(path: string) {
            const response = await fetch(path, { signal, credentials: 'same-origin', headers: { Accept: 'application/json' } });
            if (response.status === 401) { expireRef.current(); throw new FinanceAccessError('Sesi tamat. Sila log masuk semula.'); }
            if (response.status === 403) { throw new FinanceAccessError('Akses kewangan tidak dibenarkan.'); }
            const body = await response.json();
            if (!response.ok) { throw new Error(body.message ?? 'Sumber kewangan belum tersedia.'); }
            return body;
        }
        try {
            const manual = isDemoAuth ? { data: demoEntries(), recent: demoEntries().sort((a, b) => b.id - a.id).filter((entry) => entry.report_date.slice(0, 4) === date.slice(0, 4) && entry.report_date <= date).slice(0, 20) } : await request(`/api/v1/finance/entries?dateto=${date}`);
            let next = manualReport(manual.data, date, isDemoAuth);
            if (!isDemoAuth && mode === 'auto') {
                const query = new URLSearchParams({ datefiscal: `${date.slice(0, 4)}-12-31`, dateto: date });
                try {
                    const results = await Promise.allSettled(['summary', 'receipts', 'compound'].map((key) => request(`/api/v1/skb/${key}?${query}`)));
                    for (const result of results) { if (result.status === 'rejected' && result.reason instanceof FinanceAccessError) { throw result.reason; } }
                    if (results[0].status === 'rejected') { throw results[0].reason; }
                    let selectedDate = date;
                    let selectedResults = results;
                    if (date === todayInKlang() && isEmptySkbSummary(results[0].value.data)) {
                        for (let days = 1; days <= 7; days++) {
                            const candidate = earlierDate(date, days);
                            if (candidate.slice(0, 4) !== date.slice(0, 4)) { break; }
                            const candidateQuery = new URLSearchParams({ datefiscal: `${candidate.slice(0, 4)}-12-31`, dateto: candidate });
                            const summary = await request(`/api/v1/skb/summary?${candidateQuery}`);
                            if (isEmptySkbSummary(summary.data)) { continue; }
                            selectedDate = candidate;
                            const details = await Promise.allSettled(['receipts', 'compound'].map((key) => request(`/api/v1/skb/${key}?${candidateQuery}`)));
                            selectedResults = [{ status: 'fulfilled', value: summary }, ...details];
                            break;
                        }
                    }
                    for (const result of selectedResults) { if (result.status === 'rejected' && result.reason instanceof FinanceAccessError) { throw result.reason; } }
                    if (selectedResults[0].status === 'rejected') { throw selectedResults[0].reason; }
                    next = skbReport(selectedResults[0].value.data, selectedResults[1].status === 'fulfilled' ? selectedResults[1].value.data : [], selectedResults[2].status === 'fulfilled' ? selectedResults[2].value.data : [], selectedDate);
                    if (selectedDate !== date) { next.notices.unshift(`Ringkasan SKB bagi ${date} belum tersedia. Data dipaparkan berdasarkan permintaan sehingga ${selectedDate}; tarikh kemas kini transaksi perlu disahkan dengan SKB.`); }
                    if (selectedResults[1].status === 'rejected') { next.notices.push('Pecahan hasil tidak tersedia; graf menunjukkan jumlah hasil.'); }
                    if (selectedResults[2].status === 'rejected') { next.notices.push('Kutipan kompaun SKB tidak tersedia.'); }
                } catch (cause) {
                    if (signal.aborted) { return; }
                    if (cause instanceof FinanceAccessError) { throw cause; }
                    next.notices.unshift(`SKB tidak tersedia. Paparan menggunakan rekod manual berasingan: ${cause instanceof Error ? cause.message : 'Sambungan gagal.'}`);
                }
            }
            if (!signal.aborted) { setReport(next); setRecent(manual.recent); }
        } catch (cause) {
            if (cause instanceof FinanceAccessError) { setReport(null); setRecent([]); }
            if (!signal.aborted) { setError(`${cause instanceof Error ? cause.message : 'Data gagal dimuatkan.'} Paparan sedia ada, jika ada, ialah data terakhir yang berjaya.`); }
        } finally { if (!signal.aborted) { setBusy(false); } }
    }, [canView, date, mode]);
    useEffect(() => {
        setReport(null); setRecent([]); setError('');
        const controller = new AbortController();
        void load(controller.signal);
        const timer = setInterval(() => { if (!document.hidden) { void load(controller.signal); } }, 300_000);
        return () => { controller.abort(); clearInterval(timer); };
    }, [load, revision]);
    if (!canView) {
        return compact ? null : <Panel title="Hasil & Belanja" eyebrow="Kawalan akses"><div className="space-y-2 p-4 text-slate-200 light:text-slate-800" role="status"><p className="text-sm font-semibold">Akses kewangan tidak dibenarkan.</p><p className="text-sm leading-6 text-slate-400 light:text-slate-600">Akaun ini tidak mempunyai kebenaran untuk melihat Hasil & Belanja. Hubungi pentadbir yang mengurus kebenaran akses jika anda memerlukan paparan ini.</p></div></Panel>;
    }
    const remaining = report?.expenditureEstimate != null && report.expenditureActual != null ? report.expenditureEstimate - report.expenditureActual : null;
    if (compact) {
        const usesManualFallback = report?.notices.some((notice) => notice.startsWith('SKB tidak tersedia.'));
        const hasNoManualRecords = report?.source !== 'SKB EIS' && recent.length === 0;
        const metrics = report ? [
            ['Anggaran hasil tahunan', report.revenueEstimate],
            ['Hasil sebenar', report.revenueActual],
            ['Belanja sebenar', report.expenditureActual],
            ['Baki peruntukan', remaining],
        ] as const : [];

        return <Panel hardcoded={isDemoAuth} title="Hasil & Belanja" eyebrow="Ringkasan kewangan">
            <div className="space-y-3 p-4 text-slate-200 light:text-slate-800" aria-busy={busy}>
                {error && <p role="alert" className="text-xs leading-5 text-red-300 light:text-red-700">{error}</p>}
                {busy && !report && <p role="status" className="text-sm">Memuatkan laporan kewangan…</p>}
                {report && (hasNoManualRecords ? (
                    <p className="text-xs leading-5 text-amber-300 light:text-amber-800" role="status">
                        {usesManualFallback && 'SKB belum tersedia. '}Tiada rekod kewangan manual setakat {report.cutoff}.
                    </p>
                ) : <>
                    <p className="text-xs leading-5 text-slate-400 light:text-slate-600">{report.source} · Data sehingga {report.cutoff}</p>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                        {metrics.map(([label, value]) => <div className="min-w-0" key={label}>
                            <dt className="text-xs leading-5 text-slate-400 light:text-slate-600">{label}</dt>
                            <dd className="mt-1 break-words text-base font-semibold tabular-nums text-slate-100 light:text-slate-900" title={money(value)}>{cardMoney(value)}</dd>
                        </div>)}
                    </dl>
                    <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-slate-700/50 light:border-slate-300 pt-3 text-xs">
                        <span>Kutipan kompaun</span><strong className="tabular-nums" title={money(report.compound)}>{cardMoney(report.compound)}</strong>
                    </div>
                    {(usesManualFallback || metrics.some(([, value]) => value === null) || report.compound === null) && <p className="text-xs leading-5 text-amber-300 light:text-amber-800" role="status">{usesManualFallback ? 'Data SKB belum tersedia; rekod manual dipaparkan.' : 'Sebahagian data kewangan belum tersedia.'}</p>}
                </>)}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-700/50 light:border-slate-300 pt-3">
                    <Link className="inline-flex min-h-11 items-center rounded-sm text-xs font-semibold text-cyan-400 light:text-cyan-700 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-cyan-400" to="/executive?tab=finance">Buka butiran kewangan</Link>
                    <button type="button" className={`${control} text-xs`} disabled={busy} onClick={() => setRevision((value) => value + 1)}>{busy ? 'Mengemas kini…' : 'Kemas kini'}</button>
                </div>
            </div>
        </Panel>;
    }
    return <Panel hardcoded={isDemoAuth} title="Hasil & Belanja" eyebrow={compact ? 'Ringkasan SKB' : 'Prestasi kewangan MBDK · Sulit'}><div className="space-y-4 p-4 text-slate-200 light:text-slate-800" aria-busy={busy}>
        {isDemoAuth && <p className="text-sm">Demo setempat. Rekod demo disimpan dalam pelayar ini sahaja.</p>}
        <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-2 text-sm">Data sehingga<input className={control} type="date" min="2000-01-01" max={todayInKlang()} value={date} onChange={(event) => { if (event.target.value) { setDate(event.target.value); } }} /></label>
            <label className="flex flex-col gap-2 text-sm">Sumber data<select className={control} value={mode} onChange={(event) => { setMode(event.target.value as 'auto' | 'manual'); setEntryOpen(false); }}><option value="auto">Sistem Kewangan Bersepadu (SKB)</option><option value="manual">Rekod kemasukan manual</option></select></label>
            <button type="button" className={control} disabled={busy} onClick={() => setRevision((value) => value + 1)}>Semak kemas kini</button>
            {!compact && <><button type="button" className={control} disabled={!report || busy} onClick={() => { if (report) { exportFinancialReport(report); } }}>Eksport laporan HTML</button>{canWrite && mode === 'manual' && <button className={control} type="button" aria-expanded={entryOpen} onClick={() => setEntryOpen((value) => !value)}>{entryOpen ? 'Tutup Key-in' : 'Key-in'}</button>}</>}
            {compact && <Link className={`${control} inline-flex items-center`} to="/executive?tab=finance">Buka butiran kewangan</Link>}
        </div>
        {!canWrite && <p className="text-sm" role="status">Akaun ini hanya boleh melihat laporan kewangan. Hubungi pentadbir jika anda memerlukan akses Key-in.</p>}
        {canWrite && mode === 'auto' && <p className="text-sm">Pilih Rekod kemasukan manual untuk memaparkan butang Key-in.</p>}
        {canWrite && mode === 'manual' && entryOpen && <EntryForm date={date} recent={recent} onSaved={(savedDate) => { setDate(savedDate); setMode('manual'); setRevision((value) => value + 1); }} />}
        <p className="text-xs">Auto-refresh setiap 5 minit apabila halaman kelihatan. Penapis tarikh digunakan; API ringkasan tidak menyediakan pecahan zon.</p>
        <section aria-label="Ruang laporan kewangan" className="min-h-[108rem] space-y-4 sm:min-h-[85rem] xl:min-h-[50rem]">
        {error && <p role="alert" className="rounded-md border border-red-400 p-3">{error}</p>}
        {!report && <>
            <p role="status" className="text-sm">{busy ? 'Memuatkan laporan kewangan…' : 'Laporan kewangan belum tersedia.'}</p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{['Anggaran hasil tahunan', 'Hasil sebenar', 'Belanja sebenar', 'Baki peruntukan'].map((name) => <MetricCard key={name} metric={{ label: name, value: '—', detail: busy ? 'Memuatkan data' : 'Tidak tersedia' }} />)}</div>
            <p className="text-sm">Kutipan kompaun: <b>—</b></p>
            <div className="grid min-w-0 gap-4 xl:grid-cols-2">{['Hasil: Anggaran vs Sebenar', 'Belanja: Anggaran vs Sebenar'].map((title) => <Panel key={title} title={title} eyebrow="RM · anggaran tahunan dan sebenar terkumpul"><div className="flex min-h-72 items-center justify-center p-4 text-sm text-slate-400 light:text-slate-600">{busy ? 'Memuatkan data…' : 'Data belum tersedia.'}</div></Panel>)}</div>
        </>}
        {report && <>
            <p className="text-sm">Sumber: <b>{report.source}</b> · Data sehingga {report.cutoff}</p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[['Anggaran hasil tahunan', report.revenueEstimate], ['Hasil sebenar', report.revenueActual], ['Belanja sebenar', report.expenditureActual], ['Baki peruntukan', remaining]].map(([name, value]) => <div className="min-w-0" title={money(value as number | null)} key={String(name)}><MetricCard hardcoded={isDemoAuth} metric={{ label: String(name), value: cardMoney(value as number | null), detail: Math.abs(Number(value)) >= 1_000_000 ? 'Nilai penuh pada tooltip' : 'Tahun laporan dipilih' }} /></div>)}</div>
            <p className="text-sm">Kutipan kompaun ({report.source === 'SKB EIS' ? 'SKB' : 'rekod manual'}, sehingga {report.cutoff}): <b>{money(report.compound)}</b>. Kutipan ini boleh melibatkan kompaun yang dikeluarkan pada tempoh lain.</p>
            {!compact && <div className="grid min-w-0 gap-4 xl:grid-cols-2"><ComparisonPanel title="Hasil: Anggaran vs Sebenar" rows={report.revenue} /><ComparisonPanel title="Belanja: Anggaran vs Sebenar" rows={report.expenditure} /></div>}
            {report.notices.map((notice) => <p className="text-xs leading-5" key={notice}>{notice}</p>)}
        </>}
        </section>
        {!compact && <EisPanel year={Number(date.slice(0, 4))} cutoff={report?.source === 'SKB EIS' ? report.cutoff : date} skbAmount={report?.source === 'SKB EIS' ? report.compound : undefined} />}
    </div><SourceFooter source={report?.source ?? 'Belum tersedia'} updated={report ? `Diterima ${new Date(report.receivedAt).toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur' })}` : 'Tiada laporan dipaparkan'} /></Panel>;
}
