import { useEffect, useMemo, useState } from 'react';
import type { Feature, Geometry } from 'geojson';
import { retryDelay, retryNote } from '../services/automaticRetry';
import type { MapOverlay } from './mapOverlays';
import { OperationsMap } from './OperationsMap';

type LayerId = 'district' | 'council' | 'signals' | 'flood-hotspots';
type GisFeature = Feature<Geometry, Record<string, unknown>>;
interface LayerData { features: GisFeature[]; receivedAt: string }
interface LayerState { data?: LayerData; error?: string; retrying?: boolean; loading?: boolean }

const layers: { id: LayerId; label: string; color: string; description: string }[] = [
    { id: 'district', label: 'Sempadan Daerah Klang', color: '#3b82f6', description: 'Sempadan daerah rasmi GIS MBDK' },
    { id: 'council', label: 'Sempadan MBDK', color: '#a855f7', description: 'Sempadan pentadbiran GIS MBDK' },
    { id: 'signals', label: 'Lampu isyarat', color: '#eab308', description: 'Lokasi aset dalam GIS MBDK' },
    { id: 'flood-hotspots', label: 'Hotspot banjir', color: '#ef4444', description: 'Kawasan hotspot direkodkan dalam GIS MBDK' },
];
const mapLayers = [...layers.filter(({ id }) => id !== 'signals'), ...layers.filter(({ id }) => id === 'signals')];

export function GisMap({ controlsInMap = false, fillHeight = false }: { controlsInMap?: boolean; fillHeight?: boolean }) {
    const [states, setStates] = useState<Partial<Record<LayerId, LayerState>>>({});
    const [visible, setVisible] = useState<Record<LayerId, boolean>>({ district: true, council: true, signals: true, 'flood-hotspots': true });

    useEffect(() => {
        const controller = new AbortController();
        const timers = new Map<LayerId, ReturnType<typeof setTimeout>>();
        async function load(id: LayerId, failures = 0) {
            let nextFailures = 0;
            setStates((current) => ({ ...current, [id]: { ...current[id], loading: true } }));
            try {
                const response = await fetch('/api/v1/dashboard/gis-features/' + id, {
                    headers: { Accept: 'application/json' }, signal: controller.signal, cache: 'no-store',
                });
                if (!response.ok) { throw new Error(response.status === 401 || response.status === 403 ? 'Sesi atau akses tidak sah.' : 'Lapisan GIS tidak dapat dimuatkan.'); }
                const result = await response.json() as { data?: GisFeature[]; meta?: { receivedAt?: string } };
                if (!Array.isArray(result.data) || !result.meta?.receivedAt || Number.isNaN(Date.parse(result.meta.receivedAt))) { throw new Error('Format data GIS tidak dikenali.'); }
                if (!controller.signal.aborted) {
                    setStates((current) => ({ ...current, [id]: { data: { features: result.data!, receivedAt: result.meta!.receivedAt! } } }));
                }
            } catch (cause) {
                if (!controller.signal.aborted) {
                    const denied = cause instanceof Error && cause.message === 'Sesi atau akses tidak sah.';
                    nextFailures = denied ? 0 : failures + 1;
                    setStates((current) => ({
                        ...current,
                        [id]: {
                            data: denied ? undefined : current[id]?.data,
                            retrying: !denied,
                            error: cause instanceof Error ? cause.message : 'Sambungan GIS gagal.',
                        },
                    }));
                }
            } finally {
                if (!controller.signal.aborted) { timers.set(id, setTimeout(() => void load(id, nextFailures), nextFailures ? retryDelay(nextFailures) : 300_000)); }
            }
        }
        layers.forEach(({ id }) => void load(id));
        return () => { controller.abort(); timers.forEach(clearTimeout); };
    }, []);

    const overlays = useMemo<MapOverlay[]>(() => mapLayers.flatMap(({ id, color, label, description }) => {
        const features = states[id]?.data?.features;
        if (!visible[id] || !features) { return []; }
        return [{
            key: id,
            features,
            color,
            lineWidth: id === 'flood-hotspots' ? 2 : 3,
            fillOpacity: id === 'flood-hotspots' ? 0.25 : 0.02,
            dashed: id === 'district',
            popup: ({ properties }) => {
                const popup = document.createElement('div');
                const title = document.createElement('strong');
                title.textContent = String(properties?.LOKASI || properties?.nam || label);
                const details = document.createElement('p');
                details.textContent = description;
                popup.append(title, details);
                return popup;
            },
        }];
    }), [states, visible]);

    const controls = <fieldset className={controlsInMap ? 'grid gap-2' : 'grid gap-2 sm:grid-cols-2'}>
        <legend className={controlsInMap ? 'mb-2 text-xs font-semibold' : 'sr-only'}>Lapisan GIS MBDK</legend>
        {layers.map(({ id, label, color }) => {
            const state = states[id];
            return <div className="rounded-lg border border-slate-500/40 px-3 pb-2 text-xs" key={id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-2 font-medium">
                    <input type="checkbox" checked={visible[id]} onChange={({ currentTarget: { checked } }) => setVisible((current) => ({ ...current, [id]: checked }))} />
                    <span aria-hidden="true" className="inline-block size-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                    {label}
                </label>
                <p className="opacity-80" role={state?.error ? 'status' : undefined}>
                    {state?.data ? `${state.data.features.length} rekod · diterima ${new Date(state.data.receivedAt).toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur' })}` : state?.loading || !state?.error ? 'Memuatkan…' : ''}
                    {state?.error && ` ${state.error}${state.data && visible[id] ? ' Data terakhir dipaparkan.' : ''}${state.retrying ? ` ${retryNote}` : ''}`}
                </p>
            </div>;
        })}
        {controlsInMap && <p className="border-t border-slate-500/40 pt-2 text-xs">Sumber GIS MBDK · Hotspot menunjukkan rekod kawasan, status banjir semasa perlu disahkan dengan JPS.</p>}
    </fieldset>;

    return <div className={fillHeight ? 'flex min-h-0 flex-1 flex-col' : 'grid gap-3'}>
        <OperationsMap fullScreen={fillHeight} layerControls={controlsInMap ? controls : undefined} overlays={overlays} />
        {!controlsInMap && <div className="px-4 pb-3">{controls}</div>}
        {!controlsInMap && <p className="px-4 pb-3 text-xs text-slate-400 light:text-slate-600">Sumber GIS MBDK · Hotspot menunjukkan rekod kawasan, status banjir semasa perlu disahkan dengan JPS.</p>}
    </div>;
}
