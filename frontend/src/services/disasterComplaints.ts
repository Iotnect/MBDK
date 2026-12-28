import { isDemoAuth } from '../auth';
import { readStaffSession } from './session';

export const disasterCategories: Record<string, string> = {
    flood: 'Banjir', landslide: 'Tanah runtuh', storm: 'Ribut / angin kencang', fire: 'Kebakaran',
    fallen_tree: 'Pokok tumbang', pollution: 'Pencemaran / tumpahan bahan', other: 'Lain-lain',
};
export const disasterSeverities: Record<string, string> = { low: 'Rendah', medium: 'Sederhana', high: 'Tinggi', critical: 'Kritikal' };

export interface DisasterComplaint {
    id: number;
    reference: string;
    category: string;
    severity: string | null;
    occurred_at: string;
    created_at: string;
    location: string;
    description: string;
    victims?: number | string | null;
    assistance?: string | null;
    complainant_name?: string | null;
    complainant_phone?: string | null;
    notes?: string | null;
    author: string;
}

export interface DisasterComplaintPage {
    data: DisasterComplaint[];
    meta: { page: number; hasMore: boolean };
}

async function complaintRequest<T>(query: string, fallback: string, options: RequestInit): Promise<T> {
    const response = await fetch(`/api/v1/disaster-complaints${query}`, {
        ...options,
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', ...options.headers },
    });
    if (!response.ok) {
        if (response.status === 422) {
            const result = await response.json() as { errors?: Record<string, string[]> };
            throw new Error(Object.values(result.errors ?? {}).flat()[0] ?? 'Semak semula butiran aduan.');
        }
        const messages: Record<number, string> = {
            401: 'Sesi tamat. Sila log masuk semula.',
            403: 'Akaun ini tidak dibenarkan mengakses aduan.',
            419: 'Pengesahan sesi tamat. Sila cuba lagi.',
            429: 'Terlalu banyak permintaan. Sila cuba lagi sebentar lagi.',
        };
        throw new Error(messages[response.status] ?? fallback);
    }
    return response.json() as Promise<T>;
}

export function readDisasterComplaints(page: number, signal: AbortSignal): Promise<DisasterComplaintPage> {
    return complaintRequest(`?page=${page}`, 'Senarai aduan gagal dimuatkan.', { signal });
}

/** Saves a complaint and returns its reference number. Demo mode sends and stores nothing. */
export async function saveDisasterComplaint(input: object): Promise<string> {
    if (isDemoAuth) { return 'BCN-DEMO'; }
    const { authorized, csrfToken } = await readStaffSession();
    if (!authorized) { throw new Error('Sesi tamat. Sila log masuk semula.'); }
    const result = await complaintRequest<{ data: { reference: string } }>('', 'Aduan gagal disimpan. Sila cuba semula.', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
        body: JSON.stringify(input),
    });
    return result.data.reference;
}
