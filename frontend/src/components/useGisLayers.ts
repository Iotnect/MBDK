import { useEffect, useRef, useState } from 'react';
import type { Feature, Geometry } from 'geojson';
import { retryDelay } from '../services/automaticRetry';

/** Records without a usable position arrive with a null geometry. */
export type GisFeature = Feature<Geometry | null, Record<string, string | null>>;
export interface GisLayerState { data?: { features: GisFeature[]; receivedAt: string }; error?: string; loading?: boolean }

export const UNAUTHORIZED = 'Sesi atau akses tidak sah.';
export const OUTDATED = 'Salinan data GIS yang baharu tersedia.';

export async function requestGis(path: string, options: RequestInit): Promise<Response> {
    const response = await fetch('/api/v1/dashboard/' + path, options);
    if (response.status === 409) { throw new Error(OUTDATED); }
    if (!response.ok) { throw new Error(response.status === 401 || response.status === 403 ? UNAUTHORIZED : 'Lapisan GIS tidak dapat dimuatkan.'); }
    return response;
}

export async function fetchGis<T>(path: string, signal: AbortSignal): Promise<{ data: T[]; receivedAt: string }> {
    const response = await requestGis(path, { headers: { Accept: 'application/json' }, signal, cache: 'no-store' });
    const result = await response.json() as { data?: T[]; meta?: { receivedAt?: string } };
    if (!Array.isArray(result.data) || !result.meta?.receivedAt || Number.isNaN(Date.parse(result.meta.receivedAt))) { throw new Error('Format data GIS tidak dikenali.'); }
    return { data: result.data, receivedAt: result.meta.receivedAt };
}

/** Loads every listed path, refreshes it every five minutes and stops once it is no longer listed. Failures are retried sooner. */
export function useGisLayers(paths: string[]): Record<string, GisLayerState> {
    const [states, setStates] = useState<Record<string, GisLayerState>>({});
    const running = useRef(new Map<string, AbortController>());
    const key = paths.join('|');

    useEffect(() => {
        async function load(path: string, controller: AbortController, failures = 0) {
            let nextFailures = 0;
            setStates((current) => ({ ...current, [path]: { ...current[path], loading: true } }));
            try {
                const { data, receivedAt } = await fetchGis<GisFeature>(path, controller.signal);
                if (!controller.signal.aborted) { setStates((current) => ({ ...current, [path]: { data: { features: data, receivedAt } } })); }
            } catch (cause) {
                if (!controller.signal.aborted) {
                    const error = cause instanceof Error ? cause.message : 'Sambungan GIS gagal.';
                    nextFailures = error === UNAUTHORIZED ? 0 : failures + 1;
                    setStates((current) => ({ ...current, [path]: { data: error === UNAUTHORIZED ? undefined : current[path]?.data, error } }));
                }
            } finally {
                if (!controller.signal.aborted) {
                    const timer = setTimeout(() => void load(path, controller, nextFailures), nextFailures ? retryDelay(nextFailures) : 300_000);
                    controller.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
                }
            }
        }

        const wanted = new Set(key ? key.split('|') : []);
        running.current.forEach((controller, path) => {
            if (!wanted.has(path)) { controller.abort(); running.current.delete(path); }
        });
        wanted.forEach((path) => {
            if (running.current.has(path)) { return; }
            const controller = new AbortController();
            running.current.set(path, controller);
            void load(path, controller);
        });
    }, [key]);

    useEffect(() => {
        const active = running.current;
        return () => { active.forEach((controller) => controller.abort()); active.clear(); };
    }, []);

    return states;
}
