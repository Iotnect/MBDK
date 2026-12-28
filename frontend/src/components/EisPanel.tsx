import { useEffect, useRef, useState } from 'react';
import { Panel, SourceFooter, StatusBadge } from './ui';
import { isDemoAuth, useAuth } from '../auth';
import { eisDemo } from '../data/eisDemo';
import { CompoundMonthChart, monthLabels } from './Charts';
import { retryNote, useAutomaticRetry } from '../services/automaticRetry';
import { readStaffSession } from '../services/session';

interface EisRow { type: string; department: string; month: number; year: number; count: number; amount?: string }
interface EisData { hasDetails?: boolean; issuedDetails?: (EisRow & { actDescription: string })[]; paidDetails?: (EisRow & { actDescription: string })[]; year: number; paymentMonthsThrough: number; receivedAt: string; issued: EisRow[]; paid: EisRow[] }

function totalCents(rows: EisRow[]): bigint {
    return rows.reduce((total, row) => total + BigInt((row.amount ?? '0.00').replace('.', '')), 0n);
}
function formatCents(cents: bigint): string {
    const absolute = cents < 0n ? -cents : cents;
    return `RM ${cents < 0n ? '-' : ''}${(absolute / 100n).toLocaleString('ms-MY')}.${(absolute % 100n).toString().padStart(2, '0')}`;
}
const amount = (rows: EisRow[]) => formatCents(totalCents(rows));
const countOf = (rows: EisRow[]) => rows.reduce((total, row) => total + row.count, 0);
const percentage = (paid: number, issued: number) => issued > 0 ? `${(paid / issued * 100).toLocaleString('ms-MY', { maximumFractionDigits: 1 })}%` : '—';

function CompoundSummaryCards({ data, lastIssuedMonth }: { data: EisData; lastIssuedMonth: number }) {
    const through = data.paymentMonthsThrough;
    const period = (month: number) => month < 1 ? `${data.year}` : month === 1 ? `Jan ${data.year}` : `Jan–${monthLabels[month - 1]} ${data.year}`;
    const paidRows = data.paid.filter((row) => row.month <= through);
    const paid = countOf(paidRows);
    // Compare the same months only: compounds can be issued in months whose payments are not in the snapshot yet.
    const comparable = countOf(data.issued.filter((row) => row.month <= through));
    const cards = [
        { label: 'Dikeluarkan', value: countOf(data.issued).toLocaleString('ms-MY'), detail: `Kompaun · ${period(lastIssuedMonth)}`, accent: 'border-t-[#27b8ff]' },
        { label: 'Dibayar', value: through > 0 ? paid.toLocaleString('ms-MY') : '—', detail: through > 0 ? `${amount(paidRows)} diterima · ${period(through)}` : 'Data bayaran belum tersedia', accent: 'border-t-[#28d7a1]' },
        { label: 'Peratus dibayar', value: through > 0 ? percentage(paid, comparable) : '—', detail: through > 0 ? `Dibayar ÷ dikeluarkan · ${period(through)}` : 'Data bayaran belum tersedia', accent: 'border-t-amber-400' },
    ];

    return <dl aria-label="Ringkasan kompaun" className="grid gap-3 sm:grid-cols-3">
        {cards.map(({ label, value, detail, accent }) => <div className={`min-w-0 rounded-lg border border-t-4 border-slate-700 bg-slate-900/40 p-4 light:border-slate-300 light:bg-slate-50 ${accent}`} key={label}>
            <dt className="text-sm font-medium text-slate-300 light:text-slate-700">{label}</dt>
            <dd className="mt-1 break-words text-3xl font-semibold tabular-nums tracking-tight text-white light:text-slate-900">{value}</dd>
            <dd className="mt-1 text-xs leading-5 text-slate-400 light:text-slate-600">{detail}</dd>
        </div>)}
    </dl>;
}

const buttonClass = 'min-h-11 cursor-pointer rounded-md border border-slate-500 px-3 py-2 text-xs text-slate-100 hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:cursor-wait disabled:opacity-50 light:text-slate-900 light:hover:bg-slate-200';

