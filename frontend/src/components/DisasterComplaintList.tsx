import { useEffect, useState } from 'react';
import { disasterCategories, disasterSeverities, readDisasterComplaints, type DisasterComplaint, type DisasterComplaintPage } from '../services/disasterComplaints';
import type { Severity } from '../types';
import { Panel, StatusBadge } from './ui';

const severityTones: Record<string, Severity> = { low: 'normal', medium: 'info', high: 'warning', critical: 'critical' };
const dateTimeFormat = new Intl.DateTimeFormat('ms-MY', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Kuala_Lumpur' });
const buttonClass = 'rounded-lg border border-slate-700 px-3 py-2 text-sm font-semibold text-cyan-300 disabled:cursor-not-allowed disabled:opacity-50 light:border-slate-300 light:text-cyan-800';

function ComplaintRow({ complaint }: { complaint: DisasterComplaint }) {
    const details: [string, string | number | null | undefined][] = [
        ['Keterangan kejadian', complaint.description],
        ['Anggaran mangsa terjejas', complaint.victims],
        ['Bantuan diperlukan', complaint.assistance],
        ['Nama pengadu', complaint.complainant_name],
        ['Nombor telefon', complaint.complainant_phone],
        ['Maklumat tambahan', complaint.notes],
        ['Direkod oleh', `${complaint.author} · ${dateTimeFormat.format(new Date(complaint.created_at))}`],
    ];

    return <li>
        <details>
            <summary className="cursor-pointer p-4 hover:bg-slate-800/30 light:hover:bg-slate-100">
                <span className="inline-flex w-[calc(100%-1.5rem)] flex-wrap items-center justify-between gap-2 pl-2 align-middle">
                    <span className="min-w-0">
                        <span className="block text-sm font-semibold break-words text-slate-200 light:text-slate-800">{disasterCategories[complaint.category] ?? complaint.category} · {complaint.location}</span>
                        <span className="mt-1 block text-xs text-slate-400 light:text-slate-600">{complaint.reference} · {dateTimeFormat.format(new Date(complaint.occurred_at))}</span>
                    </span>
                    {complaint.severity && <StatusBadge tone={severityTones[complaint.severity] ?? 'info'}>{disasterSeverities[complaint.severity] ?? complaint.severity}</StatusBadge>}
                </span>
            </summary>
            <dl className="grid gap-3 px-4 pb-4 text-sm sm:grid-cols-2">
                {details.filter(([, value]) => value !== null && value !== undefined && value !== '').map(([label, value]) => <div className="min-w-0" key={label}>
                    <dt className="text-xs text-slate-400 light:text-slate-600">{label}</dt>
                    <dd className="mt-0.5 break-words whitespace-pre-wrap text-slate-200 light:text-slate-800">{value}</dd>
                </div>)}
            </dl>
        </details>
    </li>;
}

export function DisasterComplaintList() {
    const [page, setPage] = useState(1);
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<DisasterComplaintPage | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError('');
        void readDisasterComplaints(page, controller.signal).then(setResult).catch((cause: unknown) => {
            if (!controller.signal.aborted) {
                setResult(null);
                setError(cause instanceof Error ? cause.message : 'Senarai aduan gagal dimuatkan.');
            }
        }).finally(() => { if (!controller.signal.aborted) { setLoading(false); } });
        return () => controller.abort();
    }, [page, attempt]);

    return <Panel title="Senarai aduan bencana">
        <div aria-busy={loading}>
            {loading && !result && <p className="p-4 text-sm" role="status">Memuatkan senarai aduan…</p>}
            {error && <div className="flex flex-wrap items-center gap-3 p-4">
                <p className="text-sm text-red-300 light:text-red-700" role="alert">{error}</p>
                <button className={buttonClass} onClick={() => setAttempt((value) => value + 1)} type="button">Cuba semula</button>
            </div>}
            {result?.data.length === 0 && <p className="p-4 text-sm text-slate-400 light:text-slate-600">Belum ada aduan direkodkan.</p>}
            {result && result.data.length > 0 && <ul className="divide-y divide-slate-700/50 light:divide-slate-300/50">
                {result.data.map((complaint) => <ComplaintRow complaint={complaint} key={complaint.id} />)}
            </ul>}
            {result && (page > 1 || result.meta.hasMore) && <div className="flex items-center justify-end gap-3 border-t border-slate-700/50 p-3 light:border-slate-300/50">
                <button className={buttonClass} disabled={loading || page === 1} onClick={() => setPage(page - 1)} type="button">Sebelumnya</button>
                <span className="text-sm">Halaman {result.meta.page}</span>
                <button className={buttonClass} disabled={loading || !result.meta.hasMore} onClick={() => setPage(page + 1)} type="button">Seterusnya</button>
            </div>}
        </div>
    </Panel>;
}
