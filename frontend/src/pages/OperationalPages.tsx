import { GisMap } from '../components/GisMap';
import { PortalFormPanel } from '../components/PortalFormPanel';
import { EisPanel } from '../components/EisPanel';
import { isDemoAuth } from '../auth';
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
    Zap,
} from 'lucide-react';
import { LocalCctvPanel } from '../components/LocalCctvPanel';
import { AppShell } from '../components/AppShell';
import { AirQualityPanel, FloodCamerasPanel, GisCatalogPanel, KlangWeatherPanel, TrafficStatusPanel } from '../components/DashboardSources';
import { MapVisual } from '../components/MapVisual';
import { DemoDataNotice, HardcodedIndicator, Panel, SourceFooter, StatusBadge } from '../components/ui';
import { alerts, parkingZones } from '../data/mock';
import { ParkingWartaPanel } from '../components/ParkingWartaPanel';

export function CctvPage() {
    return (
        <AppShell subtitle="Integrasi DSS Pro dan CCTV SUK Selangor" title="Pemantauan CCTV & Amaran AI">
            <LocalCctvPanel />
        </AppShell>
    );
}

export function DronePage() {
    const fleet = [
        { name: 'MBDK Drone Alpha', status: 'Terbang', battery: 72, altitude: '120 m', signal: 'Kuat' },
        { name: 'MBDK Drone Beta', status: 'Sedia', battery: 95, altitude: '0 m', signal: 'Kuat' },
        { name: 'MBDK Drone Gamma', status: 'Mengecas', battery: 34, altitude: '0 m', signal: 'Luar talian' },
    ];

    return <AppShell subtitle="Jadual penerbangan dan pelan misi Flight Hub" title="Pemantauan Operasi Dron"><div className="grid gap-4 xl:grid-cols-[320px_1fr]">
        <div className="grid gap-4 xl:col-span-2">
            {!isDemoAuth && <Panel hardcoded title="Jadual penerbangan Flight Hub"><p className="p-4 text-sm">Menunggu sambungan API Flight Hub untuk jadual penerbangan, pelan misi dan acara.</p></Panel>}
            <DemoDataNotice />
        </div>
        <Panel eyebrow="Armada" hardcoded title="Unit dron MBDK"><div className="divide-y divide-slate-700/50 light:divide-slate-300/50">{fleet.map((drone, index) => <button className={`w-full p-4 text-left ${index === 0 ? 'bg-cyan-500/8' : 'hover:bg-slate-800/30 light:hover:bg-slate-100/30'}`} key={drone.name} type="button"><div className="flex items-center justify-between"><span className="flex items-center gap-2 text-xs font-semibold text-slate-200 light:text-slate-800"><HardcodedIndicator /><Drone size={15} className="text-cyan-300 light:text-cyan-700" />{drone.name}</span><StatusBadge tone={drone.status === 'Terbang' ? 'normal' : drone.status === 'Sedia' ? 'info' : 'warning'}>{drone.status}</StatusBadge></div><div className="mt-3 grid grid-cols-3 gap-2 text-[9px] text-slate-500 light:text-slate-600"><span><b className="block text-slate-300 light:text-slate-700">{drone.battery}%</b>Bateri</span><span><b className="block text-slate-300 light:text-slate-700">{drone.altitude}</b>Altitud</span><span><b className="block text-slate-300 light:text-slate-700">{drone.signal}</b>Isyarat</span></div></button>)}</div></Panel>
        <div className="grid gap-4">
            <Panel action={<StatusBadge tone="normal">1 Hz</StatusBadge>} eyebrow="Contoh jejak penerbangan" hardcoded title="MBDK Drone Alpha"><MapVisual compact /><SourceFooter source="Contoh telemetri Flight Hub" updated="Data statik" /></Panel>
            <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
                <Panel action={<StatusBadge tone="critical">Simulasi</StatusBadge>} eyebrow="Suapan video" hardcoded title="Pandangan udara"><div className="soft-grid flex h-56 items-center justify-center"><div className="text-center"><Satellite className="mx-auto text-slate-600 light:text-slate-500" size={38} /><p className="mt-2 text-[10px] text-slate-600 light:text-slate-500">Video Flight Hub akan dipaparkan di sini</p></div></div></Panel>
                <Panel eyebrow="Telemetri" hardcoded title="Status penerbangan"><div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">{[[BatteryCharging, 'Bateri', '72%', 'normal'], [Gauge, 'Ketinggian', '120 m', 'info'], [Navigation, 'Kelajuan', '15.5 km/j', 'info'], [Signal, 'Kawalan', 'Kuat', 'normal']].map(([Icon, label, value, tone]) => <div className="rounded-lg border border-slate-700 light:border-slate-300 bg-slate-950/40 light:bg-slate-100/40 p-3" key={label as string}><div className="flex items-center justify-between gap-1"><Icon size={16} className="text-cyan-300 light:text-cyan-700" /><HardcodedIndicator /></div><p className="mt-3 text-lg font-semibold text-white light:text-slate-900">{value as string}</p><p className="mt-1 text-[9px] text-slate-500 light:text-slate-600">{label as string}</p><div className="mt-2"><StatusBadge tone={tone as 'normal' | 'info'}>stabil</StatusBadge></div></div>)}</div><div className="border-t border-slate-700/50 light:border-slate-300/50 px-4 py-3 text-[10px] text-slate-500 light:text-slate-600">Contoh koordinat: 3.0449, 101.4456</div></Panel>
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
        <Panel hardcoded title="Lampu jalan SB Lighting"><p className="p-4 text-sm">Menunggu API lokasi lampu jalan, status hidup atau padam, kerosakan dan penggunaan kuasa.</p></Panel>
        <TrafficStatusPanel detailed />
        {isDemoAuth && <>
        <div className="grid gap-3 sm:grid-cols-3">{[['Aliran kenderaan', '—', TrafficCone], ['Persimpangan aktif', '—', Zap], ['Anomali semasa', '—', AlertOctagon]].map(([label, value, Icon]) => <div className="panel flex items-center gap-4 p-4" key={label as string}><span className="rounded-xl bg-cyan-500/10 p-3 text-cyan-300 light:text-cyan-700"><Icon size={18} /></span><HardcodedIndicator /><span><b className="block text-xl text-white light:text-slate-900">{value as string}</b><span className="text-[10px] text-slate-500 light:text-slate-600">{label as string}</span></span></div>)}</div>
        </>}
        <div className="grid gap-4 xl:grid-cols-[1.4fr_.6fr]"><Panel action={<StatusBadge tone="info">Peta asas</StatusBadge>} eyebrow="Peta trafik" title="Peta jalan daerah Klang"><MapVisual focusRoad={selectedRoad?.name} focusRequest={selectedRoad?.request} /><SourceFooter source="OpenStreetMap · GeoJSON tempatan" updated="Peta asas · tanpa data trafik" /></Panel><Panel eyebrow="Status segmen" hardcoded title="Jalan dipantau"><div className="divide-y divide-slate-700/50 light:divide-slate-300/50">{roads.map(([road, status, tone]) => <button className="flex w-full items-center justify-between p-4 text-left hover:bg-slate-800/30 light:hover:bg-slate-100/30" key={road} onClick={() => setSelectedRoad((previous) => ({ name: road, request: (previous?.request ?? 0) + 1 }))} type="button"><span><span className="flex items-center gap-2 text-xs font-semibold text-slate-200 light:text-slate-800"><HardcodedIndicator />{road}</span><span className="mt-1 block text-[9px] text-slate-600 light:text-slate-500">Klik untuk lihat jalan pada peta</span></span><StatusBadge tone={tone}>{status}</StatusBadge></button>)}</div></Panel></div>
        {isDemoAuth && <>
        <p className="text-xs text-slate-500 light:text-slate-600">Kad modul di bawah menggunakan data demonstrasi.</p><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[[Zap, 'Lampu Isyarat', '34 normal · 2 penyelenggaraan'], [RadioTower, 'Lampu Jalan', '1,246 aktif · 7 rosak'], [Truck, 'Tunda Kenderaan', '3 unit bertugas'], [TrafficCone, 'Kenderaan Berat', '2 amaran hari ini'], [AlertOctagon, 'Halangan Jalan', '1 insiden aktif'], [Route, 'Maklumat Warta', '18 zon dipaparkan']].map(([Icon, title, detail]) => <button className="panel flex items-center gap-4 p-4 text-left hover:border-cyan-500/30" key={title as string} type="button"><span className="rounded-lg bg-slate-800 light:bg-slate-100 p-3 text-cyan-300 light:text-cyan-700"><Icon size={17} /></span><span><span className="block text-xs font-semibold text-slate-200 light:text-slate-800">{title as string}</span><span className="mt-1 block text-[10px] text-slate-500 light:text-slate-600">{detail as string}</span></span><span className="ml-auto flex shrink-0 items-center gap-1"><HardcodedIndicator /><ChevronRight className="text-slate-600 light:text-slate-500" size={14} /></span></button>)}</div>
        </>}
    </div></AppShell>;
}

