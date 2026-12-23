import { Link } from 'react-router-dom';
import { ArrowRight, Banknote, CalendarDays, Landmark, ShieldCheck, ClipboardList, CreditCard, MapPinned, ParkingCircle } from 'lucide-react';
import { KlangMapPreview } from '../components/KlangMapPreview';
import { PublicPopulationCards } from '../components/PublicPopulationCards';
import { PublicServiceDirectory } from '../components/PublicServiceDirectory';
import { SmartCityCatalog } from '../components/SmartCityCatalog';
import { HardcodedIndicator } from '../components/ui';
import { quickLinks } from '../data/quickLinks';

const crestUrl = `${import.meta.env.BASE_URL}logo.mbdk.png`;

const services = [
    { label: 'Bayaran MBDK', detail: 'Cukai & kompaun', icon: CreditCard, tone: 'text-emerald-700 bg-emerald-50' },
    { label: 'Smart Parking', detail: 'Bayaran letak kereta', icon: ParkingCircle, tone: 'text-violet-700 bg-violet-50' },
    { label: 'Smart Booking', detail: 'Tempahan dewan', icon: CalendarDays, tone: 'text-amber-700 bg-amber-50' },
    { label: 'GES · iMAPS', detail: 'Portal geospatial', icon: MapPinned, tone: 'text-blue-700 bg-blue-50' },
    { label: 'Tender & Borang', detail: 'Sebutharga dan borang', icon: ClipboardList, tone: 'text-fuchsia-700 bg-fuchsia-50' },
];

