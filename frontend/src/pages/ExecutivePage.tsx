import { isDemoAuth, useAuth } from '../auth';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SkbPanel } from '../components/SkbPanel';
import { AppShell } from '../components/AppShell';
import { EisPanel } from '../components/EisPanel';
import { ExecutiveIndicatorPanel } from '../components/ExecutiveIndicatorPanel';
import { DistrictPopulationPanel, type DistrictYear } from '../components/DistrictPopulationPanel';
import { PopulationProfilePanel, type PopulationProfile } from '../components/PopulationProfilePanel';
import { PopulationSummaryCards } from '../components/PopulationSummaryCards';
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
    const [districtYears, setDistrictYears] = useState<DistrictYear[] | null>(null);
    const [populationProfiles, setPopulationProfiles] = useState<PopulationProfile[] | null>(null);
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
                    <section aria-label="Ringkasan populasi penduduk" className="flex flex-col gap-3">
                        <div><h2 className="text-lg font-semibold">Ringkasan populasi penduduk</h2><p className="text-xs text-slate-400 light:text-slate-600">Setiap metrik menggunakan tahun terkini yang tersedia. Tahun dan skop kawasan ditunjukkan pada kad.</p></div>
                        {districtYears && populationProfiles ? <PopulationSummaryCards districtYears={districtYears} profiles={populationProfiles} /> : <p role="status">Memuatkan ringkasan populasi…</p>}
                    </section>
                    <DistrictPopulationPanel onRecordsChange={setDistrictYears} />
                    <section aria-label="Profil sejarah kawasan MBDK">
                        <h2 className="mb-2 text-lg font-semibold">Profil sejarah kawasan MBDK</h2>
                        <p className="mb-4 text-xs text-slate-400 light:text-slate-600">Rekod kawasan pentadbiran MBDK mempunyai tahun rujukan dan skop tersendiri.</p>
                        <PopulationProfilePanel onRecordsChange={setPopulationProfiles} />
                    </section>
                </>}
                {indicatorProgram && <ExecutiveIndicatorPanel key={indicatorProgram} program={indicatorProgram} />}
            </div>
        </AppShell>
    );
}
