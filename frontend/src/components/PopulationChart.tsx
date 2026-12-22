import { Bar, BarChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Panel } from './ui';

export interface PopulationChartData {
    year: number;
    scope: string;
    sourceUrl: string;
    values: { name: string; value: number; fill: string }[];
}

const format = new Intl.NumberFormat('ms-MY', { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('ms-MY', { notation: 'compact', maximumFractionDigits: 1 });
const tooltipStyle = { background: 'var(--color-ink-900)', border: '1px solid var(--panel-border)', borderRadius: 8, fontSize: 12 };
const tooltipText = { color: 'var(--panel-foreground, currentColor)' };
const axisStyle = { axisLine: false, tickLine: false, tick: { fill: 'currentColor', fontSize: 11 } };

export function PopulationChart({ title, data, donut = false, currency = false, summary }: {
    title: string; data?: PopulationChartData; donut?: boolean; currency?: boolean; summary?: string;
}) {
    const total = data?.values.reduce((sum, item) => sum + item.value, 0) ?? 0;
    const valueLabel = (value: number) => `${currency ? 'RM ' : ''}${format.format(value)}`;

    return <section aria-label={title} className="min-w-0">
        <Panel title={title} eyebrow={data ? `${data.scope} · ${data.year}` : 'Data belum lengkap'} className="h-full">
            {data ? <div className="flex flex-col gap-3 p-4">
                {summary && <p className="text-sm leading-6 text-slate-300 light:text-slate-700">{summary}</p>}
                {donut ? <>
                    <p className="text-xs leading-5 text-slate-400 light:text-slate-600">Pecahan lengkap terkini daripada tahun dan skop yang sama.</p>
                    <div className="relative mx-auto h-44 w-44">
                        {total > 0 ? <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 176, height: 176 }}>
                            <PieChart>
                                <Pie data={data.values} dataKey="value" nameKey="name" innerRadius={60} outerRadius={82}
                                    startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false} />
                                <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipText} labelStyle={tooltipText}
                                    formatter={(value) => typeof value === 'number' ? `${format.format(value)} orang` : value} />
                            </PieChart>
                        </ResponsiveContainer> : <div aria-hidden="true" className="absolute inset-2 rounded-full border-[24px] border-slate-700 light:border-slate-200" />}
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1">
                            <span className="text-xl font-semibold tabular-nums">{format.format(total)}</span>
                            <span className="text-[11px] text-slate-400 light:text-slate-600">Jumlah rekod jantina</span>
                        </div>
                    </div>
                </> : <div className="h-40 min-w-0 text-slate-400 light:text-slate-600">
                    <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 360, height: 160 }}>
                        <BarChart data={data.values} margin={{ top: 12, right: 4, bottom: 4, left: 0 }}>
                            <CartesianGrid vertical={false} stroke="var(--panel-border)" strokeDasharray="3 3" />
                            <XAxis {...axisStyle} dataKey="name" interval={0} />
                            <YAxis {...axisStyle} width={46} domain={[0, total > 0 ? 'auto' : 1]} allowDecimals={false} tickFormatter={(value: number) => compact.format(value)} />
                            <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipText} labelStyle={tooltipText}
                                cursor={{ fill: 'var(--panel-border)', opacity: 0.25 }} formatter={(value) => typeof value === 'number' ? `${valueLabel(value)}${currency ? '' : ' orang'}` : value} />
                            <Bar dataKey="value" name={currency ? 'Pendapatan (RM)' : 'Penduduk'} maxBarSize={64} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>}
                <ul className="flex flex-col gap-2 text-sm">
                    {data.values.map(({ name, value, fill }) => <li className="flex items-center gap-2 border-t border-slate-700/50 pt-2 light:border-slate-200" key={name}>
                        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: fill }} />
                        <span className="min-w-0 flex-1 text-slate-300 light:text-slate-700">{name} · {data.year}</span>
                        <span className="flex shrink-0 flex-col items-end"><strong className="tabular-nums">{valueLabel(value)}</strong>
                            {donut && <span className="text-xs text-slate-400 light:text-slate-600">{total > 0 ? format.format(value / total * 100) : '0'}%</span>}
                        </span>
                    </li>)}
                </ul>
                <a className="self-start text-xs text-cyan-300 underline light:text-cyan-700" href={data.sourceUrl} target="_blank" rel="noopener noreferrer">Sumber data · {data.year}</a>
            </div> : <p className="p-4 text-sm leading-6 text-slate-400 light:text-slate-600">Pecahan lengkap bagi satu tahun belum tersedia. Lengkapkan rekod melalui key-in untuk memaparkan carta ini.</p>}
        </Panel>
    </section>;
}
