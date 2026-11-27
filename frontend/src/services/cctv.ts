export interface LocalCamera {
    id: string;
    name: string;
    channel: string;
    source: string | null;
}

interface CameraSession { data: LocalCamera[]; automatic: boolean }
const endpoint = '/api/v1/cctv';

async function cameraRequest<T>(path: string, options?: RequestInit): Promise<T> {
    const response = await fetch(`${endpoint}${path}`, {
        ...options, credentials: 'same-origin',
        headers: { Accept: 'application/json', ...options?.headers },
    });
    if (!response.ok) {
        const body = await response.json().catch(() => null) as { message?: string; errors?: { url?: string[] } } | null;
        throw new Error(body?.errors?.url?.[0] ?? body?.message ?? 'Backend CCTV local tidak dapat dihubungi. Pastikan Laravel berjalan pada port 8000.');
    }
    return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

export function readLocalCameras(signal?: AbortSignal): Promise<CameraSession> {
    return cameraRequest('', { signal });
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

export function startDssCamera(id: string): Promise<string> {
    const pending = pendingConnections.get(id);
    if (pending) { return pending; }
    const request = cameraRequest<{ data: { source: string } }>(`/${id}/connect`, { method: 'POST' })
        .then((response) => response.data.source)
        .finally(() => pendingConnections.delete(id));
    pendingConnections.set(id, request);
    return request;
}
