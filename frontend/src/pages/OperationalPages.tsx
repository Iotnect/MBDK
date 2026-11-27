import { useState } from 'react';
import {
    AlertOctagon,
    BatteryCharging,
    CheckCircle2,
    ChevronRight,
    CircleParking,
    Drone,
    Gauge,
    Layers3,
    Navigation,
    RadioTower,
    Route,
    Satellite,
    Search,
    Signal,
    Siren,
    TrafficCone,
    Truck,
    Waves,
    X,
    Zap,
} from 'lucide-react';
import { CctvVideo } from '../components/CctvVideo';
import { LocalCctvPanel } from '../components/LocalCctvPanel';
import { isDemoAuth } from '../auth';
import { AppShell } from '../components/AppShell';
import { MapVisual } from '../components/MapVisual';
import { Panel, SourceFooter, StatusBadge } from '../components/ui';
import { alerts, cameraFeeds, parkingZones } from '../data/mock';

export function CctvPage() {
    const localAvailable = import.meta.env.DEV && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
    const staffLive = !isDemoAuth && import.meta.env.VITE_DSS_LIVE === 'true';
    const liveAvailable = localAvailable || staffLive;
    const [view, setView] = useState<'live' | 'demo'>(liveAvailable ? 'live' : 'demo');
    const [selectedCamera, setSelectedCamera] = useState<{ index: number; name: string } | null>(null);
    const [grid, setGrid] = useState('4x4');

    return (
        <AppShell subtitle="Integrasi DSS Pro dan CCTV SUK Selangor" title="Pemantauan CCTV & Amaran AI">
            <div className="flex flex-col gap-4">
                {liveAvailable && <div aria-label="Sumber paparan CCTV" className="flex flex-wrap gap-2">
                    {([['live', staffLive ? 'Krematorium · DSS Live' : 'Krematorium · Local'], ['demo', 'Paparan demo']] as const).map(([value, label]) => <button aria-pressed={view === value} className={`min-h-11 cursor-pointer rounded-lg border px-4 py-2 text-xs font-semibold ${view === value ? 'border-cyan-600 bg-cyan-700 text-white' : 'border-slate-600 text-slate-300 hover:bg-slate-800 light:border-slate-300 light:text-slate-700 light:hover:bg-slate-100'}`} key={value} onClick={() => { setView(value); setSelectedCamera(null); }} type="button">{label}</button>)}
                </div>}
                {view === 'live' ? <LocalCctvPanel staff={staffLive} /> : <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex gap-2"><label className="flex items-center gap-2 rounded-lg border border-slate-700 light:border-slate-300 bg-ink-800 px-3 py-2"><Search size={14} className="text-slate-500 light:text-slate-600" /><input aria-label="Cari kamera" className="w-40 bg-transparent text-[11px] text-white light:text-slate-900 outline-none placeholder:text-slate-600 light:text-slate-500" placeholder="Cari lokasi / kamera" /></label><select className="rounded-lg border border-slate-700 light:border-slate-300 bg-ink-800 px-3 py-2 text-[10px] text-slate-300 light:text-slate-700"><option>Semua sumber</option><option>DSS Pro</option><option>SUK Selangor</option></select></div>
                    <div className="flex items-center gap-2"><StatusBadge tone="normal">208 aktif</StatusBadge><StatusBadge tone="critical">3 amaran AI</StatusBadge><select aria-label="Saiz grid" className="rounded-lg border border-slate-700 light:border-slate-300 bg-ink-800 px-3 py-2 text-[10px] text-slate-300 light:text-slate-700" onChange={(event) => setGrid(event.target.value)} value={grid}><option>2x2</option><option>3x3</option><option>4x4</option><option>8x8</option></select></div>
                </div>

                <div className={`grid gap-2 ${grid === '2x2' ? 'grid-cols-1 md:grid-cols-2' : grid === '3x3' ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'}`}>
                    {[...cameraFeeds, ...cameraFeeds].slice(0, grid === '2x2' ? 4 : grid === '3x3' ? 9 : grid === '8x8' ? 16 : 12).map(([id, name, status], index) => (
                        <button className="group relative h-44 overflow-hidden rounded-lg border border-slate-700 light:border-slate-300 bg-slate-950 light:bg-slate-100 text-left hover:border-cyan-500/60" key={`${id}-${index}`} aria-label={`Buka kamera ${name}`} onClick={() => setSelectedCamera({ index, name })} type="button">
                            <CctvVideo index={index} name={name} />
                            <div className="absolute left-2 top-2 flex items-center gap-2"><StatusBadge tone={status}>{status === 'normal' ? 'Live' : status}</StatusBadge>{index === 2 && <StatusBadge tone="warning">AI: kenderaan</StatusBadge>}</div>
                            <div className="absolute inset-x-0 bottom-0 bg-ink-950/95 p-3"><p className="truncate text-[11px] font-semibold text-white light:text-slate-900">{name}</p><p className="mt-1 text-[9px] text-slate-500 light:text-slate-600">{id} · 1080p · SIMULASI</p></div>
                        </button>
                    ))}
                </div>

                <Panel eyebrow="Amaran AI" title="Pengesanan terkini">
                    <div className="grid gap-3 p-3 md:grid-cols-3">{alerts.map((alert) => <article className="rounded-lg border border-slate-700 light:border-slate-300 bg-slate-950/30 light:bg-slate-100/30 p-4" key={alert.id}><div className="flex items-center justify-between"><StatusBadge tone={alert.severity}>{alert.status}</StatusBadge><span className="text-[9px] text-slate-600 light:text-slate-500">{alert.observedAt}</span></div><p className="mt-3 text-xs font-semibold text-slate-200 light:text-slate-800">{alert.title}</p><p className="mt-2 text-[10px] leading-5 text-slate-500 light:text-slate-600">{alert.location} · {alert.source}</p><button className="mt-3 flex items-center gap-1 text-[10px] font-semibold text-cyan-300 light:text-cyan-700" type="button">Semak amaran <ChevronRight size={12} /></button></article>)}</div>
                </Panel>
                </>}
            </div>

            {selectedCamera && <div aria-label="Paparan penuh CCTV" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-5" role="dialog"><div className="w-full max-w-5xl overflow-hidden rounded-xl border border-slate-700 light:border-slate-300 bg-ink-900"><header className="flex items-center justify-between border-b border-slate-700 light:border-slate-300 px-4 py-3"><div><p className="text-sm font-semibold text-white light:text-slate-900">{selectedCamera.name} · Paparan penuh</p><p className="mt-1 text-[10px] text-slate-500 light:text-slate-600">SIMULASI · DSS Pro · 1080p</p></div><button aria-label="Tutup paparan" onClick={() => setSelectedCamera(null)} type="button"><X size={20} /></button></header><div className="relative aspect-video"><CctvVideo index={selectedCamera.index} name={selectedCamera.name} /></div><div className="flex flex-wrap items-center gap-3 p-4"><StatusBadge tone="normal">LIVE · DEMO</StatusBadge><button className="rounded-lg border border-slate-700 light:border-slate-300 px-3 py-2 text-[10px] font-semibold text-slate-300 light:text-slate-700" type="button">Tanda peristiwa</button><div className="ml-auto text-[10px] text-slate-500 light:text-slate-600">Latensi simulasi: 1.2s</div></div></div></div>}
        </AppShell>
    );
}

export function DronePage() {
    const fleet = [
        { name: 'MBDK Drone Alpha', status: 'Terbang', battery: 72, altitude: '120 m', signal: 'Kuat' },
        { name: 'MBDK Drone Beta', status: 'Sedia', battery: 95, altitude: '0 m', signal: 'Kuat' },
        { name: 'MBDK Drone Gamma', status: 'Mengecas', battery: 34, altitude: '0 m', signal: 'Luar talian' },
    ];

    return <AppShell subtitle="Data telemetri dan suapan simulasi Flight Hub" title="Pemantauan Operasi Dron"><div className="grid gap-4 xl:grid-cols-[320px_1fr]">
        <Panel eyebrow="Armada" title="Unit dron MBDK"><div className="divide-y divide-slate-700/50 light:divide-slate-300/50">{fleet.map((drone, index) => <button className={`w-full p-4 text-left ${index === 0 ? 'bg-cyan-500/8' : 'hover:bg-slate-800/30 light:hover:bg-slate-100/30'}`} key={drone.name} type="button"><div className="flex items-center justify-between"><span className="flex items-center gap-2 text-xs font-semibold text-slate-200 light:text-slate-800"><Drone size={15} className="text-cyan-300 light:text-cyan-700" />{drone.name}</span><StatusBadge tone={drone.status === 'Terbang' ? 'normal' : drone.status === 'Sedia' ? 'info' : 'warning'}>{drone.status}</StatusBadge></div><div className="mt-3 grid grid-cols-3 gap-2 text-[9px] text-slate-500 light:text-slate-600"><span><b className="block text-slate-300 light:text-slate-700">{drone.battery}%</b>Bateri</span><span><b className="block text-slate-300 light:text-slate-700">{drone.altitude}</b>Altitud</span><span><b className="block text-slate-300 light:text-slate-700">{drone.signal}</b>Isyarat</span></div></button>)}</div></Panel>
        <div className="grid gap-4">
            <Panel action={<StatusBadge tone="normal">1 Hz</StatusBadge>} eyebrow="Jejakan langsung" title="MBDK Drone Alpha"><MapVisual compact /><SourceFooter source="Flight Hub · telemetri simulasi" updated="sekarang" /></Panel>
            <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
                <Panel action={<StatusBadge tone="critical">Simulasi</StatusBadge>} eyebrow="Suapan video" title="Pandangan udara"><div className="soft-grid flex h-56 items-center justify-center"><div className="text-center"><Satellite className="mx-auto text-slate-600 light:text-slate-500" size={38} /><p className="mt-2 text-[10px] text-slate-600 light:text-slate-500">Video Flight Hub akan dipaparkan di sini</p></div></div></Panel>
                <Panel eyebrow="Telemetri" title="Status penerbangan"><div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">{[[BatteryCharging, 'Bateri', '72%', 'normal'], [Gauge, 'Ketinggian', '120 m', 'info'], [Navigation, 'Kelajuan', '15.5 km/j', 'info'], [Signal, 'Kawalan', 'Kuat', 'normal']].map(([Icon, label, value, tone]) => <div className="rounded-lg border border-slate-700 light:border-slate-300 bg-slate-950/40 light:bg-slate-100/40 p-3" key={label as string}><Icon size={16} className="text-cyan-300 light:text-cyan-700" /><p className="mt-3 text-lg font-semibold text-white light:text-slate-900">{value as string}</p><p className="mt-1 text-[9px] text-slate-500 light:text-slate-600">{label as string}</p><div className="mt-2"><StatusBadge tone={tone as 'normal' | 'info'}>stabil</StatusBadge></div></div>)}</div><div className="border-t border-slate-700/50 light:border-slate-300/50 px-4 py-3 text-[10px] text-slate-500 light:text-slate-600">Koordinat terakhir: 3.0449, 101.4456 · Laluan dikemas kini setiap saat</div></Panel>
            </div>
        </div>
    </div></AppShell>;
}

export function TrafficPage() {
    const [selectedRoad, setSelectedRoad] = useState<{ name: string; request: number }>();
    const roads = [
        ['Jalan Meru', 'Tiada data', 'offline'], ['Jalan Tengku Kelana', 'Tiada data', 'offline'], ['Persiaran Sultan Ibrahim', 'Tiada data', 'offline'], ['Jalan Kapar', 'Tiada data', 'offline'],
    ] as const;
    return <AppShell subtitle="Aliran trafik, lampu isyarat, jalan dan penguatkuasaan" title="Trafik & Lampu Isyarat Pintar"><div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-3">{[['Aliran kenderaan', '—', TrafficCone], ['Persimpangan aktif', '—', Zap], ['Anomali semasa', '—', AlertOctagon]].map(([label, value, Icon]) => <div className="panel flex items-center gap-4 p-4" key={label as string}><span className="rounded-xl bg-cyan-500/10 p-3 text-cyan-300 light:text-cyan-700"><Icon size={18} /></span><span><b className="block text-xl text-white light:text-slate-900">{value as string}</b><span className="text-[10px] text-slate-500 light:text-slate-600">{label as string}</span></span></div>)}</div>
        <div className="grid gap-4 xl:grid-cols-[1.4fr_.6fr]"><Panel action={<StatusBadge tone="info">API trafik belum disambung</StatusBadge>} eyebrow="Peta trafik" title="Peta jalan daerah Klang"><MapVisual focusRoad={selectedRoad?.name} focusRequest={selectedRoad?.request} /><SourceFooter source="OpenStreetMap · GeoJSON tempatan" updated="Peta asas · tanpa data trafik" /></Panel><Panel eyebrow="Status segmen" title="Jalan dipantau"><div className="divide-y divide-slate-700/50 light:divide-slate-300/50">{roads.map(([road, status, tone]) => <button className="flex w-full items-center justify-between p-4 text-left hover:bg-slate-800/30 light:hover:bg-slate-100/30" key={road} onClick={() => setSelectedRoad((previous) => ({ name: road, request: (previous?.request ?? 0) + 1 }))} type="button"><span><span className="block text-xs font-semibold text-slate-200 light:text-slate-800">{road}</span><span className="mt-1 block text-[9px] text-slate-600 light:text-slate-500">Klik untuk lihat jalan pada peta</span></span><StatusBadge tone={tone}>{status}</StatusBadge></button>)}</div></Panel></div>
        <p className="text-xs text-slate-500 light:text-slate-600">Kad modul di bawah ialah data demonstrasi; integrasi operasi belum disambungkan.</p><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[[Zap, 'Lampu Isyarat', '34 normal · 2 penyelenggaraan'], [RadioTower, 'Lampu Jalan', '1,246 aktif · 7 rosak'], [Truck, 'Tunda Kenderaan', '3 unit bertugas'], [TrafficCone, 'Kenderaan Berat', '2 amaran hari ini'], [AlertOctagon, 'Halangan Jalan', '1 insiden aktif'], [Route, 'Maklumat Warta', '18 zon dipaparkan']].map(([Icon, title, detail]) => <button className="panel flex items-center gap-4 p-4 text-left hover:border-cyan-500/30" key={title as string} type="button"><span className="rounded-lg bg-slate-800 light:bg-slate-100 p-3 text-cyan-300 light:text-cyan-700"><Icon size={17} /></span><span><span className="block text-xs font-semibold text-slate-200 light:text-slate-800">{title as string}</span><span className="mt-1 block text-[10px] text-slate-500 light:text-slate-600">{detail as string}</span></span><ChevronRight className="ml-auto text-slate-600 light:text-slate-500" size={14} /></button>)}</div>
    </div></AppShell>;
}

