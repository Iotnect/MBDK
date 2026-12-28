import { useEffect, useState, type ReactNode } from 'react';
import { CircuitBoard, Lightbulb, Plug, ToggleLeft, ToggleRight, type LucideIcon } from 'lucide-react';
import { Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { isDemoAuth } from '../auth';
import type { StreetLightOverview } from '../data/streetLights';
import type { ApiEnvelope } from '../services/api';
import { retryDelay, retryNote } from '../services/automaticRetry';
import { Panel, SourceFooter } from './ui';

const REFRESH_MS = 300_000;
const REST_COLOR = '#94a3b8';

const numberLabel = new Intl.NumberFormat('ms-MY', { maximumFractionDigits: 1 });
const timestampLabel = new Intl.DateTimeFormat('ms-MY', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Kuala_Lumpur' });
const strongText = 'text-slate-100 light:text-slate-900';
const bodyText = 'text-slate-300 light:text-slate-700';
const mutedText = 'text-slate-400 light:text-slate-600';
const border = 'border-slate-700/50 light:border-slate-300';
const divide = 'divide-slate-700/50 light:divide-slate-300';

const errorMessages: Record<number, string> = {
    401: 'Sesi telah tamat. Sila log masuk semula.',
    403: 'Akaun ini tiada akses kepada sumber ini.',
    429: 'Had permintaan dicapai.',
    502: 'Pelayan gagal mendapatkan data daripada SB Lighting.',
    503: 'Data SB Lighting belum tersedia.',
};

function isOverview(data: unknown): data is StreetLightOverview {
    return typeof data === 'object' && data !== null && !Array.isArray(data)
        && ['total', 'enabled', 'online', 'lighting', 'onlineControllers', 'offlineControllers'].every((key) => key in data);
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

function Count({ label, value, icon: Icon, tone }: { label: string; value: number; icon: LucideIcon; tone: string }) {
    return <div className="flex items-center justify-between gap-3 p-4">
        <div>
            <dt className={`text-xs font-medium ${mutedText}`}>{label}</dt>
            <dd className={`mt-1 text-3xl font-semibold tabular-nums ${strongText}`}>{numberLabel.format(value)}</dd>
        </div>
        <span className={`rounded-xl p-3 ${tone}`}><Icon aria-hidden="true" size={22} /></span>
    </div>;
}

interface Slice { name: string; value: number; color: string }

function Donut({ title, headline, caption, slices, children }: { title: string; headline: string; caption: string; slices: Slice[]; children?: ReactNode }) {
    const shown = slices.filter((slice) => slice.value > 0);
    return <section aria-label={title} className="flex min-w-0 flex-col gap-4 p-4">
        <h3 className={`text-sm font-semibold ${strongText}`}>{title}</h3>
        <div className="relative mx-auto size-44">
            {shown.length > 0
                ? <div aria-hidden="true" className="size-full"><ResponsiveContainer height="100%" initialDimension={{ width: 176, height: 176 }} width="100%">
                    <PieChart accessibilityLayer={false}>
                        <Pie data={shown.map(({ color, ...slice }) => ({ ...slice, fill: color }))} dataKey="value" endAngle={-270} innerRadius={62} isAnimationActive={false} nameKey="name" outerRadius={86} paddingAngle={shown.length > 1 ? 1.5 : 0} startAngle={90} stroke="none" />
                        <Tooltip contentStyle={{ background: 'var(--color-ink-900)', border: '1px solid var(--panel-border, #2a3b55)', borderRadius: '8px', fontSize: '12px' }} formatter={(value) => typeof value === 'number' ? numberLabel.format(value) : value} itemStyle={{ color: 'var(--panel-foreground, currentColor)' }} wrapperStyle={{ zIndex: 1 }} />
                    </PieChart>
                </ResponsiveContainer></div>
                : <div aria-hidden="true" className="absolute inset-0.5 rounded-full border-[24px] border-slate-700/70 light:border-slate-200" />}
            <p className="pointer-events-none absolute inset-0 grid content-center text-center">
                <span className={`text-2xl font-semibold tabular-nums ${strongText}`}>{headline}</span>
                <span className={`text-xs ${mutedText}`}>{caption}</span>
            </p>
        </div>
        {children}
    </section>;
}

function Legend({ slices, total }: { slices: Slice[]; total: number }) {
    return <ul className={`flex flex-col gap-2 text-sm ${bodyText}`}>
        {slices.map((slice) => <li className="flex items-center gap-2" key={slice.name}>
            <span aria-hidden="true" className="size-3 shrink-0 rounded" style={{ backgroundColor: slice.color }} />
            <span className="min-w-0 flex-1">{slice.name}</span>
            <strong className={`tabular-nums ${strongText}`}>{numberLabel.format(slice.value)}</strong>
            <span className={`w-14 text-right text-xs tabular-nums ${mutedText}`}>{total > 0 ? numberLabel.format(slice.value / total * 100) + '%' : '—'}</span>
        </li>)}
    </ul>;
}

function rateLabel(rate: number | null): string {
    return rate === null ? '—' : numberLabel.format(rate) + '%';
}

function Overview({ data }: { data: StreetLightOverview }) {
    const { lighting, onlineControllers, offlineControllers } = data;
    const connection = [
        { name: 'Dalam talian', value: data.online, color: '#0891b2' },
        { name: 'Luar talian', value: data.offline, color: REST_COLOR },
    ];
    const lamps = [
        { name: 'Menyala', value: lighting.lit, color: '#d97706' },
        { name: 'Tidak menyala', value: lighting.total - lighting.lit, color: REST_COLOR },
    ];
    const offline = offlineControllers && [
        { name: 'Lampu padam', value: offlineControllers.off, color: REST_COLOR },
        { name: 'Tidak diketahui', value: offlineControllers.unknown, color: '#8b5cf6' },
        ...(offlineControllers.other > 0 ? [{ name: 'Status lain', value: offlineControllers.other, color: '#db2777' }] : []),
    ];
    return <>
        <dl className={`grid divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0 ${divide}`}>
            <Count icon={CircuitBoard} label="Jumlah pengawal lampu" tone="bg-cyan-500/10 text-cyan-300 light:text-cyan-700" value={data.total} />
            <Count icon={ToggleRight} label="Diaktifkan" tone="bg-emerald-500/10 text-emerald-300 light:text-emerald-700" value={data.enabled} />
            <Count icon={ToggleLeft} label="Tidak aktif" tone="bg-slate-500/15 text-slate-300 light:text-slate-600" value={data.inactive} />
        </dl>
        <div className={`grid divide-y border-t lg:grid-cols-3 lg:divide-x lg:divide-y-0 ${border} ${divide}`}>
            <Donut caption="dalam talian" headline={rateLabel(data.onlineRate)} slices={connection} title="Sambungan pengawal aktif">
                <Legend slices={connection} total={data.enabled} />
            </Donut>
            <Donut caption="menyala" headline={rateLabel(lighting.rate)} slices={lamps} title="Kadar lampu menyala (dalam talian)">
                <Legend slices={lamps} total={lighting.total} />
                {onlineControllers && <p className={`text-xs ${mutedText}`}>Pengawal satu lampu: {numberLabel.format(onlineControllers.single)} · dua lampu: {numberLabel.format(onlineControllers.dual)}</p>}
            </Donut>
            <Donut caption="luar talian" headline={numberLabel.format(data.offline)} slices={offline ?? [connection[1]]} title="Pengawal luar talian">
                {offline ? <Legend slices={offline} total={data.offline} /> : <p className={`text-sm ${mutedText}`}>Pecahan status tidak tersedia buat masa ini.</p>}
            </Donut>
        </div>
    </>;
}

export function StreetLightPanel() {
    const { result, waiting, error, retrying } = useStreetLights();
    const data = result?.data;
    const receivedAt = result?.meta?.receivedAt;

    return <Panel action={<Lightbulb aria-hidden="true" className="shrink-0 text-amber-400 light:text-amber-700" size={20} />} hardcoded={isDemoAuth} title="Lampu jalan">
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
