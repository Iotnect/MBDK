import { Link } from 'react-router-dom';
import { isDemoAuth } from '../auth';
import { LocalCctvPanel } from '../components/LocalCctvPanel';
import { AppShell } from '../components/AppShell';
import { FloodCamerasPanel, TrafficStatusPanel } from '../components/DashboardSources';
import { EnvironmentOverviewPanel } from '../components/EnvironmentOverviewPanel';
import { OperationsMap } from '../components/OperationsMap';
import { GisMap } from '../components/GisMap';
import { EisPanel } from '../components/EisPanel';
import { SkbPanel } from '../components/SkbPanel';
import { ParkingWartaPanel } from '../components/ParkingWartaPanel';
import { Panel, SourceFooter, StatusBadge } from '../components/ui';

export function DashboardPage() {
    return (
        <AppShell subtitle="Pandangan holistik operasi Bandaraya Diraja Klang" title="Dashboard Pemantauan Bersepadu">
            <div className="flex flex-col gap-4">
                <div className="grid gap-4 xl:grid-cols-[1.6fr_.8fr]">
                    <Panel action={<StatusBadge tone="info">GIS MBDK</StatusBadge>} className="flex min-h-[480px] flex-col xl:min-h-0" eyebrow="Peta" hardcoded={isDemoAuth} title={isDemoAuth ? 'Situasi bandar semasa' : 'Peta GIS Bandar Klang'}>
                        {isDemoAuth ? <><div className="min-h-0 flex-1"><OperationsMap fullScreen /></div><SourceFooter source="OpenStreetMap · GeoJSON tempatan" updated="Peta asas · tanpa data langsung" /></> : <GisMap controlsInMap fillHeight />}
                    </Panel>
                    <div className="flex min-w-0 flex-col gap-4">
                        <Panel action={<Link className="text-[10px] font-semibold text-cyan-300 light:text-cyan-700" to="/cctv">Lihat semua</Link>} eyebrow="CCTV" title="Paparan CCTV langsung">
                            <LocalCctvPanel carousel />
                        </Panel>
                        <div className="flex min-h-0 flex-1 flex-col [&>section]:flex [&>section]:flex-1 [&>section]:flex-col [&>section>div:last-child]:mt-auto">
                            <FloodCamerasPanel />
                        </div>
                    </div>
                </div>

                <div className="grid gap-4 xl:grid-cols-[1.6fr_.8fr]">
                    <div className="min-w-0 [&>section]:h-full"><EnvironmentOverviewPanel /></div>
                    <div className="flex min-w-0 flex-col [&>section]:flex [&>section]:flex-1 [&>section]:flex-col [&>section>div:last-child]:mt-auto"><TrafficStatusPanel /></div>
                </div>

                <div className="grid gap-4">
                    {!isDemoAuth && <ParkingWartaPanel compact />}
                    <EisPanel cardsOnly />
                    <SkbPanel compact />
                </div>
            </div>
        </AppShell>
    );
}
