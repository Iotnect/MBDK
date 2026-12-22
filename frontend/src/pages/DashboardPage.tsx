import { Link } from 'react-router-dom';
import { isDemoAuth } from '../auth';
import { LocalCctvPanel } from '../components/LocalCctvPanel';
import { AppShell } from '../components/AppShell';
import { FloodCamerasPanel, TrafficStatusPanel } from '../components/DashboardSources';
import { EnvironmentOverviewPanel } from '../components/EnvironmentOverviewPanel';
import { MapVisual } from '../components/MapVisual';
import { GisMap } from '../components/GisMap';
import { EisPanel } from '../components/EisPanel';
import { SkbPanel } from '../components/SkbPanel';
import { ParkingWartaPanel } from '../components/ParkingWartaPanel';
import { Panel, SourceFooter, StatusBadge } from '../components/ui';

export function DashboardPage() {
    return (
        <AppShell subtitle="Pandangan holistik operasi Bandaraya Diraja Klang" title="Dashboard Pemantauan Bersepadu">
            <div className="flex flex-col gap-4">
                <div className="grid items-start gap-4 xl:grid-cols-[1.6fr_.8fr]">
                    <Panel action={<StatusBadge tone="info">GIS MBDK</StatusBadge>} className="min-h-80" eyebrow="Peta" hardcoded={isDemoAuth} title={isDemoAuth ? 'Situasi bandar semasa' : 'Peta GIS Bandar Klang'}>
                        {isDemoAuth ? <><MapVisual /><SourceFooter source="OpenStreetMap · GeoJSON tempatan" updated="Peta asas · tanpa data langsung" /></> : <GisMap controlsInMap />}
                    </Panel>
                    <div className="grid gap-4">
                        <Panel action={<Link className="text-[10px] font-semibold text-cyan-300 light:text-cyan-700" to="/cctv">Lihat semua</Link>} eyebrow="CCTV" title="Paparan CCTV langsung">
                            <LocalCctvPanel carousel />
                        </Panel>
                        <FloodCamerasPanel />
                    </div>
                </div>

                <div className="grid items-start gap-4 xl:grid-cols-[1.6fr_.8fr]">
                    <EnvironmentOverviewPanel />
                    <TrafficStatusPanel />
                </div>

                <div className="grid gap-4">
                    {!isDemoAuth && <ParkingWartaPanel compact />}
                    <EisPanel chartOnly />
                    <SkbPanel compact />
                </div>
            </div>
        </AppShell>
    );
}
