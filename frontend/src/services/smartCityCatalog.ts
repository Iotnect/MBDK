import { readStaffSession } from './session';

export interface SmartCityLink {
    label: string;
    url: string;
    initiative_code: string | null;
    staff_only?: boolean;
}

export interface CatalogIndicator {
    code: number;
    name: string;
    summary?: string | null;
    description: string;
    domain: string | null;
    domain_confirmed: boolean;
    domain_mapping_note?: string | null;
    initiative_codes: string[];
    unresolved_codes: string[];
    links: SmartCityLink[];
    link_notes: string | null;
    review_note?: string | null;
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
    review_note?: string | null;
}

export interface SmartCityCatalogReport {
    data: {
        domains: Record<string, string>;
        statuses: Record<string, string>;
        indicators: CatalogIndicator[];
        initiatives: CatalogInitiative[];
    };
    meta: { year: number | null; source: string; live: boolean; status_years?: number[] };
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

async function writeIndicators<T>(path: string, method: 'PUT' | 'PATCH', body: object): Promise<T> {
    const session = await readStaffSession();
    if (!session.authorized) { throw new Error('Sesi tamat. Sila log masuk semula.'); }
    const response = await fetch(`/api/v1/smart-city/indicators/${path}`, {
        method, credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': session.csrfToken },
        body: JSON.stringify(body),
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
    return ((await response.json()) as { data: T }).data;
}

export function saveSmartCityIndicator(indicator: CatalogIndicator): Promise<CatalogIndicator> {
    const { domain, domain_confirmed, domain_mapping_note, initiative_codes, unresolved_codes, links, link_notes } = indicator;
    return writeIndicators(String(indicator.code), 'PUT', { domain, domain_confirmed, domain_mapping_note, initiative_codes, unresolved_codes, links, link_notes });
}

export function confirmSmartCityIndicators(codes: number[], confirmed: boolean): Promise<CatalogIndicator[]> {
    return writeIndicators('confirmation', 'PATCH', { codes, confirmed });
}

/** Matters JPB must decide before an indicator's mapping can be confirmed. */
export function reviewIssues(indicator: CatalogIndicator, initiatives: Map<string, CatalogInitiative>): string[] {
    const issues = [indicator.review_note ?? ''];
    if (indicator.unresolved_codes.length > 0 && !indicator.review_note) {
        issues.push(`Rujukan inisiatif ${indicator.unresolved_codes.join(', ')} tiada dalam senarai induk.`);
    }
    if (indicator.initiative_codes.length === 0) { issues.push('Tiada inisiatif dirujuk dalam Excel. Domain dicadangkan berdasarkan tema sahaja.'); }
    if (!indicator.domain) { issues.push('Domain belum dipilih.'); }
    for (const code of indicator.initiative_codes) {
        const note = initiatives.get(code)?.review_note;
        if (note) { issues.push(`Inisiatif ${code}: ${note}`); }
    }
    return issues.filter(Boolean);
}

/** Splits the workbook's assessor instructions into the measured value and what it is compared with. */
export function readMethod(description: string): { measured: string; compared: string } | null {
    const match = /NUMERATOR:([\s\S]*?)DENOMINATOR:([\s\S]*)/i.exec(description);
    if (!match) { return null; }
    const [measured, compared] = [match[1], match[2]].map((part) => {
        const text = part.trim().replace(/^(denominator)?\s*:?\s*/i, '').replace(/^sila\s+(nyatakan|senaraikan|kemukakan)\s+/i, '')
            .replace(/jumlah Jumlah/g, 'jumlah').replace(/\.\.$/, '.');
        return text.charAt(0).toUpperCase() + text.slice(1);
    });
    return { measured, compared };
}

function csvCell(value: string | number): string {
    const text = String(value);
    return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
}

export function reviewSheetCsv(catalog: SmartCityCatalogReport['data']): string {
    const initiatives = new Map(catalog.initiatives.map((initiative) => [initiative.code, initiative]));
    const rows: (string | number)[][] = [[
        'No.', 'Indikator', 'Apa yang diukur', 'Domain cadangan', 'Asas cadangan', 'Inisiatif berkaitan', 'Pautan',
        'Perkara perlu keputusan', 'Status', 'Keputusan JPB (Setuju / Pinda)', 'Domain sebenar', 'Catatan JPB',
    ]];
    for (const indicator of catalog.indicators) {
        rows.push([
            indicator.code, indicator.name, indicator.summary ?? '', indicator.domain ? catalog.domains[indicator.domain] : '', indicator.domain_mapping_note ?? '',
            indicator.initiative_codes.map((code) => `${code}. ${initiatives.get(code)?.name ?? ''} (${catalog.domains[initiatives.get(code)?.domain ?? ''] ?? '-'})`).join('\n'),
            indicator.links.map((link) => `${link.label}: ${link.url} (${link.initiative_code ? `inisiatif ${link.initiative_code}` : 'inisiatif belum dikenal pasti'})`).join('\n'),
            indicator.domain_confirmed ? '' : reviewIssues(indicator, initiatives).join('\n'), indicator.domain_confirmed ? 'Disahkan' : 'Menunggu', '', '', '',
        ]);
    }
    return `\ufeff${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
}

export function safeSmartCityUrl(url: string): boolean {
    try { return ['http:', 'https:'].includes(new URL(url).protocol); } catch { return false; }
}
