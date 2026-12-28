import { Bar, BarChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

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

export function PopulationChart({ title, data, donut = false, currency = false, wide = false, summary }: {
    title: string; data?: PopulationChartData; donut?: boolean; currency?: boolean; wide?: boolean; summary?: string;
}) {
    const total = data?.values.reduce((sum, item) => sum + item.value, 0) ?? 0;
    const valueLabel = (value: number) => `${currency ? 'RM ' : ''}${format.format(value)}`;

    return <section aria-label={title} className={`panel min-w-0 overflow-hidden ${wide ? 'lg:col-span-2' : ''}`}>
        <header className="flex items-center justify-between gap-2 border-b border-slate-700/50 px-3 py-2 light:border-slate-200">
            <div className="min-w-0"><h3 className="text-sm font-semibold">{title}</h3><p className="text-[11px] text-slate-400 light:text-slate-600">{data ? `${data.scope} · ${data.year}` : 'Data belum lengkap'}</p></div>
            {data && <a className="shrink-0 text-xs text-cyan-300 underline light:text-cyan-700" href={data.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`Sumber ${title} · ${data.year}`}>Sumber</a>}
        </header>
            {data ? <div className="flex flex-col gap-3 p-3 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-2 lg:py-2">
                {summary && <p className="text-xs leading-5 text-slate-300 light:text-slate-700 lg:sr-only">{summary}</p>}
                {donut ? <>
                    <p className="sr-only">Pecahan lengkap terkini daripada tahun dan skop yang sama.</p>
                    <div className="relative mx-auto h-36 w-36 lg:h-28 lg:w-28">
                        {total > 0 ? <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 112, height: 112 }}>
                            <PieChart>
                                <Pie data={data.values} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="96%"
                                    startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false} />
                                <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipText} labelStyle={tooltipText}
                                    formatter={(value) => typeof value === 'number' ? `${format.format(value)} orang` : value} />
                            </PieChart>
                        </ResponsiveContainer> : <div aria-hidden="true" className="absolute inset-2 rounded-full border-[16px] border-slate-700 light:border-slate-200" />}
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1">
                            <span className="text-sm font-semibold tabular-nums lg:text-xs">{format.format(total)}</span>
                            <span className="text-[10px] text-slate-400 light:text-slate-600" title="Jumlah rekod jantina">Jumlah rekod</span>
                        </div>
                    </div>
                </> : <div className="h-36 min-w-0 text-slate-400 light:text-slate-600 lg:h-28">
                    <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 240, height: 112 }}>
                        <BarChart data={data.values} margin={{ top: 6, right: 4, bottom: 0, left: 0 }}>
                            <CartesianGrid vertical={false} stroke="var(--panel-border)" strokeDasharray="3 3" />
                            <XAxis {...axisStyle} dataKey="name" tick={false} height={8} />
                            <YAxis {...axisStyle} width={38} tickCount={3} domain={[0, total > 0 ? 'auto' : 1]} allowDecimals={false} tickFormatter={(value: number) => compact.format(value)} />
                            <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipText} labelStyle={tooltipText}
                                cursor={{ fill: 'var(--panel-border)', opacity: 0.25 }} formatter={(value) => typeof value === 'number' ? `${valueLabel(value)}${currency ? '' : ' orang'}` : value} />
                            <Bar dataKey="value" name={currency ? 'Pendapatan (RM)' : 'Penduduk'} maxBarSize={64} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>}
                <ul className={`min-w-0 gap-2 text-xs ${wide ? 'grid sm:grid-cols-2 sm:gap-x-5' : 'flex flex-col'}`}>
                    {data.values.map(({ name, value, fill }) => <li className="flex items-center gap-2" key={name}>
                        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: fill }} />
                        <span className="min-w-0 flex-1 text-slate-300 light:text-slate-700">{name}<span className="sr-only"> · {data.year}</span></span>
                        <span className="flex shrink-0 flex-col items-end"><strong className="tabular-nums">{valueLabel(value)}</strong>
                            {(donut || wide) && <span className="text-xs text-slate-400 light:text-slate-600">{total > 0 ? format.format(value / total * 100) : '0'}%</span>}
                        </span>
                    </li>)}
                </ul>
            </div> : <p className="p-4 text-sm leading-6 text-slate-400 light:text-slate-600">Pecahan lengkap bagi satu tahun belum tersedia. Lengkapkan rekod melalui key-in untuk memaparkan carta ini.</p>}
    </section>;
}
