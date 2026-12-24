import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Banknote, CalendarDays, Landmark, ShieldCheck, ClipboardList, CreditCard, MapPinned, ParkingCircle } from 'lucide-react';
import { KlangMapPreview } from '../components/KlangMapPreview';
import { PublicPopulationCards } from '../components/PublicPopulationCards';
import { PublicServiceDirectory } from '../components/PublicServiceDirectory';
import { SmartCityCatalog } from '../components/SmartCityCatalog';
import { HardcodedIndicator } from '../components/ui';
import { quickLinks } from '../data/quickLinks';

const crestUrl = `${import.meta.env.BASE_URL}logo.mbdk.png`;

const supportingTone = 'bg-[#e2f0ee] text-river-900 hover:bg-river-700 hover:text-white';

const services = [
    { label: 'Bayaran MBDK', detail: 'Cukai & kompaun', icon: CreditCard, tone: 'bg-civic-700 text-white col-span-2' },
    { label: 'Smart Parking', detail: 'Bayaran letak kereta', icon: ParkingCircle, tone: supportingTone },
    { label: 'Smart Booking', detail: 'Tempahan dewan', icon: CalendarDays, tone: supportingTone },
    { label: 'GES · iMAPS', detail: 'Portal geospatial', icon: MapPinned, tone: supportingTone },
    { label: 'Tender & Borang', detail: 'Sebutharga dan borang', icon: ClipboardList, tone: supportingTone },
];