export function EisPanel({ year, cutoff, skbAmount, parking = false, chartOnly = false, cardsOnly = false }: { parking?: boolean; chartOnly?: boolean; cardsOnly?: boolean; year?: number; cutoff?: string; skbAmount?: number | null } = {}) {
    const demo = isDemoAuth && import.meta.env.VITE_EIS_DEMO === 'true';
    const enabled = demo || (!isDemoAuth && import.meta.env.VITE_EIS_ENABLED === 'true');
    const { signedIn, permissions, expireSession } = useAuth();
    const canView = signedIn && permissions.includes('view-eis');
    const [snapshot, setSnapshot] = useState<EisData | null>(null);
    const [stale, setStale] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [loadFailed, setLoadFailed] = useState(false);
    const requestRef = useRef<AbortController | null>(null);
    const loadingRef = useRef(false);
    const candidate = canView ? demo ? eisDemo : snapshot : null;
    const selected: EisData | null = candidate && (year === undefined || candidate.year === year) ? candidate : null;

    const hasParkingBreakdown = selected?.hasDetails && Array.isArray(selected.issuedDetails) && Array.isArray(selected.paidDetails);
    const parkingLaw = (row: { actDescription: string }) => row.actDescription.trim().toUpperCase() === 'PPJ TLK 2007';
    const data = parking ? hasParkingBreakdown && selected ? { ...selected, issued: selected.issuedDetails!.filter(parkingLaw), paid: selected.paidDetails!.filter(parkingLaw) } : null : selected;

    async function load(refresh = false) {
        requestRef.current?.abort();
        const controller = new AbortController();
        requestRef.current = controller;
        const signal = controller.signal;
        setBusy(true);
        loadingRef.current = true;
        setError('');
        setLoadFailed(false);
        setMessage('');
        let retryable = !refresh;
        try {
            const session = refresh ? await readStaffSession(signal) : null;
            if (signal.aborted) { return; }
            const response = await fetch(refresh ? '/api/v1/eis/refresh' : `/api/v1/eis/dashboard${year === undefined ? '' : `?year=${year}`}`, {
                method: refresh ? 'POST' : 'GET',
                credentials: 'same-origin', headers: { Accept: 'application/json', ...(session ? { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': session.csrfToken } : {}) }, signal,
                body: refresh ? JSON.stringify(year === undefined ? {} : { year }) : undefined,
            });
            if (response.status === 401) { expireSession(); return; }
            if (!response.ok) {
                if (response.status === 403) { setSnapshot(null); retryable = false; }
                throw new Error(response.status === 403 ? 'Akses eKompaun tidak dibenarkan.' : response.status === 429 ? refresh ? 'Penyegerakan terlalu kerap. Cuba semula selepas satu minit.' : 'Had permintaan dicapai.' : 'Data eKompaun belum tersedia.');
            }
            const result = await response.json() as { data: EisData; meta: { degraded: boolean; freshness?: string; syncFailed?: boolean; syncPerformed?: boolean } };
            if (!signal.aborted) {
                setSnapshot(result.data); setStale(result.meta.freshness ? result.meta.freshness === 'stale' : result.meta.degraded);
                if (result.meta.syncFailed) { setError('Penyegerakan sumber eKompaun gagal atau sedang berjalan. Snapshot terakhir dikekalkan.'); }
                else if (refresh) { setMessage(result.meta.syncPerformed ? 'Data baharu berjaya ditarik daripada sumber eKompaun.' : 'Sumber telah disegerakkan dalam seminit terakhir. Snapshot terkini digunakan.'); }
            }
        } catch (cause) {
            if (!signal?.aborted) { setError(cause instanceof Error ? cause.message : 'Sambungan eKompaun gagal.'); setLoadFailed(retryable); }
        } finally {
            if (!signal.aborted) { setBusy(false); loadingRef.current = false; }
        }
    }

    useEffect(() => {
        setSnapshot(null);
        if (!canView || !enabled || demo) { return; }
        void load();
        const timer = setInterval(() => { if (!document.hidden && !loadingRef.current) { void load(); } }, 300_000);
        return () => { requestRef.current?.abort(); clearInterval(timer); };
    }, [canView, enabled, demo, year]);

    useAutomaticRetry({ failed: loadFailed, loaded: !!snapshot && !loadFailed && !busy, retry: () => void load() });

    if (!canView) { return parking ? <Panel title="Kompaun parkir"><p className="p-4 text-sm">Akaun ini tiada akses eKompaun.</p></Panel> : null; }
    const months = data ? Array.from({ length: Math.max(data.paymentMonthsThrough, ...data.issued.map((row) => row.month)) }, (_, index) => index + 1) : [];
    const chartData = data ? months.map((month) => ({ month, issued: data.issued.filter((row) => row.month === month).reduce((total, row) => total + row.count, 0), paid: month <= data.paymentMonthsThrough ? data.paid.filter((row) => row.month === month).reduce((total, row) => total + row.count, 0) : null })) : [];
    const status = <StatusBadge tone={!enabled ? 'offline' : error || stale ? 'warning' : data && !demo ? 'normal' : 'info'}>{!enabled ? 'Belum disambung' : demo ? 'Demo' : data ? error ? 'Kemas kini gagal' : stale ? 'Data lama' : 'Snapshot terkini' : busy ? 'Memuatkan' : 'Data belum tersedia'}</StatusBadge>;

    const summary = data && <CompoundSummaryCards data={data} lastIssuedMonth={Math.max(0, ...data.issued.map((row) => row.month))} />;

    if (cardsOnly) {
        return <Panel action={status} eyebrow="eKompaun EIS" hardcoded={demo} title="Kompaun dan bayaran">
            <div aria-busy={busy} className="p-4">
                {summary ?? <p className="text-sm text-slate-400 light:text-slate-600" role="status">{busy ? 'Memuatkan ringkasan eKompaun…' : 'Ringkasan eKompaun belum tersedia.'}</p>}
            </div>
        </Panel>;
    }

    if (chartOnly) {
        return <Panel action={status} eyebrow="eKompaun EIS" hardcoded={demo} title="Kompaun dan bayaran">
            <div aria-busy={busy} className="p-4">
                {data && chartData.length > 0 ? <CompoundMonthChart data={chartData} /> : <p className="text-sm text-slate-400 light:text-slate-600" role="status">Carta eKompaun belum tersedia.</p>}
            </div>
        </Panel>;
    }

    return <Panel eyebrow="eKompaun EIS" hardcoded={demo} title={parking ? 'Kompaun parkir · PPJ TLK 2007' : data ? `Kompaun ${data.year}` : 'Kompaun dan bayaran'} action={status}>
        <div className="flex flex-col gap-3 p-4 text-sm text-slate-300 light:text-slate-700" aria-busy={busy}>
            {parking && selected && !hasParkingBreakdown && <p>Pecahan mengikut akta belum tersedia.</p>}
            {demo && <p className="text-xs font-semibold">Demo · data contoh sahaja · tiada e-mel dihantar</p>}
            {demo && !data && <p>Tiada rekod demo eKompaun untuk tahun {year}. Rekod tahun lain tidak dipaparkan.</p>}
            {year !== undefined && <p className="text-xs">eKompaun menggunakan agregat tahun {year}; tarikh liputan mengikut snapshot sumber.</p>}
            {!enabled && <p>Integrasi eKompaun belum diaktifkan untuk paparan ini.</p>}
            {error && <p role="alert">{error} {loadFailed && retryNote}</p>}
            {message && <p role="status">{message}</p>}
            {busy && <p role="status">Mendapatkan data eKompaun…</p>}
            {data && <>
                {summary}
                <CompoundMonthChart data={chartData} />
                {stale && <p role="status">Kemas kini melebihi 2 jam. Paparan menggunakan snapshot terakhir yang berjaya.</p>}
                <div className="max-h-72 overflow-auto"><table className="w-full text-left text-xs">
                    <caption className="sr-only">Kompaun dikeluarkan dan bayaran diterima mengikut bulan {data.year}</caption>
                    <thead><tr>{['Bulan', 'Dikeluarkan', 'Dibayar', 'Peratus dibayar', 'Bayaran'].map((label) => <th className="px-2 py-2" key={label} scope="col">{label}</th>)}</tr></thead>
                    <tbody>{months.map((month) => {
                        const issued = data.issued.filter((row) => row.month === month);
                        const paid = data.paid.filter((row) => row.month === month);
                        const covered = month <= data.paymentMonthsThrough;
                        return <tr className="border-t border-slate-700 light:border-slate-300" key={month}><th className="px-2 py-2 font-normal" scope="row">{monthLabels[month - 1]}</th><td className="px-2 py-2">{issued.reduce((total, row) => total + row.count, 0).toLocaleString('ms-MY')}</td><td className="px-2 py-2">{covered ? paid.reduce((total, row) => total + row.count, 0).toLocaleString('ms-MY') : '—'}</td><td className="px-2 py-2">{covered ? percentage(countOf(paid), countOf(issued)) : '—'}</td><td className="whitespace-nowrap px-2 py-2">{covered ? amount(paid) : '—'}</td></tr>;
                    })}</tbody>
                </table></div>
                <p className="text-xs">Bayaran ialah kutipan dalam bulan tersebut, termasuk kompaun yang dikeluarkan pada tempoh lain. Oleh itu, peratus dibayar ialah nisbah bayaran kepada kompaun baharu dan boleh melebihi 100%.</p>
                {skbAmount != null && <div className="rounded-md border border-amber-500/50 p-3 text-xs leading-5" role="note">
                    <p className="font-semibold">Perbandingan sumber belum direkonsiliasi</p>
                    <p>SKB sehingga {cutoff}: {formatCents(BigInt(Math.round(skbAmount * 100)))}. eKompaun agregat tahun {data.year}: {amount(data.paid)}.</p>
                    <p>Perbezaan jumlah: {formatCents(totalCents(data.paid) - BigInt(Math.round(skbAmount * 100)))}. Liputan tarikh harian SKB tidak boleh disamakan dengan agregat bulanan eKompaun. Perbezaan ini bukan nilai tunggakan atau bukti ralat kutipan.</p>
                </div>}
            </>}
            {enabled && !demo && <><button className={buttonClass} disabled={busy} onClick={() => void load(true)} type="button">{busy ? 'Menyegerakkan…' : 'Segerakkan sumber eKompaun'}</button><p className="text-xs">Semakan snapshot setiap 5 minit. Penyegerakan berjadual setiap 5 minit; butang ini menarik data terus daripada sumber. Snapshot yang berusia kurang seminit digunakan semula.</p></>}
        </div>
        <SourceFooter source={demo ? 'eKompaun · data sintetik demo' : 'eKompaun · agregat bulanan'} updated={data ? new Date(data.receivedAt).toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur' }) : 'Tiada snapshot dipaparkan'} />
    </Panel>;
}
