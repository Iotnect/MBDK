import { GisMap } from '../components/GisMap';
import { FloodCamerasPanel, TrafficStatusPanel } from '../components/DashboardSources';
import { EnvironmentOverviewPanel } from '../components/EnvironmentOverviewPanel';
import { EisPanel } from '../components/EisPanel';
import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
    AlertTriangle,
    BellRing,
    Bike,
    Camera,
    Car,
    CheckCircle2,
    CloudSun,
    Drone,
    Flame,
    Landmark,
    Lightbulb,
    MapPinned,
    MessageSquareText,
    ParkingCircle,
    ShieldAlert,
    Siren,
    TrafficCone,
    Users,
    Waves,
    Wifi,
} from 'lucide-react';
import { LocalCctvPanel } from '../components/LocalCctvPanel';
import { SkbPanel } from '../components/SkbPanel';
import { AppShell } from '../components/AppShell';
import { OperationsMap } from '../components/OperationsMap';
import { HardcodedIndicator } from '../components/ui';
import { isDemoAuth, useAuth } from '../auth';
import { integrations, parkingZones, smartDomains } from '../data/mock';
import { quickLinks } from '../data/quickLinks';

type Tone = 'cyan' | 'emerald' | 'amber' | 'red' | 'violet';

const toneClasses: Record<Tone, { icon: string; glow: string; bar: string }> = {
    cyan: { icon: 'text-cyan-300 light:text-cyan-700', glow: 'bg-cyan-400/10', bar: 'bg-cyan-400' },
    emerald: { icon: 'text-emerald-300 light:text-emerald-700', glow: 'bg-emerald-400/10', bar: 'bg-emerald-400' },
    amber: { icon: 'text-amber-300 light:text-amber-700', glow: 'bg-amber-400/10', bar: 'bg-amber-400' },
    red: { icon: 'text-red-300 light:text-red-700', glow: 'bg-red-400/10', bar: 'bg-red-400' },
    violet: { icon: 'text-violet-300 light:text-violet-700', glow: 'bg-violet-400/10', bar: 'bg-violet-400' },
};

const headlineMetrics: Array<{ label: string; value: string; detail: string; icon: LucideIcon; tone: Tone }> = [
    { label: 'CCTV', value: '1,250', detail: '1,080 online', icon: Camera, tone: 'cyan' },
    { label: 'Dron aktif', value: '15', detail: '6 dalam misi', icon: Drone, tone: 'violet' },
    { label: 'Lampu isyarat', value: '132', detail: '118 normal', icon: TrafficCone, tone: 'emerald' },
    { label: 'Aduan hari ini', value: '128', detail: '98 selesai', icon: MessageSquareText, tone: 'cyan' },
    { label: 'Parkir awam', value: '3,850', detail: '1,256 kosong', icon: ParkingCircle, tone: 'emerald' },
    { label: 'Amaran bencana', value: '5', detail: 'Perlu tindakan', icon: AlertTriangle, tone: 'red' },
    { label: 'Cuaca Klang', value: '28°C', detail: 'Hujan sederhana', icon: CloudSun, tone: 'amber' },
];

const eventFeed = [
    ['10:28', 'Amaran banjir di Sg. Jati', 'red'],
    ['10:15', 'Lampu isyarat rosak di Persiaran Raja Muda', 'amber'],
    ['10:05', 'Kompaun baharu dikeluarkan di Jalan Kapar', 'cyan'],
    ['09:58', 'Aduan sampah diterima di Taman Rakyat', 'emerald'],
    ['09:40', 'Titik panas dikesan di kawasan Kapar', 'red'],
] as const;

const smartDomainIcons = [Landmark, Users, Lightbulb, Bike, ShieldAlert, Wifi, Siren];
const cctvGridClassName = 'grid min-h-[480px] flex-1 grid-cols-2 grid-rows-3 gap-px bg-cyan-950';

