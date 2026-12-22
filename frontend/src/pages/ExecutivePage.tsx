import { isDemoAuth, useAuth } from '../auth';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SkbPanel } from '../components/SkbPanel';
import { AppShell } from '../components/AppShell';
import { EisPanel } from '../components/EisPanel';
import { ExecutiveIndicatorPanel } from '../components/ExecutiveIndicatorPanel';
import { DistrictPopulationPanel } from '../components/DistrictPopulationPanel';
import { executiveTabs } from '../data/mock';
import type { IndicatorProgram } from '../services/executiveIndicators';

const indicatorPrograms: Partial<Record<string, IndicatorProgram>> = {
    'Bandar Pintar': 'smart-city',
    'Bandar Selamat': 'safe-city',
    'Bandar Rendah Karbon': 'low-carbon-city',
};

export function ExecutivePage() {
    const { permissions } = useAuth();
    const [params] = useSearchParams();
    const [tab, setTab] = useState(params.get('tab') === 'finance' ? 'Hasil & Belanja' : executiveTabs[0]);
    const indicatorProgram = indicatorPrograms[tab];

    const tabs = !isDemoAuth && permissions.includes('view-eis') ? [...executiveTabs, 'eKompaun'] : executiveTabs;

    return (
        <AppShell subtitle="Statistik dan laporan bandaraya" title="Dashboard Eksekutif">
            <div className="flex flex-col gap-3">
                <nav aria-label="Laporan eksekutif" className="flex min-w-0 gap-1 overflow-x-auto border-b border-slate-700 pb-2 light:border-slate-300">
                    {tabs.map((item) => <button className={`shrink-0 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${tab === item ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 light:text-slate-700 light:hover:bg-slate-100'}`} aria-pressed={tab === item} key={item} type="button" onClick={() => setTab(item)}>{item}</button>)}
                </nav>

                {tab === 'Hasil & Belanja' && <SkbPanel />}
                {tab === 'eKompaun' && <EisPanel />}
                {tab === 'Populasi Penduduk' && <DistrictPopulationPanel />}
                {indicatorProgram && <ExecutiveIndicatorPanel key={indicatorProgram} program={indicatorProgram} />}
            </div>
        </AppShell>
    );
}