export function DisasterPage() {
    return <AppShell subtitle="Pengesanan awal, pengesahan operator dan penyelarasan SOP" title="Pengurusan Bencana"><div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-3">{[['Kritikal', '1', 'critical'], ['Amaran', '2', 'warning'], ['Normal', '3', 'normal']].map(([label, value, tone]) => <div className="panel p-4" key={label}><div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-300 light:text-slate-700">{label}</span><StatusBadge tone={tone as 'critical' | 'warning' | 'normal'}>{label}</StatusBadge></div><p className="mt-3 text-3xl font-bold text-white light:text-slate-900">{value}</p></div>)}</div>
        <div className="grid gap-4 xl:grid-cols-[1.25fr_.75fr]"><Panel action={<StatusBadge tone="critical">Sasaran &lt;30 saat</StatusBadge>} eyebrow="Amaran aktif" title="Insiden semasa"><div className="divide-y divide-slate-700/50 light:divide-slate-300/50">{alerts.map((alert, index) => <article className="p-4" key={alert.id}><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><Siren size={15} className={alert.severity === 'critical' ? 'text-red-400 light:text-red-700' : 'text-amber-400 light:text-amber-700'} /><p className="text-xs font-semibold text-slate-200 light:text-slate-800">{alert.title}</p></div><StatusBadge tone={alert.severity}>{alert.status}</StatusBadge></div><p className="mt-2 text-[10px] text-slate-500 light:text-slate-600">{alert.location} · {alert.observedAt}</p><p className="mt-2 text-[11px] leading-5 text-slate-400 light:text-slate-600">{alert.description}</p>{index === 0 && <div className="mt-3 flex flex-wrap gap-2"><button className="rounded-lg bg-red-600 px-3 py-2 text-[10px] font-semibold text-white" type="button">Sahkan amaran</button><button className="rounded-lg border border-slate-700 light:border-slate-300 px-3 py-2 text-[10px] font-semibold text-slate-300 light:text-slate-700" type="button">Aktifkan SOP banjir</button><button className="rounded-lg border border-slate-700 light:border-slate-300 px-3 py-2 text-[10px] font-semibold text-slate-300 light:text-slate-700" type="button">Pratonton hebahan</button></div>}</article>)}</div></Panel><Panel eyebrow="Kawasan terjejas" title="Peta zon bencana"><MapVisual compact /><div className="grid grid-cols-2 gap-2 p-3">{[[Waves, 'Paras air', '4.2 m'], [Signal, 'Sensor', '6/6 aktif']].map(([Icon, label, value]) => <div className="rounded-lg border border-slate-700 light:border-slate-300 p-3" key={label as string}><Icon className="text-cyan-300 light:text-cyan-700" size={15} /><p className="mt-2 text-sm font-semibold text-white light:text-slate-900">{value as string}</p><p className="text-[9px] text-slate-500 light:text-slate-600">{label as string}</p></div>)}</div></Panel></div>
        <Panel eyebrow="Aliran kerja" title="SOP banjir kilat · ALT-2026-001"><div className="grid gap-3 p-4 md:grid-cols-4">{['Sahkan bacaan sensor', 'Maklumkan bilik kawalan', 'Aktifkan pasukan lapangan', 'Hantar hebahan awam'].map((step, index) => <div className="rounded-lg border border-slate-700 light:border-slate-300 p-3" key={step}><div className="flex items-center gap-2">{index < 2 ? <CheckCircle2 className="text-emerald-400 light:text-emerald-700" size={16} /> : <span className="flex size-4 items-center justify-center rounded-full border border-slate-600 light:border-slate-300 text-[8px] text-slate-500 light:text-slate-600">{index + 1}</span>}<span className="text-[10px] font-semibold text-slate-300 light:text-slate-700">{step}</span></div></div>)}</div><SourceFooter source="IoT · JPS · MET · JAS" updated="8 saat lalu" /></Panel>
    </div></AppShell>;
}

