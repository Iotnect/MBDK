import { readStaffSession } from './session';

export type IndicatorProgram = 'smart-city' | 'safe-city' | 'low-carbon-city';
type Labels = Record<string, string>;

export interface IndicatorCatalog {
    domains?: Labels;
    statuses?: Labels;
    indicators?: Labels;
    areas?: Record<string, { label: string; district: string }>;
    categories?: Record<string, { label: string; group: 'violent' | 'property' }>;
    sectors?: Record<string, { label: string; unit: string; methods: Labels }>;
}

interface BaseRecord {
    id: number;
    year: number;
    source: string | null;
}

export interface SmartCityInitiative extends BaseRecord {
    code: string;
    name: string;
    domain: string;
    status: string;
    agency: string | null;
    indicator_codes: number[];
}

export interface SafeCityCrimeRecord extends BaseRecord {
    area: string;
    category: string;
    cases: number;
}

export interface LowCarbonMeasurement extends BaseRecord {
    zone: string;
    zone_key: string;
    sector: string;
    method: string;
    activity_value: number | null;
    carbon_tonnes: number | null;
}

export type IndicatorRecord = SmartCityInitiative | SafeCityCrimeRecord | LowCarbonMeasurement;

export interface IndicatorHistoryPoint {
    year: number;
    value: number;
    zone_key?: string;
    zone?: string;
}

export interface IndicatorReport {
    data: IndicatorRecord[];
    meta: { catalog: IndicatorCatalog; canWrite: boolean; history?: IndicatorHistoryPoint[] };
}

async function indicatorRequest<T>(program: IndicatorProgram, query: string, options: RequestInit): Promise<T> {
    const response = await fetch(`/api/v1/executive-indicators/${program}${query}`, {
        ...options,
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', ...options.headers },
    });
    if (!response.ok) {
        if (response.status === 422) {
            const result = await response.json() as { errors?: Record<string, string[]> };
            throw new Error(Object.values(result.errors ?? {}).flat()[0] ?? 'Semak semula butiran rekod.');
        }
        const messages: Record<number, string> = {
            401: 'Sesi tamat. Sila log masuk semula.',
            403: 'Akaun ini tidak dibenarkan untuk tindakan ini.',
            419: 'Pengesahan sesi tamat. Sila cuba lagi.',
            429: 'Terlalu banyak permintaan. Sila cuba lagi sebentar lagi.',
        };
        throw new Error(messages[response.status] ?? (options.method ? 'Rekod gagal diproses. Sila cuba semula.' : 'Rekod gagal dimuatkan.'));
    }
    return response.json() as Promise<T>;
}

export function readIndicatorReport(program: IndicatorProgram, year: number, signal: AbortSignal): Promise<IndicatorReport> {
    return indicatorRequest(program, `?year=${year}`, { signal });
}

export async function saveIndicatorRecord(program: IndicatorProgram, input: object): Promise<IndicatorRecord> {
    const { authorized, csrfToken } = await readStaffSession();
    if (!authorized) {
        throw new Error('Sesi tamat. Sila log masuk semula.');
    }
    const result = await indicatorRequest<{ data: IndicatorRecord }>(program, '', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
        body: JSON.stringify(input),
    });
    return result.data;
}
