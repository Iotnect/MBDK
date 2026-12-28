import { isDemoAuth } from '../auth';
import { readStaffSession } from './session';

export const disasterCategories: Record<string, string> = {
    flood: 'Banjir', landslide: 'Tanah runtuh', storm: 'Ribut / angin kencang', fire: 'Kebakaran',
    fallen_tree: 'Pokok tumbang', pollution: 'Pencemaran / tumpahan bahan', other: 'Lain-lain',
};
export const disasterSeverities: Record<string, string> = { low: 'Rendah', medium: 'Sederhana', high: 'Tinggi', critical: 'Kritikal' };

/** Saves a complaint and returns its reference number. Demo mode sends and stores nothing. */
export async function saveDisasterComplaint(input: object): Promise<string> {
    if (isDemoAuth) { return 'BCN-DEMO'; }
    const { authorized, csrfToken } = await readStaffSession();
    if (!authorized) { throw new Error('Sesi tamat. Sila log masuk semula.'); }
    const response = await fetch('/api/v1/disaster-complaints', {
        method: 'POST',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
        body: JSON.stringify(input),
    });
    if (!response.ok) {
        if (response.status === 422) {
            const result = await response.json() as { errors?: Record<string, string[]> };
            throw new Error(Object.values(result.errors ?? {}).flat()[0] ?? 'Semak semula butiran aduan.');
        }
        const messages: Record<number, string> = {
            401: 'Sesi tamat. Sila log masuk semula.',
            403: 'Akaun ini tidak dibenarkan merekod aduan.',
            419: 'Pengesahan sesi tamat. Sila cuba lagi.',
            429: 'Terlalu banyak permintaan. Sila cuba lagi sebentar lagi.',
        };
        throw new Error(messages[response.status] ?? 'Aduan gagal disimpan. Sila cuba semula.');
    }
    return (await response.json() as { data: { reference: string } }).data.reference;
}