export function GisPage() {
    const layers = ['CCTV', 'Trafik', 'Parkir', 'Bencana', 'Aduan', 'Aset MBDK', 'Sempadan Zon'];
    return <AppShell subtitle="Lapisan spatial GES/iMAPS dan analitik hotspot" title="Perancangan Bandar & GIS"><div className="grid gap-4 xl:grid-cols-[280px_1fr]">
        <Panel eyebrow="Lapisan peta" title="Kawalan paparan"><div className="p-3"><label className="flex items-center gap-2 rounded-lg border border-slate-700 light:border-slate-300 bg-slate-950/40 light:bg-slate-100/40 px-3 py-2"><Search size={13} className="text-slate-500 light:text-slate-600" /><input className="min-w-0 flex-1 bg-transparent text-[10px] text-white light:text-slate-900 outline-none" placeholder="Cari aset atau lokasi" /></label><div className="mt-4 flex flex-col gap-2">{layers.map((layer, index) => <label className="flex items-center justify-between rounded-lg border border-slate-700/60 light:border-slate-300/60 px-3 py-2.5 text-[11px] text-slate-300 light:text-slate-700" key={layer}><span className="flex items-center gap-2"><Layers3 size={13} className="text-cyan-300 light:text-cyan-700" />{layer}</span><input defaultChecked={index < 4} type="checkbox" /></label>)}</div></div></Panel>
        <Panel action={<StatusBadge tone="normal">7 lapisan tersedia</StatusBadge>} eyebrow="GES / iMAPS" title="Kanvas peta interaktif"><MapVisual /><div className="grid gap-2 p-3 sm:grid-cols-3">{[['Aset dipaparkan', '1,246'], ['Hotspot aktif', '8'], ['Zon pentadbiran', '24']].map(([label, value]) => <div className="rounded-lg border border-slate-700 light:border-slate-300 p-3" key={label}><p className="text-lg font-semibold text-white light:text-slate-900">{value}</p><p className="mt-1 text-[9px] text-slate-500 light:text-slate-600">{label}</p></div>)}</div><SourceFooter source="GES / iMAPS · raster + vektor" /></Panel>
    </div></AppShell>;
}