export function DisasterPage() {
    return <AppShell subtitle="Pengesanan awal, pengesahan operator dan penyelarasan SOP" title="Pengurusan Bencana"><div className="flex flex-col gap-4">
        <div className="grid items-start gap-4 xl:grid-cols-[1.6fr_.8fr]">
            <KlangWeatherPanel />
            <div className="grid gap-4">
                <AirQualityPanel />
                <FloodCamerasPanel />
            </div>
        </div>
        {isDemoAuth && <>
        <div className="grid gap-3 sm:grid-cols-3">{[['Kritikal', '1', 'critical'], ['Amaran', '2', 'warning'], ['Normal', '3', 'normal']].map(([label, value, tone]) => <div className="panel p-4" key={label}><div className="flex items-center justify-between"><span className="flex items-center gap-2 text-xs font-semibold text-slate-300 light:text-slate-700"><HardcodedIndicator />{label}</span><StatusBadge tone={tone as 'critical' | 'warning' | 'normal'}>{label}</StatusBadge></div><p className="mt-3 text-3xl font-bold text-white light:text-slate-900">{value}</p></div>)}</div>
        <div className="grid gap-4 xl:grid-cols-[1.25fr_.75fr]"><Panel action={<StatusBadge tone="critical">Sasaran &lt;30 saat</StatusBadge>} eyebrow="Simulasi" hardcoded title="Contoh insiden"><div className="divide-y divide-slate-700/50 light:divide-slate-300/50">{alerts.map((alert, index) => <article className="p-4" key={alert.id}><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><HardcodedIndicator /><Siren size={15} className={alert.severity === 'critical' ? 'text-red-400 light:text-red-700' : 'text-amber-400 light:text-amber-700'} /><p className="text-xs font-semibold text-slate-200 light:text-slate-800">{alert.title}</p></div><StatusBadge tone={alert.severity}>{alert.status}</StatusBadge></div><p className="mt-2 text-[10px] text-slate-500 light:text-slate-600">{alert.location} · {alert.observedAt}</p><p className="mt-2 text-[11px] leading-5 text-slate-400 light:text-slate-600">{alert.description}</p>{index === 0 && <div className="mt-3 flex flex-wrap gap-2"><button className="rounded-lg bg-red-600 px-3 py-2 text-[10px] font-semibold text-white" type="button">Sahkan amaran</button><button className="rounded-lg border border-slate-700 light:border-slate-300 px-3 py-2 text-[10px] font-semibold text-slate-300 light:text-slate-700" type="button">Aktifkan SOP banjir</button><button className="rounded-lg border border-slate-700 light:border-slate-300 px-3 py-2 text-[10px] font-semibold text-slate-300 light:text-slate-700" type="button">Pratonton hebahan</button></div>}</article>)}</div></Panel><Panel eyebrow="Kawasan terjejas" hardcoded title="Peta zon bencana"><MapVisual compact /><div className="grid grid-cols-2 gap-2 p-3">{[[Waves, 'Paras air', '4.2 m'], [Signal, 'Sensor', '6/6 aktif']].map(([Icon, label, value]) => <div className="rounded-lg border border-slate-700 light:border-slate-300 p-3" key={label as string}><div className="flex items-center justify-between gap-1"><Icon className="text-cyan-300 light:text-cyan-700" size={15} /><HardcodedIndicator /></div><p className="mt-2 text-sm font-semibold text-white light:text-slate-900">{value as string}</p><p className="text-[9px] text-slate-500 light:text-slate-600">{label as string}</p></div>)}</div></Panel></div>
        <Panel eyebrow="Aliran kerja" hardcoded title="SOP banjir kilat · ALT-2026-001"><div className="grid gap-3 p-4 md:grid-cols-4">{['Sahkan bacaan sensor', 'Maklumkan bilik kawalan', 'Aktifkan pasukan lapangan', 'Hantar hebahan awam'].map((step, index) => <div className="rounded-lg border border-slate-700 light:border-slate-300 p-3" key={step}><div className="flex items-center gap-2"><HardcodedIndicator />{index < 2 ? <CheckCircle2 className="text-emerald-400 light:text-emerald-700" size={16} /> : <span className="flex size-4 items-center justify-center rounded-full border border-slate-600 light:border-slate-300 text-[8px] text-slate-500 light:text-slate-600">{index + 1}</span>}<span className="text-[10px] font-semibold text-slate-300 light:text-slate-700">{step}</span></div></div>)}</div><SourceFooter source="Data simulasi" updated="Contoh aliran kerja" /></Panel>
        </>}
    </div></AppShell>;
}

