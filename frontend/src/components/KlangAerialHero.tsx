import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Pause, Play } from 'lucide-react';
import { klangLandmarks, klangOverview } from '../data/klangLandmarks';
import type { AerialMap } from './klangAerialMap';
import { KlangMapPreview } from './KlangMapPreview';
import { PublicPopulationCards } from './PublicPopulationCards';
import { HardcodedIndicator } from './ui';

type MapState = 'loading' | 'ready' | 'unavailable';

const LOAD_TIMEOUT_MS = 20_000;

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function KlangAerialHero({ children }: { children: ReactNode }) {
    const container = useRef<HTMLDivElement>(null);
    const aerial = useRef<AerialMap | null>(null);
    const mapWindow = useRef<HTMLDivElement>(null);
    const chips = useRef<HTMLDivElement>(null);
    const [mapState, setMapState] = useState<MapState>('loading');
    const [playing, setPlaying] = useState(() => !prefersReducedMotion());
    const [activeId, setActiveId] = useState(klangOverview.id);
    /** The visitor's latest choices, which may be made before the map module arrives. */
    const choice = useRef({ playing, landmarkId: klangOverview.id });

    useEffect(() => {
        let cancelled = false;
        const fail = () => {
            if (cancelled) { return; }
            cancelled = true;
            window.clearTimeout(deadline);
            aerial.current?.destroy();
            aerial.current = null;
            setMapState('unavailable');
        };
        const deadline = window.setTimeout(fail, LOAD_TIMEOUT_MS);
        void import('./klangAerialMap').then(({ createKlangAerialMap }) => {
            if (cancelled || !container.current || !mapWindow.current) { return; }
            aerial.current = createKlangAerialMap({
                container: container.current,
                mapWindow: mapWindow.current,
                playing: choice.current.playing,
                reducedMotion: prefersReducedMotion(),
                onStop: setActiveId,
                onReady: () => {
                    window.clearTimeout(deadline);
                    setMapState('ready');
                },
                onError: fail,
            });
            if (choice.current.landmarkId !== klangOverview.id) { aerial.current.goTo(choice.current.landmarkId); }
        }).catch(fail);
        return () => {
            cancelled = true;
            window.clearTimeout(deadline);
            aerial.current?.destroy();
            aerial.current = null;
        };
    }, []);

    useEffect(() => {
        const list = chips.current;
        const chip = list?.querySelector<HTMLElement>('[aria-pressed="true"]');
        if (!list || !chip) { return; }
        list.scrollTo({ left: chip.offsetLeft - (list.clientWidth - chip.offsetWidth) / 2, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }, [activeId]);

    const selectLandmark = (id: string) => {
        choice.current.landmarkId = id;
        setActiveId(id);
        aerial.current?.goTo(id);
    };

    const togglePlaying = () => {
        choice.current.playing = !playing;
        aerial.current?.setPlaying(!playing);
        setPlaying(!playing);
    };

    const active = klangLandmarks.find((landmark) => landmark.id === activeId);
    const stop = active ?? klangOverview;
    /** The wide view shows these photos even when their landmark is not the chosen one. */
    const districtPhotos = klangLandmarks.filter((landmark) => landmark.district && landmark.photo && landmark.id !== activeId);
    const hasMap = mapState !== 'unavailable';

    return (
        <section className="portal-hero portal-on-dark relative isolate overflow-hidden text-white" data-map-state={mapState}>
            <div aria-hidden={hasMap ? 'true' : undefined} className="absolute inset-0 -z-10">
                {hasMap
                    ? <div className="klang-aerial"><div className="size-full" ref={container} /></div>
                    : <div className="portal-hero-fallback"><KlangMapPreview /></div>}
                <div className="portal-hero-shade" />
            </div>

            <div className="pointer-events-none relative mx-auto flex min-h-[53.5rem] max-w-7xl flex-col justify-between px-5 pb-5 pt-[9.75rem] lg:gap-6 lg:min-h-[min(54.5rem,100svh)] lg:pt-[8.5rem] min-[120rem]:min-h-[60.5rem]">
                <div className="*:pointer-events-auto lg:w-[46%]">{children}</div>

                <div className="h-80 shrink-0 lg:hidden" ref={mapWindow} />

                <div className="portal-hero-base *:pointer-events-auto max-lg:-mx-5 max-lg:-mb-5 max-lg:px-5 max-lg:pb-5 max-lg:pt-8">
                    {hasMap && <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                        <div className="max-w-md lg:min-h-24">
                            <p className="flex items-center gap-2 text-lg font-bold">{stop.name} <HardcodedIndicator label="Maklumat mercu tanda statik" /></p>
                            <p className="mt-1 text-sm leading-6 text-slate-100">{stop.fact}</p>
                            {active?.photo && <p className="mt-1 text-xs text-slate-300">Foto: <a className="underline" href={active.photo.source} rel="noopener noreferrer" target="_blank">{active.photo.author}, {active.photo.licence}</a></p>}
                        </div>
                        <div className="flex items-center gap-3">
                            <button aria-label={playing ? 'Jeda pergerakan peta' : 'Mainkan pergerakan peta'} className="flex size-12 shrink-0 items-center justify-center rounded-lg border border-white/35 bg-[#13262a]/80 hover:bg-[#23444a]" onClick={togglePlaying} type="button">
                                {playing ? <Pause aria-hidden="true" size={18} /> : <Play aria-hidden="true" size={18} />}
                            </button>
                            <InteractiveMapLink />
                        </div>
                    </div>}
                    {!hasMap && <div className="flex lg:justify-end"><InteractiveMapLink /></div>}

                    {hasMap && <div aria-label="Mercu tanda Klang" className="klang-landmark-list relative -mx-5 mt-4 flex gap-2 lg:gap-1.5 overflow-x-auto px-5 py-1.5" ref={chips} role="group">
                        {[klangOverview, ...klangLandmarks].map((landmark) => <button aria-pressed={landmark.id === activeId} className="min-h-11 shrink-0 rounded-lg border border-white/25 bg-[#13262a]/80 px-3.5 text-sm font-semibold text-slate-100 lg:px-3 hover:border-white/60 aria-pressed:border-diraja-300 aria-pressed:bg-diraja-300 aria-pressed:text-royal-950" key={landmark.id} onClick={() => selectLandmark(landmark.id)} type="button">{landmark.name}</button>)}
                    </div>}
                    <p className="mt-3 text-xs leading-5 text-slate-300"><a className="underline" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>{hasMap && <> · <a className="underline" href="https://openmaptiles.org/">OpenMapTiles</a> · <a className="underline" href="https://openfreemap.org/">OpenFreeMap</a>{districtPhotos.map(({ id, name, photo }) => photo && <span key={id}> · Foto {name}: <a className="underline" href={photo.source} rel="noopener noreferrer" target="_blank">{photo.author}, {photo.licence}</a></span>)}</>}</p>
                    <PublicPopulationCards />
                </div>
            </div>
        </section>
    );
}

function InteractiveMapLink() {
    return (
        <Link className="flex min-h-12 items-center gap-3 rounded-lg bg-white px-4 text-sm font-bold text-civic-700 hover:bg-diraja-300 hover:text-royal-950" title="Lampu isyarat, kamera banjir dan IPU dalam satu peta." to="/peta-interaktif">
            Peta Interaktif Klang <ArrowRight aria-hidden="true" size={18} />
        </Link>
    );
}
