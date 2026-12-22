import {
    Area, AreaChart, Bar, BarChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { isDemoAuth } from '../auth';
import type { ReactNode } from 'react';
import { HardcodedIndicator } from './ui';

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
const chartFrame = 'min-w-0 px-2 pt-2 text-slate-400 light:text-slate-600';

function IndicatorChartFrame({ title, children }: { title: string; children: ReactNode }) {
    return <section className="panel min-w-0 overflow-hidden" aria-label={title}>
        <header className="flex items-center gap-2 border-b border-slate-700/50 px-3 py-2 light:border-slate-200">
            {isDemoAuth && <HardcodedIndicator />}
            <h3 className="text-sm font-semibold" title={title}>{title}</h3>
        </header>
        {children}
    </section>;
}

function unitValue(value: number, unit?: string): string {
    return `${formatIndicatorNumber.format(value)}${unit ? ` ${unit}` : ''}`;
}

export function IndicatorDonut({ title, values, unit }: { title: string; values: ChartValue[]; unit: string }) {
    const total = values.reduce((sum, item) => sum + item.value, 0);
    const data = values.map(({ color, ...item }) => ({ ...item, fill: color }));

    return <IndicatorChartFrame title={title}>
        <div className="grid items-center gap-3 p-3 sm:grid-cols-[112px_minmax(0,1fr)]">
            <div className="relative mx-auto h-28 w-28">
                {total > 0 ? <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 112, height: 112 }}>
                    <PieChart>
                        <Pie data={data} dataKey="value" endAngle={-270} innerRadius={36} isAnimationActive={false}
                            nameKey="name" outerRadius={51} startAngle={90} stroke="none" />
                        <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipText} labelStyle={tooltipText}
                            formatter={(value) => typeof value === 'number' ? unitValue(value, unit) : value} />
                    </PieChart>
                </ResponsiveContainer> : <div aria-hidden="true" className="absolute inset-[5px] rounded-full border-[15px] border-slate-700/70 light:border-slate-200" />}
                <div className="pointer-events-none absolute inset-0 grid content-center px-4 text-center" aria-label={`Jumlah ${unitValue(total, unit)}`}>
                    <span className="break-words text-sm font-semibold tabular-nums leading-5">{formatIndicatorNumber.format(total)}</span>
                    <span className="text-[10px] text-slate-400 light:text-slate-600">{unit}</span>
                </div>
            </div>
            <ul className="grid gap-2 text-xs">
                {values.map(({ color, name, value }) => <li className="flex items-center gap-2.5" key={name}>
                    <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                    <span className="min-w-0 flex-1">{name}</span>
                    <strong className="shrink-0 tabular-nums">{unitValue(value, unit)}</strong>
                </li>)}
            </ul>
        </div>
    </IndicatorChartFrame>;
}

export function IndicatorComparison({ title, rows, series, stacked = false }: {
    title: string; rows: ChartCategory[]; series: Series[]; stacked?: boolean;
}) {
    const height = Math.max(100, Math.min(136, rows.length * 16 + 24));
    const visibleRows = rows.length > 7 ? [...rows].sort((left, right) =>
        series.reduce((sum, { key }) => sum + Number(right[key] ?? 0) - Number(left[key] ?? 0), 0)).slice(0, 5) : rows;
    const hasValues = rows.some((row) => series.some(({ key }) => Number(row[key]) > 0));

    return <IndicatorChartFrame title={title}>
        <div className={chartFrame}>
            {rows.length > 0 ? <ResponsiveContainer height={height} width="100%" initialDimension={{ width: 360, height }}>
                <BarChart data={visibleRows} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 2 }}>
                    <CartesianGrid horizontal={false} stroke="var(--panel-border)" strokeDasharray="3 3" />
                    <XAxis {...axisStyle} allowDecimals={false} domain={[0, hasValues ? 'auto' : 1]} ticks={hasValues ? undefined : [0]} type="number" />
                    <YAxis {...axisStyle} dataKey="name" interval={0}
                        tickFormatter={(label: string) => label.length > 14 ? `${label.slice(0, 13)}…` : label} type="category" width={108} />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'var(--panel-border)', opacity: 0.25 }} itemStyle={tooltipText} labelStyle={tooltipText} />
                    {series.map(({ key, name, color }) => <Bar key={key} barSize={stacked ? 10 : 5}
                        dataKey={key} fill={color} isAnimationActive={false} name={name} stackId={stacked ? 'total' : undefined} />)}
                </BarChart>
            </ResponsiveContainer> : <p className="p-3 text-sm">Belum ada kategori untuk dipaparkan.</p>}
        </div>
        <table className="sr-only" aria-label={`Data ${title}`}><thead><tr><th>Kategori</th>{series.map(({ key, name }) => <th key={key}>{name}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.name}><th scope="row">{row.name}</th>{series.map(({ key }) => <td key={key}>{row[key]}</td>)}</tr>)}</tbody></table>
        {rows.length > visibleRows.length && <p className="px-3 text-[10px] text-slate-400 light:text-slate-600">5 tertinggi daripada {rows.length} kategori · Butiran penuh dalam rekod tersimpan</p>}
        <ul className="flex flex-wrap gap-x-4 gap-y-1 px-3 pb-2 text-[11px] text-slate-300 light:text-slate-700">
            {series.map(({ key, name, color }) => <li className="inline-flex items-center gap-1.5" key={key}>
                <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ backgroundColor: color }} />{name}
            </li>)}
        </ul>
    </IndicatorChartFrame>;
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

    return <IndicatorChartFrame title={title}>
        <div className={chartFrame}>
            <ResponsiveContainer height={104} width="100%" initialDimension={{ width: 360, height: 104 }}>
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
        <dl className="flex flex-wrap gap-x-3 gap-y-1 px-3 pb-2 text-[10px]">
            {rows.map(({ year, value }) => <div className="flex gap-1" key={year}>
                <dt className="text-slate-400 light:text-slate-600">{year}</dt>
                <dd className="break-words font-semibold tabular-nums">{unitValue(value, unit)}</dd>
            </div>)}
        </dl>
    </IndicatorChartFrame>;
}