export function GisPage() {
    const layers = ['CCTV', 'Trafik', 'Parkir', 'Bencana', 'Aduan', 'Aset MBDK', 'Sempadan Zon'];
    return <AppShell subtitle="Lapisan spatial GES/iMAPS dan analitik hotspot" title="Perancangan Bandar & GIS"><div className="grid gap-4 xl:grid-cols-[280px_1fr]">
        <div className="xl:col-span-2"><GisCatalogPanel /></div>
        {!isDemoAuth && <Panel className="xl:col-span-2" title="Peta GIS MBDK"><GisMap /></Panel>}
        {isDemoAuth && <>
        <Panel eyebrow="Lapisan peta" hardcoded title="Kawalan paparan"><div className="p-3"><label className="flex items-center gap-2 rounded-lg border border-slate-700 light:border-slate-300 bg-slate-950/40 light:bg-slate-100/40 px-3 py-2"><Search size={13} className="text-slate-500 light:text-slate-600" /><input className="min-w-0 flex-1 bg-transparent text-[10px] text-white light:text-slate-900 outline-none" placeholder="Cari aset atau lokasi" /></label><div className="mt-4 flex flex-col gap-2">{layers.map((layer, index) => <label className="flex items-center justify-between rounded-lg border border-slate-700/60 light:border-slate-300/60 px-3 py-2.5 text-[11px] text-slate-300 light:text-slate-700" key={layer}><span className="flex items-center gap-2"><Layers3 size={13} className="text-cyan-300 light:text-cyan-700" />{layer}</span><input defaultChecked={index < 4} type="checkbox" /></label>)}</div></div></Panel>
        <Panel action={<StatusBadge tone="info">Simulasi</StatusBadge>} eyebrow="Peta asas" hardcoded title="Kanvas peta interaktif"><MapVisual /><div className="grid gap-2 p-3 sm:grid-cols-3">{[['Aset dipaparkan', '1,246'], ['Hotspot aktif', '8'], ['Zon pentadbiran', '24']].map(([label, value]) => <div className="rounded-lg border border-slate-700 light:border-slate-300 p-3" key={label}><div className="flex items-center justify-between gap-1"><p className="text-lg font-semibold text-white light:text-slate-900">{value}</p><HardcodedIndicator /></div><p className="mt-1 text-[9px] text-slate-500 light:text-slate-600">{label}</p></div>)}</div><SourceFooter source="OpenStreetMap · GeoJSON tempatan" updated="Peta asas · tanpa lapisan MBDK" /></Panel>
        </>}
    </div></AppShell>;
}

