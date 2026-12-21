import { isDemoAuth, useAuth } from '../auth';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SkbPanel } from '../components/SkbPanel';
import { Download, FileInput, Filter, Save, UsersRound } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { EisPanel } from '../components/EisPanel';
import { ExecutiveIndicatorPanel } from '../components/ExecutiveIndicatorPanel';
import { DistrictPopulationPanel } from '../components/DistrictPopulationPanel';
import { PopulationProfilePanel } from '../components/PopulationProfilePanel';
import { TrendChart, ZoneBarChart } from '../components/Charts';
import { DemoDataNotice, HardcodedIndicator, MetricCard, Panel, StatusBadge } from '../components/ui';
import { executiveTabs } from '../data/mock';
import type { IndicatorProgram } from '../services/executiveIndicators';

const indicatorPrograms: Partial<Record<string, IndicatorProgram>> = {
    'Smart City': 'smart-city',
    'Safe City': 'safe-city',
    'Low Carbon City': 'low-carbon-city',
};

const tabMetrics: Record<string, Array<{ label: string; value: string; detail: string; change?: string }>> = {
    Aduan: [
        { label: 'Aduan diterima', value: '4,826', detail: 'Tahun semasa', change: '+4.2%' },
        { label: 'Selesai', value: '4,102', detail: '85% diselesaikan' },
        { label: 'Dalam tindakan', value: '618', detail: '12.8% keseluruhan' },
        { label: 'Melebihi SLA', value: '106', detail: 'Memerlukan perhatian' },
    ],
};