function WallPanel({ title, action, children, className = '', hardcoded = false, icon: Icon }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string; hardcoded?: boolean; icon?: LucideIcon }) {
    return (
        <section className={`min-w-0 overflow-hidden rounded-lg border border-cyan-950 light:border-slate-300 bg-[#08182a] light:bg-white shadow-[inset_0_1px_0_rgba(56,189,248,.05)] ${className}`}>
            <header className="flex h-9 items-center justify-between gap-3 border-b border-cyan-950 light:border-slate-300 bg-[#0a1d32] light:bg-white px-3">
                <div className="flex min-w-0 items-center gap-2">
                    {hardcoded && <HardcodedIndicator />}
                    {Icon && <Icon aria-hidden="true" className="shrink-0 text-cyan-400 light:text-cyan-700" size={15} />}
                    <h2 className={`text-[10px] font-bold uppercase tracking-[0.12em] text-slate-200 light:text-slate-800 ${hardcoded ? 'line-clamp-2 leading-tight' : 'truncate'}`}>{title}</h2>
                </div>
                {action && <span className="shrink-0 text-[9px] font-semibold text-cyan-400 light:text-cyan-700">{action}</span>}
            </header>
            {children}
        </section>
    );
}

function MetricTile({ label, value, detail, icon: Icon, tone }: (typeof headlineMetrics)[number]) {
    const styles = toneClasses[tone];

    return (
        <article className="relative flex min-w-32 items-center gap-2 rounded-lg border border-cyan-950 light:border-slate-300 bg-[#091a2d] light:bg-white px-3 py-2">
            <span className={`flex size-8 shrink-0 items-center justify-center rounded-md ${styles.glow} ${styles.icon}`}><Icon size={17} /></span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-[8px] font-bold uppercase tracking-wider text-slate-500 light:text-slate-600">{label}</span>
                <span className="block text-lg font-bold leading-5 tabular-nums text-slate-100 light:text-slate-900">{value}</span>
                <span className="block truncate pr-5 text-[8px] text-slate-500 light:text-slate-600">{detail}</span>
            </span>
            <HardcodedIndicator className="absolute bottom-1.5 right-1.5" />
        </article>
    );
}

function MiniBar({ label, value, tone = 'cyan' }: { label: string; value: number; tone?: Tone }) {
    return (
        <div>
            <div className="flex items-center justify-between gap-1 text-[8px] text-slate-400 light:text-slate-600"><span className="flex items-center gap-1"><HardcodedIndicator />{label}</span><span className="font-semibold tabular-nums text-slate-200 light:text-slate-800">{value}%</span></div>
            <div className="mt-1 h-1 rounded-full bg-slate-800 light:bg-slate-100"><div className={`h-1 rounded-full ${toneClasses[tone].bar}`} style={{ width: `${value}%` }} /></div>
        </div>
    );
}

function QuickLinks() {
    return (
        <WallPanel className="flex flex-col" title="Pautan Perkhidmatan Bandar">
            <nav aria-label="Pautan perkhidmatan bandar Command Centre" className="grid flex-1 grid-cols-2 gap-2 p-3 md:grid-cols-4">
                {quickLinks.map(({ label, href, logo }) => (
                    <a className="flex min-h-16 min-w-0 cursor-pointer items-center gap-2 rounded-md border border-cyan-900 bg-[#09192b] p-2 text-xs font-semibold leading-4 text-slate-200 hover:border-cyan-500 hover:bg-[#10283f] active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 light:border-slate-400 light:bg-slate-50 light:text-slate-900 light:hover:border-cyan-700 light:hover:bg-cyan-50 light:focus-visible:outline-cyan-700 motion-reduce:active:translate-y-0" href={href} key={href} rel="noopener noreferrer" target="_blank">
                        <span className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-slate-200 bg-white p-1">
                            <img alt="" className="size-full object-contain" height={32} src={`${import.meta.env.BASE_URL}${logo}`} width={40} />
                        </span>
                        <span className="min-w-0 break-words">{label}<span className="sr-only"> (tab baharu)</span></span>
                    </a>
                ))}
            </nav>
        </WallPanel>
    );
}