export function PublicPortal() {
    return (
        <div className="public-surface min-h-screen">
            <a className="sr-only z-50 rounded-lg bg-civic-700 p-3 text-sm font-semibold text-white focus:not-sr-only focus:absolute focus:left-4 focus:top-4" href="#hebahan">Langkau ke hebahan</a>
            <header className="border-b-4 border-civic-700 bg-white">
                <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3">
                    <div className="flex items-center gap-3">
                        <img alt="Jata MBDK" className="h-12 w-10 object-contain" src={crestUrl} />
                        <div><p className="text-xs font-bold text-slate-900">Majlis Bandaraya Diraja Klang</p><p className="text-[10px] text-slate-500">Portal Bandar Pintar · Maklumat untuk warga Klang</p></div>
                    </div>
                    <Link className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:border-civic-700 hover:text-civic-700" to="/login">
                        <ShieldCheck size={15} /> Log Masuk Kakitangan
                    </Link>
                </div>
                <nav aria-label="Navigasi utama awam" className="border-t border-slate-100">
                    <div className="mx-auto flex max-w-7xl flex-wrap gap-x-6 px-5 text-xs font-semibold text-slate-600 sm:text-sm">
                        <a className="py-3 hover:text-civic-700" href="#hebahan">Hebahan</a>
                        <a className="py-3 hover:text-civic-700" href="#services">Perkhidmatan</a>
                        <a className="py-3 hover:text-civic-700" href="#bandar-pintar">Bandar Pintar</a>
                        <Link className="py-3 hover:text-civic-700" to="/peta-interaktif">Peta & pemantauan</Link>
                    </div>
                </nav>
            </header>

            <main>
                <section className="border-b border-amber-100 bg-[#fffaf0]">
                    <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-center lg:py-24">
                        <div>
                            <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-white px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-800"><Landmark size={12} /> Bandar Diraja sejak 2024 <HardcodedIndicator label="Maklumat rujukan statik" /></span>
                            <h1 className="mt-6 max-w-2xl text-4xl font-black leading-[1.05] tracking-[-0.04em] text-slate-900 md:text-5xl xl:text-6xl">Selamat Datang ke <span className="text-civic-700">Bandaraya Diraja Klang</span></h1>
                            <p className="mt-5 max-w-2xl text-sm leading-7 text-slate-600 md:text-base">Portal maklumat dan perkhidmatan digital untuk warga Klang — pantau keadaan bandar secara masa nyata, akses e-perkhidmatan, dan dapatkan hebahan rasmi Majlis.</p>
                            <div className="mt-7 flex flex-wrap gap-3">
                                <a className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-700 hover:border-civic-700" href="https://go.mbdk.gov.my/"><Banknote size={15} /> Bayaran Online</a>
                                <a className="flex items-center gap-2 px-3 py-3 text-xs font-semibold text-civic-700" href="#hebahan">Lihat hebahan <ArrowRight aria-hidden="true" size={14} /></a>
                                <Link className="flex items-center gap-2 px-3 py-3 text-xs font-semibold text-civic-700" to="/peta-interaktif">Pemantauan Awam <ArrowRight size={14} /></Link>
                            </div>
                            <PublicPopulationCards />
                        </div>
                        <figure className="w-full max-w-xl">
                            <Link aria-labelledby="klang-map-preview-title" className="group block overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm hover:border-civic-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-civic-700" to="/peta-interaktif">
                                <KlangMapPreview />
                                <span className="flex items-center justify-between gap-3 px-4 py-3 text-sm font-bold text-civic-700 group-hover:bg-red-50 group-active:bg-red-100">
                                    <span className="flex items-center gap-2"><HardcodedIndicator label="Pratonton peta statik" /><span id="klang-map-preview-title">Peta Interaktif Klang</span></span>
                                    <ArrowRight size={18} aria-hidden="true" />
                                </span>
                            </Link>
                            <figcaption className="mt-2 text-[11px] leading-5 text-slate-600">
                                <p>Lampu isyarat, kamera banjir dan IPU dalam satu peta.</p>
                                <a className="underline" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
                            </figcaption>
                        </figure>
                    </div>
                </section>

                <section className="border-b border-slate-200 bg-white" id="bandar-pintar">
                    <div className="mx-auto max-w-7xl scroll-mt-6 px-5 py-12 md:py-16"><SmartCityCatalog /></div>
                </section>

                <PublicServiceDirectory />

                <section className="mx-auto max-w-7xl px-5 py-12 md:py-16" aria-labelledby="public-quick-links-title">
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-700">Portal & agensi</p>
                    <h2 className="mt-2 text-2xl font-bold text-slate-900" id="public-quick-links-title">Pautan Perkhidmatan Bandar</h2>
                    <p className="mt-2 text-sm text-slate-500">Akses portal MBDK dan agensi berkaitan.</p>
                    <nav aria-label="Pautan perkhidmatan bandar awam" className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {quickLinks.map(({ label, href, logo }) => <a className="group flex min-h-20 items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-800 shadow-sm hover:border-civic-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-civic-700" href={href} key={href} target="_blank" rel="noopener noreferrer">
                            <span className="flex h-11 w-12 shrink-0 items-center justify-center rounded border border-slate-100 bg-white p-1"><img alt="" className="size-full object-contain" src={`${import.meta.env.BASE_URL}${logo}`} /></span>
                            <span className="min-w-0 flex-1">{label}<span className="sr-only"> (tab baharu)</span></span><ArrowRight className="shrink-0 text-slate-400 group-hover:text-civic-700" size={16} aria-hidden="true" />
                        </a>)}
                    </nav>
                </section>

                <section className="mx-auto max-w-7xl scroll-mt-6 px-5 py-16" id="services">
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-700">E-Perkhidmatan</p>
                    <h2 className="mt-2 text-2xl font-bold text-slate-900">Urusan dalam talian</h2>
                    <p className="mt-2 text-sm text-slate-500">Perkhidmatan digital rasmi MBDK untuk warga Klang.</p>
                    <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {services.map(({ label, detail, icon: Icon, tone }) => (
                            <a href={label === 'GES · iMAPS' ? 'https://gesweb.mpklang.gov.my/mpk/' : 'https://www.mbdk.gov.my/ms/e-perkhidmatan'} className="group flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-transform hover:-translate-y-0.5 hover:border-amber-300" key={label}>
                                <span className={`rounded-lg p-2.5 ${tone}`}><Icon size={18} /></span>
                                <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-800">{label}</span><span className="mt-1 block text-[11px] text-slate-500">{detail}</span></span>
                                <ArrowRight className="text-slate-300 group-hover:text-civic-700" size={16} />
                            </a>
                        ))}
                    </div>
                </section>

            </main>
            <footer className="border-t border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-[11px] text-slate-500"><span>© 2026 Majlis Bandaraya Diraja Klang</span></div></footer>
        </div>
    );
}