export function ParkingPage() {
    const [tab, setTab] = useState<'availability' | 'anpr'>('availability');
    return <AppShell subtitle="Ketersediaan ruang, pelanggaran parkir dan ANPR" title="Pemantauan Parkir Awam"><div className="flex flex-col gap-4">
        <div className="flex items-center gap-2"><button className={`rounded-lg px-3 py-2 text-[10px] font-semibold ${tab === 'availability' ? 'bg-blue-600 text-white' : 'border border-slate-700 light:border-slate-300 text-slate-400 light:text-slate-600'}`} onClick={() => setTab('availability')} type="button">Ketersediaan parkir</button><button className={`rounded-lg px-3 py-2 text-[10px] font-semibold ${tab === 'anpr' ? 'bg-blue-600 text-white' : 'border border-slate-700 light:border-slate-300 text-slate-400 light:text-slate-600'}`} onClick={() => setTab('anpr')} type="button">ANPR · Pengecaman plat</button></div>
        {tab === 'availability' ? <><div className="grid gap-3 sm:grid-cols-4">{[['Purata penggunaan', '70%'], ['Jumlah petak', '830'], ['Tersedia', '253'], ['Hampir penuh', '1 zon']].map(([label, value], index) => <div className="panel p-4" key={label}><p className="text-[10px] text-slate-500 light:text-slate-600">{label}</p><p className={`mt-2 text-2xl font-semibold ${index === 2 ? 'text-emerald-400 light:text-emerald-700' : index === 3 ? 'text-red-400 light:text-red-700' : 'text-white'}`}>{value}</p></div>)}</div><div className="grid gap-4 xl:grid-cols-[1fr_.55fr]"><Panel eyebrow="Zon parkir" title="Ketersediaan semasa"><div className="grid gap-3 p-3 sm:grid-cols-2">{parkingZones.map((zone) => { const used = zone.capacity - zone.available; const percentage = Math.round((used / zone.capacity) * 100); return <article className="rounded-lg border border-slate-700 light:border-slate-300 p-4" key={zone.name}><div className="flex justify-between gap-3"><p className="text-xs font-semibold text-slate-200 light:text-slate-800">{zone.name}</p><StatusBadge tone={percentage > 80 ? 'critical' : percentage > 55 ? 'warning' : 'normal'}>{zone.status}</StatusBadge></div><div className="mt-4 h-1.5 rounded-full bg-slate-800 light:bg-slate-100"><div className={`h-1.5 rounded-full ${percentage > 80 ? 'bg-red-400' : percentage > 55 ? 'bg-amber-400' : 'bg-emerald-400'}`} style={{ width: `${percentage}%` }} /></div><div className="mt-2 flex justify-between text-[9px] text-slate-500 light:text-slate-600"><span>{zone.available} tersedia</span><span>{percentage}% digunakan</span></div></article>; })}</div></Panel><Panel eyebrow="Lokasi terpilih" title="Paparan petak"><div className="soft-grid flex h-full min-h-72 items-center justify-center"><div className="text-center"><CircleParking className="mx-auto text-slate-600 light:text-slate-500" size={50} /><p className="mt-3 text-[10px] text-slate-600 light:text-slate-500">Pilih zon untuk melihat susun atur petak</p></div></div></Panel></div></> : <Panel action={<StatusBadge tone="warning">Sasaran ketepatan &gt;95%</StatusBadge>} eyebrow="ANPR" title="Log pengecaman nombor plat"><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-[10px]"><thead className="border-b border-slate-700 light:border-slate-300 text-slate-500 light:text-slate-600"><tr>{['Plat', 'Jenis', 'Kamera', 'Lokasi', 'Masa', 'Keyakinan', 'Arah', 'Status'].map((head) => <th className="px-4 py-3 font-semibold" key={head}>{head}</th>)}</tr></thead><tbody className="divide-y divide-slate-700/40 light:divide-slate-300/40">{[['BKL 4321', 'Kereta', 'CAM-003', 'Jalan Meru', '06:33:20', '97%', 'Masuk', 'Semak imej'], ['BDB 8889', 'SUV', 'CAM-003', 'Bulatan Kota', '06:31:05', '95%', 'Keluar', 'Disahkan'], ['WXA 1234', 'Motosikal', 'CAM-004', 'Jalan Tengku Kelana', '06:28:17', '81%', 'Masuk', 'Perlu semakan'], ['BCT 5566', 'Lori', 'CAM-009', 'Jalan Meru', '06:22:48', '99%', 'Masuk', 'Hantar eKompaun']].map((row) => <tr className="hover:bg-slate-800/30 light:hover:bg-slate-100/30" key={row[0]}>{row.map((cell, index) => <td className={`px-4 py-3 ${index === 0 ? 'font-bold text-white' : 'text-slate-400 light:text-slate-600'}`} key={`${row[0]}-${index}`}>{cell}</td>)}</tr>)}</tbody></table></div><SourceFooter source="ANPR · data sintetik" /></Panel>}
    </div></AppShell>;
}