export function ParkingPage() {
    const [tab, setTab] = useState<'availability' | 'anpr'>('availability');
    return <AppShell subtitle="Ketersediaan ruang, pelanggaran parkir dan ANPR" title="Pemantauan Parkir Awam"><div className="flex flex-col gap-4">
        {!isDemoAuth && <ParkingWartaPanel />}
        {!isDemoAuth && <EisPanel parking />}
        {!isDemoAuth && <PortalFormPanel parking />}
        <DemoDataNotice />
        <div className="flex items-center gap-2"><button className={`rounded-lg px-3 py-2 text-[10px] font-semibold ${tab === 'availability' ? 'bg-blue-600 text-white' : 'border border-slate-700 light:border-slate-300 text-slate-400 light:text-slate-600'}`} onClick={() => setTab('availability')} type="button">Ketersediaan parkir</button><button className={`rounded-lg px-3 py-2 text-[10px] font-semibold ${tab === 'anpr' ? 'bg-blue-600 text-white' : 'border border-slate-700 light:border-slate-300 text-slate-400 light:text-slate-600'}`} onClick={() => setTab('anpr')} type="button">ANPR · Pengecaman plat</button></div>
        {tab === 'availability' ? <><div className="grid gap-3 sm:grid-cols-4">{[['Purata penggunaan', '70%'], ['Jumlah petak', '830'], ['Tersedia', '253'], ['Hampir penuh', '1 zon']].map(([label, value], index) => <div className="panel p-4" key={label}><div className="flex items-center justify-between gap-1"><p className="text-[10px] text-slate-500 light:text-slate-600">{label}</p><HardcodedIndicator /></div><p className={`mt-2 text-2xl font-semibold ${index === 2 ? 'text-emerald-400 light:text-emerald-700' : index === 3 ? 'text-red-400 light:text-red-700' : 'text-white'}`}>{value}</p></div>)}</div><div className="grid gap-4 xl:grid-cols-[1fr_.55fr]"><Panel eyebrow="Zon parkir" hardcoded title="Contoh ketersediaan"><div className="grid gap-3 p-3 sm:grid-cols-2">{parkingZones.map((zone) => { const used = zone.capacity - zone.available; const percentage = Math.round((used / zone.capacity) * 100); return <article className="rounded-lg border border-slate-700 light:border-slate-300 p-4" key={zone.name}><div className="flex justify-between gap-3"><p className="flex items-start gap-2 text-xs font-semibold text-slate-200 light:text-slate-800"><HardcodedIndicator />{zone.name}</p><StatusBadge tone={percentage > 80 ? 'critical' : percentage > 55 ? 'warning' : 'normal'}>{zone.status}</StatusBadge></div><div className="mt-4 h-1.5 rounded-full bg-slate-800 light:bg-slate-100"><div className={`h-1.5 rounded-full ${percentage > 80 ? 'bg-red-400' : percentage > 55 ? 'bg-amber-400' : 'bg-emerald-400'}`} style={{ width: `${percentage}%` }} /></div><div className="mt-2 flex justify-between text-[9px] text-slate-500 light:text-slate-600"><span>{zone.available} tersedia</span><span>{percentage}% digunakan</span></div></article>; })}</div></Panel><Panel eyebrow="Lokasi terpilih" hardcoded title="Paparan petak"><div className="soft-grid flex h-full min-h-72 items-center justify-center"><div className="text-center"><CircleParking className="mx-auto text-slate-600 light:text-slate-500" size={50} /><p className="mt-3 text-[10px] text-slate-600 light:text-slate-500">Pilih zon untuk melihat susun atur petak</p></div></div></Panel></div></> : <Panel action={<StatusBadge tone="warning">Sasaran ketepatan &gt;95%</StatusBadge>} eyebrow="ANPR" hardcoded title="Log pengecaman nombor plat"><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-[10px]"><thead className="border-b border-slate-700 light:border-slate-300 text-slate-500 light:text-slate-600"><tr>{['Plat', 'Jenis', 'Kamera', 'Lokasi', 'Masa', 'Keyakinan', 'Arah', 'Status'].map((head) => <th className="px-4 py-3 font-semibold" key={head}>{head}</th>)}</tr></thead><tbody className="divide-y divide-slate-700/40 light:divide-slate-300/40">{[['BKL 4321', 'Kereta', 'CAM-003', 'Jalan Meru', '06:33:20', '97%', 'Masuk', 'Semak imej'], ['BDB 8889', 'SUV', 'CAM-003', 'Bulatan Kota', '06:31:05', '95%', 'Keluar', 'Disahkan'], ['WXA 1234', 'Motosikal', 'CAM-004', 'Jalan Tengku Kelana', '06:28:17', '81%', 'Masuk', 'Perlu semakan'], ['BCT 5566', 'Lori', 'CAM-009', 'Jalan Meru', '06:22:48', '99%', 'Masuk', 'Hantar eKompaun']].map((row) => <tr className="hover:bg-slate-800/30 light:hover:bg-slate-100/30" key={row[0]}>{row.map((cell, index) => <td className={`px-4 py-3 ${index === 0 ? 'font-bold text-white' : 'text-slate-400 light:text-slate-600'}`} key={`${row[0]}-${index}`}>{cell}</td>)}</tr>)}</tbody></table></div><SourceFooter source="ANPR · data sintetik" updated="Data statik" /></Panel>}
    </div></AppShell>;
}
