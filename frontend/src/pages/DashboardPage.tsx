import { Link } from 'react-router-dom';
import { isDemoAuth } from '../auth';
import { LocalCctvPanel } from '../components/LocalCctvPanel';
import { AppShell } from '../components/AppShell';
import { AirQualityPanel, FloodCamerasPanel, KlangWeatherPanel, TrafficStatusPanel } from '../components/DashboardSources';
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
                <div className="grid gap-4 xl:grid-cols-[1.6fr_.8fr]">
                    <Panel action={<StatusBadge tone="info">GIS MBDK</StatusBadge>} className="min-h-80" eyebrow="Peta" hardcoded={isDemoAuth} title="Situasi bandar semasa">
                        {isDemoAuth ? <><MapVisual /><SourceFooter source="OpenStreetMap · GeoJSON tempatan" updated="Peta asas · tanpa data langsung" /></> : <GisMap />}
                    </Panel>
                    <Panel action={<Link className="text-[10px] font-semibold text-cyan-300 light:text-cyan-700" to="/cctv">Lihat semua</Link>} className="flex flex-col" eyebrow="DSS Pro" title="Paparan CCTV langsung">
                        <LocalCctvPanel compact gridClassName="grid flex-1 grid-cols-2 gap-px bg-slate-700/40 p-px" limit={8} />
                    </Panel>
                </div>

                <div className="grid items-start gap-4 xl:grid-cols-[1.6fr_.8fr]">
                    <div className="grid gap-4">
                        <KlangWeatherPanel />
                        <TrafficStatusPanel />
                    </div>
                    <div className="grid gap-4">
                        <AirQualityPanel />
                        <FloodCamerasPanel />
                    </div>
                </div>

                <div className="grid gap-4">
                    {!isDemoAuth && <ParkingWartaPanel compact />}
                    <EisPanel />
                    <SkbPanel compact />
                </div>
            </div>
        </AppShell>
    );
}
