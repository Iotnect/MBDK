import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Clock3, Database, Radio, TriangleAlert } from 'lucide-react';
import type { Severity, StatMetric } from '../types';

const toneClasses: Record<Severity, string> = {
    critical: 'border-red-400/30 bg-red-400/10 text-red-300 light:text-red-700',
    warning: 'border-amber-400/30 bg-amber-400/10 text-amber-300 light:text-amber-700',
    normal: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300 light:text-emerald-700',
    info: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-300 light:text-cyan-700',
    offline: 'border-slate-500/30 bg-slate-500/10 text-slate-400 light:text-slate-600',
};

export function StatusBadge({ tone, children }: { tone: Severity; children: ReactNode }) {
    return <span className={`inline-flex items-center rounded-md border px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${toneClasses[tone]}`}>{children}</span>;
}

export function HardcodedIndicator({ label = 'Data statik atau simulasi', className = '' }: { label?: string; className?: string }) {
    return (
        <span aria-label={label} className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-red-700 text-white light:bg-red-800 ${className}`} role="img" title={label}>
            <TriangleAlert aria-hidden="true" size={13} strokeWidth={2.5} />
        </span>
    );
}

export function DemoDataNotice({ pendingMessage }: { pendingMessage?: string }) {
    return (
        <div className="panel flex flex-col gap-1 px-4 py-3">
            {pendingMessage && <p className="text-sm text-slate-200 light:text-slate-800">{pendingMessage}</p>}
            <div className="flex items-center gap-2">
                <HardcodedIndicator />
                <p className="text-xs font-semibold text-amber-300 light:text-amber-800">Data demonstrasi</p>
            </div>
        </div>
    );
}

export function MetricCard({ metric, wrapText = false, hardcoded = false, compact = false }: { metric: StatMetric; wrapText?: boolean; hardcoded?: boolean; compact?: boolean }) {
    const positive = metric.change?.startsWith('+');
    const textFit = wrapText ? 'break-words' : 'truncate';

    return (
        <article className={`panel min-w-0 ${compact ? 'p-3' : 'p-4'}`}>
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className={`text-xs font-medium text-slate-400 light:text-slate-600 ${textFit}`}>{metric.label}</p>
                    <p className={`${compact ? 'mt-1' : 'mt-2'} text-2xl font-semibold tracking-tight text-white light:text-slate-900 ${textFit}`}>{metric.value}</p>
                </div>
                {(hardcoded || metric.tone) && <div className="flex shrink-0 items-center gap-1">
                    {hardcoded && <HardcodedIndicator />}
                    {metric.tone && <StatusBadge tone={metric.tone}>{metric.tone}</StatusBadge>}
                </div>}
            </div>
            <div className={`${compact ? 'mt-1' : 'mt-3'} flex items-center justify-between gap-2 text-[11px] text-slate-500 light:text-slate-600`}>
                <span className={textFit}>{metric.detail}</span>
                {metric.change && (
                    <span className={positive ? 'flex items-center text-emerald-400 light:text-emerald-700' : 'flex items-center text-red-400 light:text-red-700'}>
                        {positive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                        {metric.change}
                    </span>
                )}
            </div>
        </article>
    );
}

export function Panel({ title, eyebrow, action, children, className = '', hardcoded = false }: { title: string; eyebrow?: string; action?: ReactNode; children: ReactNode; className?: string; hardcoded?: boolean }) {
    return (
        <section className={`panel min-w-0 overflow-hidden ${className}`}>
            <header className="flex items-center justify-between gap-4 border-b border-slate-700/50 light:border-slate-300/50 px-4 py-3">
                <div className="min-w-0">
                    {eyebrow && <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-400 light:text-cyan-700">{eyebrow}</p>}
                    <div className="mt-0.5 flex items-center gap-2">
                        {hardcoded && <HardcodedIndicator />}
                        <h2 className={`text-sm font-semibold text-slate-100 light:text-slate-900 ${hardcoded ? 'line-clamp-2' : 'truncate'}`}>{title}</h2>
                    </div>
                </div>
                {action}
            </header>
            {children}
        </section>
    );
}

export function SourceFooter({ source = 'Data simulasi URS', updated = '1 min lalu' }: { source?: string; updated?: string }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-700/40 light:border-slate-300/40 px-4 py-2 text-[10px] text-slate-500 light:text-slate-600">
            <span className="flex items-center gap-1.5"><Database size={11} />{source}</span>
            <span className="flex items-center gap-1.5"><Clock3 size={11} />{updated}</span>
        </div>
    );
}

export function LiveBadge({ label = 'Simulasi langsung' }: { label?: string }) {
    return <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-red-300 light:text-red-700"><Radio className="animate-pulse" size={12} />{label}</span>;
}

export function EmptyState({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
    return (
        <div className="flex min-h-44 flex-col items-center justify-center gap-2 p-6 text-center">
            <div className="rounded-xl border border-slate-700 light:border-slate-300 bg-slate-900/60 light:bg-slate-100/60 p-3 text-slate-400 light:text-slate-600">{icon}</div>
            <p className="text-sm font-semibold text-slate-200 light:text-slate-800">{title}</p>
            <p className="max-w-sm text-xs leading-5 text-slate-500 light:text-slate-600">{body}</p>
        </div>
    );
}