export function PublicPortal() {
    return (
        <div className="public-portal public-surface min-h-screen">
            <a className="sr-only z-50 rounded-lg bg-civic-700 p-3 text-sm font-semibold text-white focus:not-sr-only focus:absolute focus:left-4 focus:top-4" href="#hebahan">Langkau ke hebahan</a>
            <header className="bg-white">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 px-5 lg:flex-nowrap">
                    <div className="flex min-w-0 flex-1 items-center gap-3 py-3 lg:flex-none">
                        <img alt="Jata MBDK" className="h-12 w-10 shrink-0 object-contain" src={crestUrl} />
                        <div><p className="text-xs font-bold leading-4 text-slate-900 min-[360px]:text-sm min-[360px]:leading-5">Majlis Bandaraya Diraja Klang</p><p className="hidden text-xs text-slate-600 sm:block lg:hidden xl:block">Portal Bandar Pintar · Maklumat untuk warga Klang</p></div>
                    </div>
                    <nav aria-label="Navigasi utama awam" className="order-last w-full border-t border-slate-200 lg:order-none lg:ml-auto lg:w-auto lg:border-0">
                        <div className="flex flex-wrap justify-between gap-x-3 text-xs font-semibold text-slate-700 sm:justify-start sm:gap-x-6 sm:text-sm lg:flex-nowrap lg:gap-x-5 lg:whitespace-nowrap xl:gap-x-6">
                            <a className="py-3.5 hover:text-civic-700" href="#services">Perkhidmatan</a>
                            <a className="py-3.5 hover:text-civic-700" href="#bandar-pintar">Bandar Pintar</a>
                            <a className="py-3.5 hover:text-civic-700" href="#hebahan">Hebahan</a>
                            <Link className="py-3.5 hover:text-civic-700" to="/peta-interaktif">Peta<span className="max-sm:sr-only"> & pemantauan</span></Link>
                        </div>
                    </nav>
                    <Link className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-civic-700 hover:text-civic-700" to="/login">
                        <ShieldCheck aria-hidden="true" size={15} /> <span className="max-sm:max-w-20">Log Masuk Kakitangan</span>
                    </Link>
                </div>
            </header>

            <main>
                <section className="portal-hero portal-on-dark relative overflow-hidden text-white">
                    <div className="mx-auto max-w-7xl px-5 pb-8 pt-8 md:pt-12 lg:flex lg:min-h-[36rem] min-[120rem]:min-h-[44rem] lg:items-center lg:py-14">
                        <div className="lg:w-[48%]">
                            <span className="inline-flex items-center gap-2 text-sm font-semibold text-diraja-300"><Landmark aria-hidden="true" size={16} /> Bandar Diraja sejak 2024 <HardcodedIndicator label="Maklumat rujukan statik" /></span>
                            <h1 className="mt-4 text-[2.6rem] font-extrabold leading-[1.04] tracking-[-0.03em] sm:text-6xl xl:text-7xl"><span className="mb-2 block text-2xl font-medium tracking-tight sm:text-3xl">Selamat Datang ke </span>Bandaraya <span className="whitespace-nowrap text-diraja-400">Diraja Klang</span></h1>
                            <p className="mt-4 max-w-xl text-sm leading-6 md:mt-5 md:text-base md:leading-7 text-rose-50">Portal maklumat dan perkhidmatan digital untuk warga Klang — pantau keadaan bandar secara masa nyata, akses e-perkhidmatan, dan dapatkan hebahan rasmi Majlis.</p>
                            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 md:mt-7">
                                <a className="flex min-h-12 items-center gap-2 rounded-lg bg-diraja-400 px-5 text-sm font-bold text-royal-950 hover:bg-diraja-300" href="https://go.mbdk.gov.my/"><Banknote aria-hidden="true" size={18} /> Bayaran Online</a>
                                <a className="flex min-h-11 items-center gap-2 text-sm font-semibold text-white underline-offset-4 hover:underline" href="#hebahan">Lihat hebahan <ArrowRight aria-hidden="true" size={15} /></a>
                                <Link className="flex min-h-11 items-center gap-2 text-sm font-semibold text-white underline-offset-4 hover:underline" to="/peta-interaktif">Pemantauan Awam <ArrowRight aria-hidden="true" size={15} /></Link>
                            </div>
                        </div>
                    </div>
                    <figure className="portal-hero-map relative lg:absolute lg:inset-y-0 lg:right-0 lg:w-1/2 lg:max-w-[72rem]">
                        <Link aria-labelledby="klang-map-preview-title" className="group block lg:h-full" to="/peta-interaktif">
                            <span className="block aspect-[16/10] sm:aspect-video lg:aspect-auto lg:h-full"><KlangMapPreview /></span>
                            <span className="flex min-h-12 items-center gap-3 bg-white px-5 text-sm font-bold text-civic-700 group-hover:bg-diraja-300 group-hover:text-royal-950 group-focus-visible:bg-diraja-300 group-focus-visible:text-royal-950 lg:absolute lg:bottom-20 lg:right-8 lg:rounded-lg lg:px-4">
                                <HardcodedIndicator label="Pratonton peta statik" /><span id="klang-map-preview-title">Peta Interaktif Klang</span><ArrowRight aria-hidden="true" className="max-lg:ml-auto" size={18} />
                            </span>
                        </Link>
                        <figcaption className="flex flex-wrap gap-x-3 px-5 py-3 text-xs leading-5 text-rose-50 lg:absolute lg:bottom-3 lg:right-3 lg:flex-col lg:items-end">
                            <p>Lampu isyarat, kamera banjir dan IPU dalam satu peta.</p>
                            <a className="underline" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
                        </figcaption>
                    </figure>
                </section>

                <PublicPopulationCards />

                <section className="bg-white" id="services">
                    <div className="mx-auto max-w-7xl px-5 py-12 md:py-16">
                        <h2 className="text-3xl font-extrabold tracking-tight text-slate-900">Urusan dalam talian</h2>
                        <p className="mt-2 text-sm text-slate-600 md:text-base">Perkhidmatan digital rasmi MBDK untuk warga Klang.</p>
                        <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-6">
                            {services.map(({ label, detail, icon: Icon, tone }) => (
                                <a href={label === 'GES · iMAPS' ? 'https://gesweb.mpklang.gov.my/mpk/' : 'https://www.mbdk.gov.my/ms/e-perkhidmatan'} className={`group flex min-h-32 min-w-0 flex-col justify-between gap-5 rounded-xl p-4 transition hover:-translate-y-1 lg:min-h-48 lg:p-5 ${tone}`} key={label}>
                                    <span className="flex items-start justify-between"><Icon aria-hidden="true" size={34} strokeWidth={1.6} /><ArrowRight aria-hidden="true" className="transition-transform group-hover:translate-x-1" size={18} /></span>
                                    <span><span className="block text-base font-bold leading-5 lg:text-lg">{label}</span><span className="mt-1 block text-sm">{detail}</span></span>
                                </a>
                            ))}
                        </div>
                    </div>
                </section>

                <section className="bg-[#f1f6f5]" id="bandar-pintar">
                    <div className="mx-auto max-w-7xl px-5 py-12 md:py-16"><SmartCityCatalog /></div>
                </section>

                <PublicServiceDirectory />

                <section className="mx-auto max-w-7xl px-5 py-12 md:py-16" aria-labelledby="public-quick-links-title">
                    <h2 className="text-3xl font-extrabold tracking-tight text-slate-900" id="public-quick-links-title">Pautan Perkhidmatan Bandar</h2>
                    <p className="mt-2 text-sm text-slate-600 md:text-base">Akses portal MBDK dan agensi berkaitan.</p>
                    <nav aria-label="Pautan perkhidmatan bandar awam" className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {quickLinks.map(({ label, href, logo }) => <a className="group flex min-w-0 flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4 text-sm font-semibold text-slate-800 hover:border-civic-700 sm:flex-row sm:items-center" href={href} key={href} target="_blank" rel="noopener noreferrer">
                            <span className="flex h-14 w-16 shrink-0 items-center justify-center"><img alt="" className="size-full object-contain object-left sm:object-center" src={`${import.meta.env.BASE_URL}${logo}`} /></span>
                            <span className="min-w-0 flex-1">{label}<span className="sr-only"> (tab baharu)</span></span><ArrowUpRight className="hidden shrink-0 text-slate-500 group-hover:text-civic-700 sm:block" size={16} aria-hidden="true" />
                        </a>)}
                    </nav>
                </section>
            </main>
            <footer className="border-t-4 border-diraja-400 bg-royal-900 text-rose-50"><div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-5 py-8">
                <img alt="" className="h-14 w-12 object-contain" src={crestUrl} />
                <div><p className="text-sm font-bold text-white">Majlis Bandaraya Diraja Klang</p><p className="mt-1 text-xs">© 2026 Majlis Bandaraya Diraja Klang</p></div>
            </div></footer>
        </div>
    );
}
