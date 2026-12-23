import { readStaffSession } from './session';

export interface SmartCityLink {
    label: string;
    url: string;
    initiative_code: string | null;
}

export interface CatalogIndicator {
    code: number;
    name: string;
    description: string;
    domain: string | null;
    domain_confirmed: boolean;
    domain_mapping_note?: string | null;
    initiative_codes: string[];
    unresolved_codes: string[];
    links: SmartCityLink[];
    link_notes: string | null;
    updated_at?: string | null;
}

export interface CatalogInitiative {
    code: string;
    source_code: string;
    name: string;
    domain: string;
    indicator_codes: number[];
    status: string | null;
    agency: string | null;
}

export interface SmartCityCatalogReport {
    data: {
        domains: Record<string, string>;
        statuses: Record<string, string>;
        indicators: CatalogIndicator[];
        initiatives: CatalogInitiative[];
    };
    meta: { year: number | null; source: string; live: boolean };
}

export async function readSmartCityCatalog(year: number, signal: AbortSignal): Promise<SmartCityCatalogReport> {
    try {
        const response = await fetch(`/api/v1/smart-city/catalog?year=${year}`, {
            signal, cache: 'no-store', headers: { Accept: 'application/json' },
        });
        if (!response.ok) { throw new Error('Katalog gagal dimuatkan.'); }
        const report = await response.json() as SmartCityCatalogReport;
        if (!Array.isArray(report.data?.indicators)) { throw new Error('Katalog tidak sah.'); }
        return report;
    } catch (error) {
        if (signal.aborted) { throw error; }
        const response = await fetch(`${import.meta.env.BASE_URL}smart-city-catalog.json`, { signal, cache: 'no-store' });
        if (!response.ok) { throw new Error('Maklumat Bandar Pintar tidak dapat dimuatkan. Sila cuba semula.'); }
        return response.json() as Promise<SmartCityCatalogReport>;
    }
}

export async function saveSmartCityIndicator(indicator: CatalogIndicator): Promise<CatalogIndicator> {
    const session = await readStaffSession();
    if (!session.authorized) { throw new Error('Sesi tamat. Sila log masuk semula.'); }
    const { domain, domain_confirmed, domain_mapping_note, initiative_codes, unresolved_codes, links, link_notes } = indicator;
    const response = await fetch(`/api/v1/smart-city/indicators/${indicator.code}`, {
        method: 'PUT', credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': session.csrfToken },
        body: JSON.stringify({ domain, domain_confirmed, domain_mapping_note, initiative_codes, unresolved_codes, links, link_notes }),
    });
    if (!response.ok) {
        if (response.status === 422) {
            const result = await response.json() as { errors?: Record<string, string[]> };
            throw new Error(Object.values(result.errors ?? {}).flat()[0] ?? 'Semak butiran pemetaan dan pautan.');
        }
        const messages: Record<number, string> = {
            401: 'Sesi tamat. Sila log masuk semula.', 403: 'Akaun ini tidak dibenarkan mengemas kini pemetaan.',
            419: 'Pengesahan sesi tamat. Sila cuba semula.', 429: 'Terlalu banyak permintaan. Sila cuba lagi sebentar lagi.',
        };
        throw new Error(messages[response.status] ?? 'Pemetaan gagal disimpan. Sila cuba semula.');
    }
    return ((await response.json()) as { data: CatalogIndicator }).data;
}

export function safeSmartCityUrl(url: string): boolean {
    try { return ['http:', 'https:'].includes(new URL(url).protocol); } catch { return false; }
}
