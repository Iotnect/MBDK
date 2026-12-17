import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { MapVisual } from '../components/MapVisual';
import { addPublicCameraLayer } from '../components/PublicCameraLayer';
import { HardcodedIndicator } from '../components/ui';
import { isDemoAuth } from '../auth';

export function PublicMapPage() {
    useEffect(() => {
        const previousTitle = document.title;
        document.title = 'Peta Interaktif Klang | Portal Awam MBDK';
        return () => { document.title = previousTitle; };
    }, []);

    return (
        <div className="public-surface flex h-dvh min-h-[560px] flex-col" data-theme="light">
            <a className="sr-only z-[1000] bg-white p-3 text-civic-700 focus:not-sr-only focus:absolute" href="#public-map">Terus ke peta</a>
            <header className="shrink-0 border-b-4 border-civic-700 bg-white px-4 py-3 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <img alt="Jata MBDK" className="h-11 w-9 object-contain" height={44} width={36} src={`${import.meta.env.BASE_URL}mbdk-crest.png`} />
                        <div><h1 className="text-base font-bold text-slate-900 sm:text-lg">Peta Interaktif Klang</h1><p className="text-xs text-slate-600">Portal Awam · Majlis Bandaraya Diraja Klang</p></div>
                    </div>
                    <nav aria-label="Navigasi peta awam" className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                        <Link className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs font-semibold text-civic-700 hover:bg-red-50 active:bg-red-100" to="/"><ArrowLeft size={16} aria-hidden="true" />Portal Awam</Link>
                        <Link className="flex min-h-11 items-center gap-2 rounded-lg bg-civic-700 px-3 text-xs font-semibold text-white hover:bg-civic-600 active:bg-civic-700" to="/login"><ShieldCheck size={16} aria-hidden="true" />Log Masuk Kakitangan</Link>
                    </nav>
                </div>
            </header>
            <main aria-label="Peta awam Klang" className="min-h-0 flex-1" id="public-map" tabIndex={-1}>
                <MapVisual fullScreen publicView onMapReady={isDemoAuth ? addPublicCameraLayer : undefined} />
            </main>
            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-slate-300 bg-white px-4 py-3 text-[11px] leading-5 text-slate-600 sm:px-6">
                <p className="flex items-center gap-2"><span aria-hidden="true" className="inline-block w-6 border-t-2 border-dashed border-rose-600" />Sempadan daerah Klang daripada OSM, bukan sempadan rasmi MBDK.</p>
                {isDemoAuth && <p className="flex items-center gap-2"><HardcodedIndicator />2 kamera demo. Klik penanda kamera untuk melihat gambar dan maklumat.</p>}
            </footer>
        </div>
    );
}
