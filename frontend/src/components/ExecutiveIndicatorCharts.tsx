import {
    Area, AreaChart, Bar, BarChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { isDemoAuth } from '../auth';
import { Panel } from './ui';

export const formatIndicatorNumber = new Intl.NumberFormat('ms-MY', { maximumFractionDigits: 3 });

type Series = { key: string; name: string; color: string };
type ChartCategory = { name: string; [key: string]: string | number };
type ChartValue = { name: string; value: number; color: string };
type TrendValue = { year: number; value: number };

const axisStyle = { axisLine: false, tickLine: false, tick: { fill: 'currentColor', fontSize: 11 } };
const tooltipStyle = {
    background: 'var(--color-ink-900)',
    border: '1px solid var(--panel-border)',
    borderRadius: 8,
    fontSize: 12,
};
const tooltipText = { color: 'var(--panel-foreground, currentColor)' };
const chartFrame = 'min-w-0 px-2 pt-4 text-slate-400 light:text-slate-600 sm:px-4';

function unitValue(value: number, unit?: string): string {
    return `${formatIndicatorNumber.format(value)}${unit ? ` ${unit}` : ''}`;
}

export function IndicatorDonut({ title, values, unit }: { title: string; values: ChartValue[]; unit: string }) {
    const total = values.reduce((sum, item) => sum + item.value, 0);
    const data = values.map(({ color, ...item }) => ({ ...item, fill: color }));

    return <Panel hardcoded={isDemoAuth} title={title}>
        <div className="grid h-full content-start gap-3 p-4">
            <div className="relative mx-auto h-40 w-40">
                {total > 0 ? <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 160, height: 160 }}>
                    <PieChart>
                        <Pie data={data} dataKey="value" endAngle={-270} innerRadius={55} isAnimationActive={false}
                            nameKey="name" outerRadius={75} startAngle={90} stroke="none" />
                        <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipText} labelStyle={tooltipText}
                            formatter={(value) => typeof value === 'number' ? unitValue(value, unit) : value} />
                    </PieChart>
                </ResponsiveContainer> : <div aria-hidden="true" className="absolute inset-[5px] rounded-full border-[20px] border-slate-700/70 light:border-slate-200" />}
                <div className="pointer-events-none absolute inset-0 grid content-center px-7 text-center" aria-label={`Jumlah ${unitValue(total, unit)}`}>
                    <span className="break-all text-xl font-semibold tabular-nums leading-6">{formatIndicatorNumber.format(total)}</span>
                    <span className="text-xs text-slate-400 light:text-slate-600">{unit}</span>
                </div>
            </div>
            <ul className="grid gap-2 text-sm">
                {values.map(({ color, name, value }) => <li className="flex items-center gap-2.5" key={name}>
                    <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                    <span className="min-w-0 flex-1">{name}</span>
                    <strong className="shrink-0 tabular-nums">{unitValue(value, unit)}</strong>
                </li>)}
            </ul>
        </div>
    </Panel>;
}

export function IndicatorComparison({ title, rows, series, stacked = false }: {
    title: string; rows: ChartCategory[]; series: Series[]; stacked?: boolean;
}) {
    const height = Math.max(210, rows.length * 30 + 33);
    const hasValues = rows.some((row) => series.some(({ key }) => Number(row[key]) > 0));

    return <Panel hardcoded={isDemoAuth} title={title}>
        <div className={chartFrame}>
            {rows.length > 0 ? <ResponsiveContainer height={height} width="100%" initialDimension={{ width: 360, height }}>
                <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 2 }}>
                    <CartesianGrid horizontal={false} stroke="var(--panel-border)" strokeDasharray="3 3" />
                    <XAxis {...axisStyle} allowDecimals={false} domain={[0, hasValues ? 'auto' : 1]} ticks={hasValues ? undefined : [0]} type="number" />
                    <YAxis {...axisStyle} dataKey="name" interval={0}
                        tickFormatter={(label: string) => label.length > 17 ? `${label.slice(0, 16)}…` : label} type="category" width={114} />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'var(--panel-border)', opacity: 0.25 }} itemStyle={tooltipText} labelStyle={tooltipText} />
                    {series.map(({ key, name, color }) => <Bar key={key} barSize={stacked ? 16 : 8}
                        dataKey={key} fill={color} isAnimationActive={false} name={name} stackId={stacked ? 'total' : undefined} />)}
                </BarChart>
            </ResponsiveContainer> : <p className="p-3 text-sm">Belum ada kategori untuk dipaparkan.</p>}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-2 px-4 pb-4 text-xs text-slate-300 light:text-slate-700">
            {series.map(({ key, name, color }) => <li className="inline-flex items-center gap-1.5" key={key}>
                <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ backgroundColor: color }} />{name}
            </li>)}
        </ul>
    </Panel>;
}

export function IndicatorTrend({ title, rows, color, unit, line = false }: {
    title: string; rows: TrendValue[]; color: string; unit: string; line?: boolean;
}) {
    const max = rows.some(({ value }) => value > 0) ? 'auto' : 1;
    const chartElements = <>
        <CartesianGrid vertical={false} stroke="var(--panel-border)" strokeDasharray="3 3" />
        <XAxis {...axisStyle} dataKey="year" interval={0} />
        <YAxis {...axisStyle} allowDecimals={unit !== 'kes'} domain={[0, max]} ticks={max === 1 ? [0] : undefined} width={43} />
        <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipText} labelStyle={tooltipText}
            formatter={(value) => typeof value === 'number' ? unitValue(value, unit) : value} />
    </>;
    const margin = { top: 12, right: 12, bottom: 2, left: 0 };

    return <Panel hardcoded={isDemoAuth} title={title}>
        <div className={chartFrame}>
            <ResponsiveContainer height={210} width="100%" initialDimension={{ width: 360, height: 210 }}>
                {line ? <AreaChart data={rows} margin={margin}>
                    {chartElements}
                    <Area dataKey="value" fill={color} fillOpacity={0.15} isAnimationActive={false}
                        name="Jumlah" stroke={color} strokeWidth={2} dot={{ r: 3, fill: color }} />
                </AreaChart> : <BarChart data={rows} margin={margin}>
                    {chartElements}
                    <Bar dataKey="value" fill={color} isAnimationActive={false} maxBarSize={42} name="Jumlah" radius={[4, 4, 0, 0]} />
                </BarChart>}
            </ResponsiveContainer>
        </div>
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))] gap-2 px-4 pb-4 text-center text-xs">
            {rows.map(({ year, value }) => <div className="rounded-lg bg-slate-800/55 px-2 py-2 light:bg-slate-100" key={year}>
                <dt className="text-slate-400 light:text-slate-600">{year}</dt>
                <dd className="mt-1 break-words font-semibold tabular-nums">{unitValue(value, unit)}</dd>
            </div>)}
        </dl>
    </Panel>;
}
