import { isDemoAuth, useAuth } from '../auth';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SkbPanel } from '../components/SkbPanel';
import { AppShell } from '../components/AppShell';
import { EisPanel } from '../components/EisPanel';
import { ExecutiveIndicatorPanel } from '../components/ExecutiveIndicatorPanel';
import { DistrictPopulationPanel, type DistrictYear } from '../components/DistrictPopulationPanel';
import { PopulationProfilePanel } from '../components/PopulationProfilePanel';
import { executiveTabs } from '../data/mock';
import type { IndicatorProgram } from '../services/executiveIndicators';

const indicatorPrograms: Partial<Record<string, IndicatorProgram>> = {
    'Smart City': 'smart-city',
    'Safe City': 'safe-city',
    'Low Carbon City': 'low-carbon-city',
};

export function ExecutivePage() {
    const { permissions } = useAuth();
    const [params] = useSearchParams();
    const [tab, setTab] = useState(params.get('tab') === 'finance' ? 'Hasil & Belanja' : executiveTabs[0]);
    const [districtYears, setDistrictYears] = useState<DistrictYear[]>([]);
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
                    <nav aria-label="Laporan eksekutif" className="flex min-w-0 gap-2 overflow-x-auto pb-1">
                        {executiveTabs.map((item) => <button className={`shrink-0 rounded-lg px-3 py-2 text-[10px] font-semibold ${tab === item ? 'bg-blue-600 text-white' : 'border border-slate-700 light:border-slate-300 bg-ink-800 text-slate-400 light:text-slate-600 hover:text-white light:hover:text-slate-900'}`} key={item} onClick={() => setTab(item)} type="button">{item}</button>)}
                    </nav>
                )}

                {tab === 'Hasil & Belanja' && <SkbPanel />}
                {tab === 'eKompaun' && <EisPanel />}
                {tab === 'Populasi Penduduk' && <>
                    <DistrictPopulationPanel onRecordsChange={setDistrictYears} />
                    <section aria-label="Profil sejarah kawasan MBDK">
                        <h2 className="mb-2 text-lg font-semibold">Profil sejarah kawasan MBDK</h2>
                        <p className="mb-4 text-xs text-slate-400 light:text-slate-600">Metrik yang belum tersedia dalam rekod daerah Klang terkini dilengkapkan dengan profil kawasan pentadbiran MBDK. Tahun dan skop ditunjukkan pada setiap kad.</p>
                        <PopulationProfilePanel districtYears={districtYears} />
                    </section>
                </>}
                {indicatorProgram && <ExecutiveIndicatorPanel key={indicatorProgram} program={indicatorProgram} />}
            </div>
        </AppShell>
    );
}