export function CommandCentrePage() {
    const { permissions } = useAuth();
    const canViewFinance = permissions.includes('view-skb');

    if (!isDemoAuth) {
        return <AppShell title="Command Centre" subtitle="Paparan operasi bersepadu untuk pusat kawalan bandar pintar">
            <div className="command-centre-content flex flex-col gap-3">
                <div className="grid gap-3 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] 2xl:grid-cols-12">
                    <WallPanel className="flex flex-col 2xl:col-span-7 [&>header]:h-11 [&>header]:shrink-0" icon={MapPinned} title="Peta GIS Bandar Klang"><GisMap controlsInMap fillHeight /></WallPanel>
                    <WallPanel action={<Link className="inline-flex min-h-11 items-center" to="/cctv">Lihat semua</Link>} className="flex min-h-[32rem] flex-col 2xl:col-span-3 [&>header]:h-11 [&>header]:shrink-0" icon={Camera} title="Paparan CCTV Langsung">
                        <LocalCctvPanel compact gridClassName={cctvGridClassName} limit={6} />
                    </WallPanel>
                    <div className="grid gap-3 sm:grid-cols-2 xl:col-span-2 2xl:grid-cols-1 2xl:grid-rows-2">
                        <WallPanel icon={Wifi} title="Status Sistem Penting">
                            <p className="p-4 text-xs leading-5 text-slate-400 light:text-slate-600">Status setiap sumber dipaparkan pada panel operasi yang berkaitan.</p>
                        </WallPanel>
                        <WallPanel icon={BellRing} title="Notifikasi Terkini">
                            <p className="p-4 text-xs leading-5 text-slate-400 light:text-slate-600">Suapan notifikasi belum tersedia.</p>
                        </WallPanel>
                    </div>
                </div>

                <div className="grid gap-3 xl:grid-cols-4">
                    <div className="flex min-w-0 [&>section]:flex [&>section]:flex-1 [&>section]:flex-col [&>section>div:last-child]:mt-auto"><TrafficStatusPanel /></div>
                    <div className="min-w-0 xl:col-span-2 [&>section]:h-full"><EnvironmentOverviewPanel /></div>
                    <div className="flex min-w-0 [&>section]:flex [&>section]:flex-1 [&>section]:flex-col [&>section>div:last-child]:mt-auto"><FloodCamerasPanel /></div>
                </div>

                <div className={`grid gap-3 ${canViewFinance ? 'xl:grid-cols-12' : ''}`}>
                    <div className={`grid min-w-0 gap-3 ${canViewFinance ? 'xl:col-span-8' : ''}`}>
                        <EisPanel chartOnly />
                        <QuickLinks />
                    </div>
                    {canViewFinance && <div className="min-w-0 xl:col-span-4"><SkbPanel compact /></div>}
                </div>
            </div>
        </AppShell>;
    }
    return (
        <AppShell subtitle="Paparan operasi bersepadu untuk pusat kawalan bandar pintar" title="Command Centre">
            <div className="command-centre-content command-centre-demo flex flex-col gap-3">
                <div className="flex gap-2 overflow-x-auto pb-1 xl:grid xl:grid-cols-7 xl:overflow-visible xl:pb-0">
                    {headlineMetrics.map((metric) => <MetricTile key={metric.label} {...metric} />)}
                </div>

                <div className="grid gap-3 xl:grid-cols-12">
                    <WallPanel action="12 lapisan aktif" className="xl:col-span-7" hardcoded title="Peta GIS Bandar Klang">
                        <div className="grid min-h-80 sm:grid-cols-[140px_1fr] [&>.soft-grid]:h-[360px] xl:[&>.soft-grid]:h-[480px]">
                            <div className="hidden border-r border-cyan-950 light:border-slate-300 bg-[#071421] light:bg-white p-3 sm:block">
                                <p className="text-[8px] font-bold uppercase tracking-widest text-slate-500 light:text-slate-600">Lapisan peta</p>
                                <div className="mt-3 flex flex-col gap-2">
                                    {[
                                        ['CCTV', Camera, 'text-cyan-300 light:text-cyan-700'],
                                        ['Traffic light', TrafficCone, 'text-emerald-300 light:text-emerald-700'],
                                        ['Street light', Lightbulb, 'text-amber-300 light:text-amber-700'],
                                        ['Parkir awam', ParkingCircle, 'text-violet-300 light:text-violet-700'],
                                        ['Lokasi aduan', BellRing, 'text-red-300 light:text-red-700'],
                                        ['Kawasan banjir', Waves, 'text-blue-300 light:text-blue-700'],
                                    ].map(([label, Icon, color]) => (
                                        <div className="flex items-center gap-2 text-[9px] text-slate-400 light:text-slate-600" key={label as string}><Icon className={color as string} size={11} /><span>{label as string}</span><CheckCircle2 className="ml-auto text-emerald-500" size={10} /></div>
                                    ))}
                                </div>
                                <div className="mt-5 border-t border-cyan-950 light:border-slate-300 pt-3"><p className="text-[8px] text-slate-600 light:text-slate-500">Zon DUN</p><div className="mt-1 rounded border border-slate-700 light:border-slate-300 bg-slate-900 light:bg-slate-100 px-2 py-1.5 text-[9px] text-slate-300 light:text-slate-700">Semua zon</div></div>
                            </div>
                            <OperationsMap />
                        </div>
                        <div className="grid grid-cols-3 divide-x divide-cyan-950 light:divide-slate-300 border-t border-cyan-950 light:border-slate-300 sm:grid-cols-6">
                            {[['CCTV', '1,250'], ['Traffic', '132'], ['Lampu', '2,630'], ['Parkir', '3,850'], ['Aduan', '128'], ['Hotspot', '23']].map(([label, value]) => <div className="px-2 py-2 text-center" key={label}><p className="flex items-center justify-center gap-1 text-[8px] uppercase text-slate-600 light:text-slate-500"><HardcodedIndicator />{label}</p><p className="text-sm font-bold tabular-nums text-slate-200 light:text-slate-800">{value}</p></div>)}
                        </div>
                    </WallPanel>

                    <WallPanel action={<Link className="inline-flex min-h-11 cursor-pointer items-center" to="/cctv">Lihat semua</Link>} className="flex flex-col xl:col-span-3 [&>header]:h-11" title="Paparan CCTV Langsung">
                        <LocalCctvPanel compact gridClassName={cctvGridClassName} limit={6} />
                    </WallPanel>

                    <div className="grid gap-3 sm:grid-cols-2 xl:col-span-2 xl:grid-cols-1">
                        <WallPanel hardcoded title="Status Sistem Penting">
                            <div className="divide-y divide-cyan-950/80 light:divide-slate-300/80">
                                {integrations.slice(0, 7).map((integration) => <div className="flex items-center gap-2 px-3 py-2 text-[8px]" key={integration.name}><Wifi className={integration.status === 'normal' ? 'text-cyan-400 light:text-cyan-700' : 'text-amber-400 light:text-amber-700'} size={10} /><span className="min-w-0 flex-1 truncate text-slate-400 light:text-slate-600">{integration.name}</span><span className={integration.status === 'normal' ? 'text-emerald-400 light:text-emerald-700' : 'text-amber-400 light:text-amber-700'}>● {integration.status === 'normal' ? 'Online' : 'Perhatian'}</span></div>)}
                            </div>
                        </WallPanel>
                        <WallPanel action="Lihat semua" hardcoded title="Notifikasi Terkini">
                            <div className="divide-y divide-cyan-950/80 light:divide-slate-300/80">
                                {eventFeed.map(([time, event, tone]) => <div className="flex gap-2 px-3 py-2" key={`${time}-${event}`}><span className={`mt-0.5 size-1.5 shrink-0 rounded-full ${toneClasses[tone].bar}`} /><span className="text-[8px] tabular-nums text-slate-600 light:text-slate-500">{time}</span><p className="text-[8px] leading-3 text-slate-400 light:text-slate-600">{event}</p></div>)}
                            </div>
                        </WallPanel>
                    </div>

                    <WallPanel className="xl:col-span-3" hardcoded title="Trafik & Lampu Isyarat Pintar">
                        <div className="grid h-full grid-cols-[1.15fr_.85fr]">
                            <div className="soft-grid relative min-h-52 overflow-hidden border-r border-cyan-950 light:border-slate-300">
                                <svg aria-hidden="true" className="absolute inset-0 size-full" viewBox="0 0 300 210"><path d="M20 190 L122 110 L280 28 M-20 90 L130 112 L320 165" fill="none" stroke="#203c50" strokeWidth="24" /><path d="M20 190 L122 110 L280 28 M-20 90 L130 112 L320 165" fill="none" stroke="#fbbf24" strokeDasharray="3 12" strokeWidth="2" opacity=".7" /><circle cx="124" cy="111" r="8" fill="#ef4444" /><circle cx="201" cy="72" r="6" fill="#22c55e" /></svg>
                            </div>
                            <div className="flex flex-col justify-center gap-4 p-3">
                                <MiniBar label="Normal" tone="emerald" value={89} /><MiniBar label="Kesesakan" tone="amber" value={32} /><MiniBar label="Gangguan" tone="red" value={11} />
                                <div className="rounded-md bg-amber-400/10 p-2 text-center"><p className="flex items-center justify-center gap-1 text-xl font-black text-amber-300 light:text-amber-700"><HardcodedIndicator />32%</p><p className="text-[8px] uppercase text-amber-200/60 light:text-amber-700/60">Kesesakan semasa</p></div>
                            </div>
                        </div>
                    </WallPanel>

                    <WallPanel className="xl:col-span-2" hardcoded title="Smart Street Light">
                        <div className="grid min-h-52 grid-cols-2">
                            <div className="relative overflow-hidden border-r border-cyan-950 light:border-slate-300 bg-gradient-to-b from-[#11283d] to-[#050b16]"><Lightbulb className="absolute left-1/2 top-1/3 -translate-x-1/2 text-amber-200 drop-shadow-[0_0_18px_rgba(253,224,71,.9)]" size={42} /><div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-emerald-950 to-transparent" /></div>
                            <div className="flex flex-col gap-3 p-3 text-[8px]"><div><p className="text-slate-500 light:text-slate-600">Jumlah lampu</p><p className="text-xl font-bold text-slate-100 light:text-slate-900">2,630</p></div><p className="text-emerald-400 light:text-emerald-700">2,410 berfungsi</p><p className="text-red-400 light:text-red-700">220 tidak berfungsi</p><MiniBar label="Penjimatan tenaga" tone="emerald" value={18} /></div>
                        </div>
                    </WallPanel>

                    <WallPanel className="xl:col-span-3" hardcoded title="Pengurusan Bencana">
                        <div className="grid min-h-52 grid-cols-3 divide-x divide-cyan-950 light:divide-slate-300">
                            <div className="flex flex-col items-center justify-center gap-2 p-3 text-center"><div className="flex items-center gap-1"><Waves className="text-cyan-300 light:text-cyan-700" size={30} /><HardcodedIndicator /></div><p className="text-[8px] text-slate-500 light:text-slate-600">Paras air</p><p className="text-xl font-bold text-cyan-200 light:text-cyan-700">2.35 m</p><span className="text-[8px] text-emerald-400 light:text-emerald-700">Normal</span></div>
                            <div className="flex flex-col items-center justify-center gap-2 p-3 text-center"><div className="flex items-center gap-1"><CloudSun className="text-slate-300 light:text-slate-700" size={30} /><HardcodedIndicator /></div><p className="text-[8px] text-slate-500 light:text-slate-600">MET Malaysia</p><p className="text-xl font-bold text-slate-200 light:text-slate-800">28°C</p><span className="text-[8px] text-slate-500 light:text-slate-600">Hujan sederhana</span></div>
                            <div className="flex flex-col items-center justify-center gap-2 p-3 text-center"><div className="flex items-center gap-1"><Flame className="text-red-400 light:text-red-700" size={30} /><HardcodedIndicator /></div><p className="text-[8px] text-slate-500 light:text-slate-600">Titik panas</p><p className="text-xl font-bold text-red-300 light:text-red-700">23</p><span className="text-[8px] text-red-400 light:text-red-700">5 amaran aktif</span></div>
                        </div>
                    </WallPanel>

                    <WallPanel className="xl:col-span-2" hardcoded title="Operasi Dron">
                        <div className="flex min-h-52 items-center gap-4 p-4"><div className="flex size-24 shrink-0 items-center justify-center rounded-full border border-violet-400/20 bg-violet-400/5"><Drone className="text-violet-300 light:text-violet-700" size={48} /></div><div className="flex flex-col gap-2 text-[9px]"><p className="text-slate-500 light:text-slate-600">Dron aktif <span className="float-right pl-4 font-bold text-slate-100 light:text-slate-900">15</span></p><p className="text-slate-500 light:text-slate-600">Dalam misi <span className="float-right pl-4 font-bold text-emerald-300 light:text-emerald-700">6</span></p><p className="text-slate-500 light:text-slate-600">Bersedia <span className="float-right pl-4 font-bold text-cyan-300 light:text-cyan-700">9</span></p><p className="text-slate-500 light:text-slate-600">Jarak hari ini <span className="float-right pl-4 font-bold text-slate-100 light:text-slate-900">12 km</span></p></div></div>
                    </WallPanel>

                    <WallPanel className="xl:col-span-2" hardcoded title="Parkir Awam">
                        <div className="flex min-h-52 flex-col justify-center gap-3 p-4"><div className="flex items-center gap-4"><div className="flex size-20 items-center justify-center rounded-full border-[9px] border-cyan-400/20 border-t-cyan-400 text-lg font-black text-cyan-200 light:text-cyan-700">66%</div><div className="text-[8px] text-slate-500 light:text-slate-600"><p><span className="font-bold text-emerald-400 light:text-emerald-700">1,256</span> kosong</p><p className="mt-2"><span className="font-bold text-red-400 light:text-red-700">2,594</span> terisi</p><p className="mt-2">3,850 jumlah</p></div></div>{parkingZones.slice(0, 3).map((zone, index) => <MiniBar key={zone.name} label={zone.name} tone={index === 0 ? 'cyan' : 'amber'} value={[78, 63, 54][index]} />)}</div>
                    </WallPanel>
                </div>

                <div className={`grid gap-3 ${canViewFinance ? 'xl:grid-cols-12' : ''}`}>
                    <div className={`grid min-w-0 gap-3 ${canViewFinance ? 'xl:col-span-8' : ''}`}>
                        <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
                            <WallPanel className="flex flex-col" hardcoded title="7 Komponen Bandar Pintar">
                                <div className="grid flex-1 auto-rows-fr grid-cols-12 gap-px bg-cyan-950 light:bg-slate-300">
                                    {smartDomains.map((domain, index) => {
                                        const Icon = smartDomainIcons[index];
                                        const columnSpan = index < 4 ? 'col-span-6 sm:col-span-3' : 'col-span-4';

                                        return (
                                            <div className={`${columnSpan} flex min-w-0 flex-col items-center justify-center gap-2 bg-[#09192b] p-3 text-center light:bg-white`} key={domain.name}>
                                                <div className="flex items-center gap-2"><Icon aria-hidden="true" size={21} style={{ color: domain.color }} /><HardcodedIndicator /></div>
                                                <p className="text-[9px] font-semibold uppercase leading-3 text-slate-300 light:text-slate-700">{domain.name}</p>
                                                <div className="flex size-10 items-center justify-center rounded-full border-4 border-slate-800 text-[9px] font-bold text-slate-100 light:border-slate-300 light:text-slate-900" style={{ borderTopColor: domain.color }}>{domain.value}%</div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </WallPanel>

                            <WallPanel className="flex flex-col" hardcoded title="eKompaun & Penguatkuasaan">
                                <div className="grid min-h-44 flex-1 grid-cols-2 divide-x divide-cyan-950 p-4 light:divide-slate-300">
                                    <div className="flex min-w-0 flex-col gap-2 pr-3 text-xs text-slate-400 light:text-slate-600">
                                        <div className="flex items-center gap-2">
                                            <ShieldAlert aria-hidden="true" className="shrink-0 text-cyan-300 light:text-cyan-700" size={22} />
                                            <span><strong className="block text-xl text-slate-100 light:text-slate-900">86</strong>kompaun hari ini</span>
                                        </div>
                                        <dl className="grid flex-1 auto-rows-fr items-center gap-2">
                                            {[['Parkir', 45], ['Lalu lintas', 28], ['PBT', 13]].map(([label, value]) => (
                                                <div className="flex justify-between gap-2" key={label}>
                                                    <dt>{label}</dt><dd className="tabular-nums text-slate-200 light:text-slate-800">{value}</dd>
                                                </div>
                                            ))}
                                        </dl>
                                    </div>
                                    <div className="flex min-w-0 flex-col justify-between gap-2 pl-3 text-xs text-slate-400 light:text-slate-600">
                                        <div className="flex items-center gap-2">
                                            <Car aria-hidden="true" className="shrink-0 text-amber-300 light:text-amber-700" size={22} />
                                            <span><strong className="block text-xl text-slate-100 light:text-slate-900">12</strong>sitaan</span>
                                        </div>
                                        <MiniBar label="Tindakan selesai" tone="emerald" value={72} />
                                        <div className="grid gap-1"><p>Zon operasi</p><p className="font-semibold text-cyan-300 light:text-cyan-700">DUN Klang</p></div>
                                    </div>
                                </div>
                            </WallPanel>
                        </div>

                        <QuickLinks />
                    </div>

                    {canViewFinance && (
                        <div className="grid min-w-0 xl:col-span-4 [&>section]:flex [&>section]:flex-col [&>section>div]:flex [&>section>div]:flex-1 [&>section>div]:flex-col [&>section>div]:justify-between">
                            <SkbPanel compact />
                        </div>
                    )}
                </div>

                <footer className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-cyan-950 light:border-slate-300 bg-[#08182a] light:bg-white px-4 py-2 text-[8px] uppercase tracking-wider text-slate-600 light:text-slate-500"><span>Pusat Kawalan Bandar Pintar MBDK</span><span className="flex items-center gap-4"><span className="text-emerald-400 light:text-emerald-700">● Normal</span><span className="text-amber-400 light:text-amber-700">● Amaran</span><span className="text-red-400 light:text-red-700">● Kritikal</span></span><span className="flex items-center gap-2"><HardcodedIndicator />Simulasi kemas kini langsung</span></footer>
            </div>
        </AppShell>
    );
}
