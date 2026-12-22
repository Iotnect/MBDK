import { useEffect, useState } from 'react';
import { CloudSun, Radio, Wind } from 'lucide-react';
import { isDemoAuth } from '../auth';
import { Panel } from './ui';

interface ForecastDay {
    date: string;
    summary: string;
    minTemp: number | null;
    maxTemp: number | null;
}

interface AirReading {
    index: number;
    category: string | null;
    observedAt: string;
}

const klangDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' });

async function readSource<T>(resource: string, signal: AbortSignal): Promise<T[]> {
    const response = await fetch(`/api/v1/dashboard/${resource}`, { headers: { Accept: 'application/json' }, signal, cache: 'no-store' });
    if (!response.ok) { throw new Error('Sumber belum tersedia.'); }
    const payload = (await response.json()) as { data: T[] };
    if (!Array.isArray(payload.data)) { throw new Error('Format data tidak dikenali.'); }
    return payload.data;
}

export function EnvironmentOverviewPanel() {
    const [forecast, setForecast] = useState<ForecastDay[] | null>(null);
    const [airReadings, setAirReadings] = useState<AirReading[] | null>(null);
    const [weatherError, setWeatherError] = useState(false);
    const [airError, setAirError] = useState(false);

    useEffect(() => {
        if (isDemoAuth) { return; }
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout>;
        async function refresh() {
            await Promise.allSettled([
                readSource<ForecastDay>('weather', controller.signal).then((rows) => { if (!controller.signal.aborted) { setForecast(rows); setWeatherError(false); } }).catch(() => { if (!controller.signal.aborted) { setWeatherError(true); } }),
                readSource<AirReading>('air-quality', controller.signal).then((rows) => { if (!controller.signal.aborted) { setAirReadings(rows); setAirError(false); } }).catch(() => { if (!controller.signal.aborted) { setAirError(true); } }),
            ]);
            if (!controller.signal.aborted) { timer = setTimeout(refresh, 300_000); }
        }
        void refresh();
        return () => { controller.abort(); clearTimeout(timer); };
    }, []);

    const today = klangDate.format(new Date());
    const todayForecast = forecast?.find((day) => day.date === today);
    const air = airReadings?.[0];

    return <Panel title="Cuaca, IPU & METS">
        <div className="grid gap-px bg-slate-700/50 light:bg-slate-300/60 sm:grid-cols-3">
            <div className="flex min-h-40 flex-col items-center justify-center gap-2 bg-[#08182a] p-4 text-center light:bg-white">
                <CloudSun aria-hidden="true" className="text-amber-300 light:text-amber-700" size={30} />
                <p className="text-xs text-slate-400 light:text-slate-600">Cuaca hari ini · {today}</p>
                <p className="text-lg font-semibold text-slate-100 light:text-slate-900">{weatherError && !todayForecast ? 'Belum tersedia' : todayForecast?.summary ?? 'Tiada ramalan hari ini'}</p>
                {todayForecast?.minTemp != null && todayForecast.maxTemp != null && <p className="text-xs tabular-nums text-slate-400 light:text-slate-600">{todayForecast.minTemp}–{todayForecast.maxTemp}°C</p>}
            </div>
            <div className="flex min-h-40 flex-col items-center justify-center gap-2 bg-[#08182a] p-4 text-center light:bg-white">
                <Wind aria-hidden="true" className="text-violet-300 light:text-violet-700" size={30} />
                <p className="text-xs text-slate-400 light:text-slate-600">IPU Klang</p>
                <p className="text-lg font-semibold tabular-nums text-slate-100 light:text-slate-900">{air ? air.index : airError ? 'Belum tersedia' : 'Tiada bacaan'}</p>
                {air?.category && <p className="text-xs text-slate-400 light:text-slate-600">{air.category}</p>}
            </div>
            <div className="flex min-h-40 flex-col items-center justify-center gap-2 bg-[#08182a] p-4 text-center light:bg-white">
                <Radio aria-hidden="true" className="text-cyan-300 light:text-cyan-700" size={30} />
                <p className="text-xs text-slate-400 light:text-slate-600">METS</p>
                <p className="text-lg font-semibold text-slate-100 light:text-slate-900">—</p>
                <p className="text-xs text-slate-500 light:text-slate-600">API belum tersedia</p>
            </div>
        </div>
    </Panel>;
}