export function ExecutivePage() {
    const { permissions } = useAuth();
    const [params] = useSearchParams();
    const [tab, setTab] = useState(params.get('tab') === 'finance' ? 'Hasil & Belanja' : executiveTabs[0]);
    const [entryOpen, setEntryOpen] = useState(false);
    const indicatorProgram = indicatorPrograms[tab];

    const tabs = !isDemoAuth && permissions.includes('view-eis') ? [...executiveTabs, 'eKompaun'] : executiveTabs;

    return (
        <AppShell subtitle="Statistik dan laporan bandaraya" title="Dashboard Eksekutif">
            <div className="flex flex-col gap-4">
                {!isDemoAuth ? (
                    <nav aria-label="Laporan eksekutif" className="flex flex-wrap gap-2">
                        {tabs.map((item) => <button className="panel px-3 py-2 text-sm aria-pressed:underline" aria-pressed={tab === item} key={item} type="button" onClick={() => setTab(item)}>{item}</button>)}
                    </nav>
                ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 gap-2 overflow-x-auto pb-1">
                            {executiveTabs.map((item) => <button className={`shrink-0 rounded-lg px-3 py-2 text-[10px] font-semibold ${tab === item ? 'bg-blue-600 text-white' : 'border border-slate-700 light:border-slate-300 bg-ink-800 text-slate-400 light:text-slate-600 hover:text-white light:hover:text-slate-900'}`} key={item} onClick={() => setTab(item)} type="button">{item}</button>)}
                        </div>
                        {!indicatorProgram && tab !== 'Hasil & Belanja' && tab !== 'Populasi Penduduk' && <div className="flex gap-2"><button className="flex items-center gap-2 rounded-lg border border-slate-700 light:border-slate-300 bg-ink-800 px-3 py-2 text-[10px] font-semibold text-slate-300 light:text-slate-700" type="button"><HardcodedIndicator /><Filter size={13} />2026 · Semua zon</button><button className="flex items-center gap-2 rounded-lg border border-slate-700 light:border-slate-300 bg-ink-800 px-3 py-2 text-[10px] font-semibold text-slate-300 light:text-slate-700" type="button"><HardcodedIndicator /><Download size={13} />Eksport</button><button className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-[10px] font-semibold text-white" onClick={() => setEntryOpen((value) => !value)} type="button"><HardcodedIndicator /><FileInput size={13} />Key-in</button></div>}
                    </div>
                )}

                {tab === 'Hasil & Belanja' && <SkbPanel />}
                {tab === 'eKompaun' && <EisPanel />}
                {tab === 'Populasi Penduduk' && <>
                    <DistrictPopulationPanel />
                    <section aria-label="Profil sejarah kawasan MBDK">
                        <h2 className="mb-2 text-lg font-semibold">Profil sejarah kawasan MBDK</h2>
                        <p className="mb-4 text-xs text-slate-400 light:text-slate-600">Rekod kawasan pentadbiran MBDK di bawah mempunyai tahun rujukan tersendiri dan berbeza skop daripada data daerah Klang di atas.</p>
                        <PopulationProfilePanel />
                    </section>
                </>}
                {indicatorProgram && <ExecutiveIndicatorPanel key={indicatorProgram} program={indicatorProgram} />}
                {tabMetrics[tab] && (
                    <>
                        <DemoDataNotice pendingMessage={isDemoAuth ? undefined : 'Menunggu rekod rasmi untuk laporan ini.'} />

                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{tabMetrics[tab].map((metric) => <MetricCard hardcoded key={metric.label} metric={metric} />)}</div>

                        {isDemoAuth && entryOpen && (
                            <Panel action={<button className="text-[10px] text-slate-500 light:text-slate-600" onClick={() => setEntryOpen(false)} type="button">Tutup</button>} eyebrow="Kemasukan Data (Key-in)" hardcoded title={`Rekod baharu · ${tab}`}>
                                <form className="grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-4" onSubmit={(event) => event.preventDefault()}>
                                    <label className="flex flex-col gap-2 text-[10px] text-slate-400 light:text-slate-600">Tahun<select className="rounded-lg border border-slate-700 light:border-slate-300 bg-ink-950 px-3 py-2.5 text-xs text-white light:text-slate-900"><option>2026</option><option>2025</option></select></label>
                                    <label className="flex flex-col gap-2 text-[10px] text-slate-400 light:text-slate-600">Suku tahun<select className="rounded-lg border border-slate-700 light:border-slate-300 bg-ink-950 px-3 py-2.5 text-xs text-white light:text-slate-900"><option>Q3</option><option>Q2</option></select></label>
                                    <label className="flex flex-col gap-2 text-[10px] text-slate-400 light:text-slate-600">Nilai utama<input className="rounded-lg border border-slate-700 light:border-slate-300 bg-ink-950 px-3 py-2.5 text-xs text-white light:text-slate-900" defaultValue="1,183,000" /></label>
                                    <label className="flex flex-col gap-2 text-[10px] text-slate-400 light:text-slate-600">Sumber laporan<input className="rounded-lg border border-slate-700 light:border-slate-300 bg-ink-950 px-3 py-2.5 text-xs text-white light:text-slate-900" defaultValue="Laporan Rasmi Q3 2026" /></label>
                                    <div className="flex items-end gap-2 md:col-span-2 xl:col-span-4 xl:justify-end"><button className="rounded-lg border border-slate-700 light:border-slate-300 px-3 py-2.5 text-[10px] font-semibold text-slate-400 light:text-slate-600" type="reset">Set semula</button><button className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2.5 text-[10px] font-semibold text-white" type="submit"><Save size={13} />Simpan rekod demo</button></div>
                                </form>
                            </Panel>
                        )}

                        <div className="grid gap-4 xl:grid-cols-[1.25fr_.75fr]">
                            <Panel eyebrow={tab} hardcoded title="Trend trafik dan aduan"><div className="p-2"><TrendChart /></div></Panel>
                            <Panel hardcoded title="Pecahan mengikut zon"><div className="p-2"><ZoneBarChart /></div></Panel>
                        </div>

                        {isDemoAuth && <EisPanel />}

                        <Panel action={<UsersRound size={15} className="text-slate-500 light:text-slate-600" />} eyebrow="Sorotan eksekutif" hardcoded title="Rumusan untuk tindakan pengurusan">
                            <div className="grid gap-3 p-4 md:grid-cols-3">
                                <article className="rounded-lg border border-slate-700 light:border-slate-300 bg-slate-950/30 light:bg-slate-100/30 p-4"><div className="flex items-center gap-2"><HardcodedIndicator /><StatusBadge tone="normal">Positif</StatusBadge></div><p className="mt-3 text-xs font-semibold text-slate-200 light:text-slate-800">Prestasi bandar stabil</p><p className="mt-2 text-[11px] leading-5 text-slate-500 light:text-slate-600">Sebahagian besar indikator utama kekal dalam julat sasaran suku tahunan.</p></article>
                                <article className="rounded-lg border border-slate-700 light:border-slate-300 bg-slate-950/30 light:bg-slate-100/30 p-4"><div className="flex items-center gap-2"><HardcodedIndicator /><StatusBadge tone="warning">Pantau</StatusBadge></div><p className="mt-3 text-xs font-semibold text-slate-200 light:text-slate-800">Kesesakan waktu puncak</p><p className="mt-2 text-[11px] leading-5 text-slate-500 light:text-slate-600">Tiga koridor utama menunjukkan kenaikan masa perjalanan melebihi 8%.</p></article>
                                <article className="rounded-lg border border-slate-700 light:border-slate-300 bg-slate-950/30 light:bg-slate-100/30 p-4"><div className="flex items-center gap-2"><HardcodedIndicator /><StatusBadge tone="info">Ramalan</StatusBadge></div><p className="mt-3 text-xs font-semibold text-slate-200 light:text-slate-800">Permintaan kemudahan awam</p><p className="mt-2 text-[11px] leading-5 text-slate-500 light:text-slate-600">Pertumbuhan penduduk dijangka meningkatkan penggunaan parkir di zon pusat.</p></article>
                            </div>
                        </Panel>
                    </>
                )}
            </div>
        </AppShell>
    );
}
