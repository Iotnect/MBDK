import { useEffect, useState, type ReactNode } from 'react';
import { Lightbulb, Plug, Wifi, WifiOff, type LucideIcon } from 'lucide-react';
import { isDemoAuth } from '../auth';
import type { StreetLightOverview } from '../data/streetLights';
import type { ApiEnvelope } from '../services/api';
import { retryDelay, retryNote } from '../services/automaticRetry';
import { Panel, SourceFooter } from './ui';

const REFRESH_MS = 300_000;

const numberLabel = new Intl.NumberFormat('ms-MY', { maximumFractionDigits: 1 });
const timestampLabel = new Intl.DateTimeFormat('ms-MY', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Kuala_Lumpur' });
const strongText = 'text-slate-100 light:text-slate-900';
const bodyText = 'text-slate-300 light:text-slate-700';
const mutedText = 'text-slate-400 light:text-slate-600';
const border = 'border-slate-700/50 light:border-slate-300';

const errorMessages: Record<number, string> = {
    401: 'Sesi telah tamat. Sila log masuk semula.',
    403: 'Akaun ini tiada akses kepada sumber ini.',
    429: 'Had permintaan dicapai.',
    502: 'Pelayan gagal mendapatkan data daripada SB Lighting.',
    503: 'Data SB Lighting belum tersedia.',
};

function isOverview(data: unknown): data is StreetLightOverview {
    return typeof data === 'object' && data !== null && !Array.isArray(data)
        && ['enabled', 'online', 'offline', 'lighting', 'offlineControllers'].every((key) => key in data);
}

function useStreetLights() {
    const [result, setResult] = useState<ApiEnvelope<StreetLightOverview> | null>(null);
    const [waiting, setWaiting] = useState(false);
    const [error, setError] = useState('');
    const [retrying, setRetrying] = useState(false);

    useEffect(() => {
        if (isDemoAuth) { return; }
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout>;
        let failures = 0;
        async function load() {
            let retryable = true;
            try {
                const response = await fetch('/api/v1/dashboard/street-lights', { headers: { Accept: 'application/json' }, signal: controller.signal, cache: 'no-store' });
                const body = await response.json().catch(() => null) as (ApiEnvelope<unknown> & { code?: string }) | null;
                if (controller.signal.aborted) { return; }
                if (response.status === 503 && body?.code === 'not_configured') {
                    setResult(null);
                    setError('');
                    setWaiting(true);
                    failures = 0;
                    return;
                }
                setWaiting(false);
                if (!response.ok) {
                    if (response.status === 401 || response.status === 403) { setResult(null); retryable = false; }
                    throw new Error(errorMessages[response.status] ?? 'Ralat pelayan HTTP ' + response.status + '.');
                }
                if (!isOverview(body?.data)) { throw new Error('Format data tidak dikenali.'); }
                setResult({ data: body.data, meta: body.meta });
                setError('');
                failures = 0;
            } catch (cause) {
                if (controller.signal.aborted) { return; }
                failures = retryable ? failures + 1 : 0;
                setRetrying(retryable);
                setError(cause instanceof TypeError ? 'Sambungan rangkaian ke dashboard gagal.' : cause instanceof Error ? cause.message : 'Permintaan data gagal.');
            } finally {
                if (!controller.signal.aborted) { timer = setTimeout(load, failures ? retryDelay(failures) : REFRESH_MS); }
            }
        }
        void load();
        return () => { controller.abort(); clearTimeout(timer); };
    }, []);

    return { result, waiting, error, retrying };
}

interface Detail { name: string; value: number; share: number | null; dot: string }

const lampOn = 'bg-yellow-400';
const lampOff = 'bg-slate-400';
const lampUnclear = 'border-2 border-slate-400 light:border-slate-500';

function percentLabel(rate: number | null): string {
    return rate === null ? '—' : numberLabel.format(rate) + '%';
}

function share(part: number, whole: number): number | null {
    return whole > 0 ? part / whole * 100 : null;
}

function StatusCard({ title, value, enabled, icon: Icon, tone, bar, children }: { title: string; value: number; enabled: number; icon: LucideIcon; tone: string; bar: string; children: ReactNode }) {
    const rate = share(value, enabled);
    return <section aria-label={title} className={`flex min-w-0 flex-col gap-4 rounded-xl border p-4 ${border}`}>
        <div className="flex items-center gap-3">
            <span className={`rounded-xl p-3 ${tone}`}><Icon aria-hidden="true" size={22} /></span>
            <h3 className={`text-sm font-semibold ${strongText}`}>{title}</h3>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className={`text-4xl font-semibold tabular-nums ${strongText}`}>{numberLabel.format(value)}</p>
            <p className={`text-sm tabular-nums ${bodyText}`}>{percentLabel(rate)} pengawal aktif</p>
        </div>
        <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-slate-700/60 light:bg-slate-200">
            <div className={`h-full rounded-full ${bar}`} style={{ width: `${rate ?? 0}%` }} />
        </div>
        {children}
    </section>;
}

function Details({ items }: { items: Detail[] }) {
    return <ul className={`flex flex-col gap-2 border-t pt-3 text-sm ${border} ${bodyText}`}>
        {items.map((item) => <li className="flex items-center gap-2" key={item.name}>
            <span aria-hidden="true" className={`size-3 shrink-0 rounded-full ${item.dot}`} />
            <span className="min-w-0 flex-1">{item.name}</span>
            <strong className={`tabular-nums ${strongText}`}>{numberLabel.format(item.value)}</strong>
            <span className={`w-14 text-right text-xs tabular-nums ${mutedText}`}>{percentLabel(item.share)}</span>
        </li>)}
    </ul>;
}

function Overview({ data }: { data: StreetLightOverview }) {
    const { lighting, offlineControllers } = data;
    const dark = lighting.total - lighting.lit;
    const offline = offlineControllers && [
        { name: 'Lampu padam', value: offlineControllers.off, dot: lampOff },
        { name: 'Tidak diketahui', value: offlineControllers.unknown, dot: lampUnclear },
        ...(offlineControllers.other > 0 ? [{ name: 'Status lain', value: offlineControllers.other, dot: lampUnclear }] : []),
    ].map((item) => ({ ...item, share: share(item.value, data.offline) }));
    return <div className="grid gap-4 p-4 md:grid-cols-2">
        <StatusCard bar="bg-emerald-500" enabled={data.enabled} icon={Wifi} title="Dalam talian" tone="bg-emerald-500/10 text-emerald-300 light:text-emerald-700" value={data.online}>
            <Details items={[
                { name: 'Lampu menyala', value: lighting.lit, share: lighting.rate, dot: lampOn },
                { name: 'Lampu tidak menyala', value: dark, share: share(dark, lighting.total), dot: lampOff },
            ]} />
        </StatusCard>
        <StatusCard bar="bg-red-500" enabled={data.enabled} icon={WifiOff} title="Luar talian" tone="bg-red-500/10 text-red-300 light:text-red-700" value={data.offline}>
            {offline ? <Details items={offline} /> : <p className={`border-t pt-3 text-sm ${border} ${mutedText}`}>Pecahan status tidak tersedia buat masa ini.</p>}
        </StatusCard>
    </div>;
}

export function StreetLightPanel() {
    const { result, waiting, error, retrying } = useStreetLights();
    const data = result?.data;
    const receivedAt = result?.meta?.receivedAt;

    return <Panel action={<Lightbulb aria-hidden="true" className="shrink-0 text-amber-400 light:text-amber-700" size={20} />} hardcoded={isDemoAuth} title="Lampu Jalan">
        {isDemoAuth && <p className={`px-4 py-3 text-sm ${bodyText}`}>Data sumber tersedia dalam sesi kakitangan.</p>}
        {waiting && <div className="flex items-start gap-3 p-4">
            <Plug aria-hidden="true" className={`mt-0.5 shrink-0 ${mutedText}`} size={20} />
            <div>
                <p className={`text-sm font-medium ${strongText}`}>Menunggu sambungan SB Lighting</p>
                <p className={`mt-1 text-sm ${bodyText}`}>Status sambungan dan kadar lampu menyala akan dipaparkan selepas akaun API pembekal dikonfigurasi.</p>
            </div>
        </div>}
        {!isDemoAuth && !data && !waiting && !error && <p className={`px-4 py-3 text-sm ${bodyText}`} role="status">Memuatkan data lampu jalan…</p>}
        {error && <p className={`border-b px-4 py-3 text-sm ${border} ${bodyText}`} role="status">{error}{data && receivedAt && ` Data terakhir diterima ${timestampLabel.format(new Date(receivedAt))}.`} {retrying && retryNote}</p>}
        {data && <>
            <Overview data={data} />
            {receivedAt && <SourceFooter source="SB Lighting" updated={'Data diterima ' + timestampLabel.format(new Date(receivedAt))} />}
        </>}
    </Panel>;
}
