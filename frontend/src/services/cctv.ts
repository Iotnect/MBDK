import { readStaffSession } from './session';

export interface LocalCamera {
    id: string;
    name: string;
    channel: string;
    source: string | null;
}

interface CameraSession { data: LocalCamera[]; automatic: boolean }

async function cameraRequest<T>(path: string, options?: RequestInit, staff = false): Promise<T> {
    const endpoint = staff ? '/api/v1/staff/cctv' : '/api/v1/cctv';
    const response = await fetch(`${endpoint}${path}`, {
        ...options, credentials: 'same-origin',
        headers: { Accept: 'application/json', ...options?.headers },
    });
    if (!response.ok) {
        const body = await response.json().catch(() => null) as { message?: string; errors?: { url?: string[] } } | null;
        throw new Error(body?.errors?.url?.[0] ?? body?.message ?? (staff ? 'Sambungan CCTV DSS tidak tersedia.' : 'Backend CCTV local tidak dapat dihubungi. Pastikan Laravel berjalan pada port 8000.'));
    }
    return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

export function readLocalCameras(signal?: AbortSignal, staff = false): Promise<CameraSession> {
    return cameraRequest('', { signal }, staff);
}

export async function connectLocalCamera(id: string, url: string): Promise<string> {
    const response = await cameraRequest<{ data: { source: string } }>(`/${id}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
    });
    return response.data.source;
}

export async function disconnectLocalCamera(id: string): Promise<void> {
    await cameraRequest(`/${id}`, { method: 'DELETE' });
}

const pendingConnections = new Map<string, Promise<string>>();

export function startDssCamera(id: string, staff = false): Promise<string> {
    const key = staff ? `staff:${id}` : id;
    const pending = pendingConnections.get(key);
    if (pending) { return pending; }
    const request = (staff ? readStaffSession() : Promise.resolve(null))
        .then((session) => cameraRequest<{ data: { source: string } }>(`/${id}/connect`, {
            method: 'POST',
            headers: session ? { 'X-CSRF-TOKEN': session.csrfToken } : undefined,
        }, staff))
        .then((response) => response.data.source)
        .finally(() => pendingConnections.delete(key));
    pendingConnections.set(key, request);
    return request;
}
