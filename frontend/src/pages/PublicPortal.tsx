import { Link } from 'react-router-dom';

const crestUrl = `${import.meta.env.BASE_URL}mbdk-crest.png`;
import { ArrowRight, Banknote, CalendarDays, Landmark, ShieldCheck, ClipboardList, CreditCard, MapPinned, ParkingCircle } from 'lucide-react';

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
            </header>

            <main>
                <section className="border-b border-amber-100 bg-[#fffaf0]">
                    <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 lg:items-center lg:py-24">
                        <div>
                            <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-white px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-800"><Landmark size={12} /> Bandar Diraja sejak 2024</span>
                            <h1 className="mt-6 max-w-2xl text-4xl font-black leading-[1.05] tracking-[-0.04em] text-slate-900 md:text-6xl">Selamat Datang ke <span className="text-civic-700">Bandaraya Diraja Klang</span></h1>
                            <p className="mt-5 max-w-2xl text-sm leading-7 text-slate-600 md:text-base">Portal maklumat dan perkhidmatan digital untuk warga Klang — pantau keadaan bandar secara masa nyata, akses e-perkhidmatan, dan dapatkan hebahan rasmi Majlis.</p>
                            <div className="mt-7 flex flex-wrap gap-3">
                                <a className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-700 hover:border-civic-700" href="https://go.mbdk.gov.my/"><Banknote size={15} /> Bayaran Online</a>
                                <a className="flex items-center gap-2 px-3 py-3 text-xs font-semibold text-civic-700" href="#monitoring">Pemantauan Awam <ArrowRight size={14} /></a>
                            </div>
                            <div className="mt-7 flex justify-end">
                                <Link className="flex min-h-14 w-full cursor-pointer items-center gap-4 rounded-xl border border-civic-700 bg-white px-5 py-4 text-civic-700 shadow-sm hover:bg-red-50 active:bg-red-100 focus-visible:outline-civic-700 sm:max-w-sm" to="/peta-interaktif">
                                    <MapPinned size={24} aria-hidden="true" />
                                    <span className="flex-1 text-sm font-bold">Lihat Peta Interaktif</span>
                                    <ArrowRight size={18} aria-hidden="true" />
                                </Link>
                            </div>
                        </div>

                    </div>
                </section>

                <section className="mx-auto max-w-7xl px-5 py-16" id="services">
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

                <section className="bg-slate-50" id="monitoring">
                    <div className="mx-auto max-w-7xl px-5 py-16">
                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-700">Pemantauan Awam</p>
                        <h2 className="mt-2 text-2xl font-bold text-slate-900">Keadaan bandar hari ini</h2>
                        <div className="mt-7 grid gap-4 lg:grid-cols-3">
                            {[
                                ['Status lampu isyarat', 'https://mbdk.ppktechnology.org/'],
                                ['Kamera banjir Klang', 'https://infobanjirjps.selangor.gov.my/camera-district.html?districtId=6&lang=en'],
                                ['Indeks Pencemar Udara', 'https://eqms.doe.gov.my/APIMS/main'],
                            ].map(([label, url]) => <a className="rounded-xl border border-slate-200 bg-white p-5 text-sm font-bold underline" href={url} key={url}>{label}</a>)}
                        </div>
                    </div>
                </section>
            </main>
            <footer className="border-t border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-[11px] text-slate-500"><span>© 2026 Majlis Bandaraya Diraja Klang</span></div></footer>
        </div>
    );
}
