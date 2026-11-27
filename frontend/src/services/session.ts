import type { UserRole } from '../types';

export type OtpDelivery = 'email' | 'demo';

export interface StaffSession {
    authorized: boolean;
    csrfToken: string;
    user: { id: number; name: string; email: string; role: UserRole } | null;
    permissions: string[];
}

async function authRequest<T>(path: string, options?: RequestInit): Promise<T> {
    const response = await fetch(`/api/v1/auth/${path}`, {
        ...options,
        credentials: 'same-origin',
        headers: { Accept: 'application/json', ...options?.headers },
    });
    if (!response.ok) {
        const messages: Record<number, string> = {
            401: 'Sesi tamat. Sila log masuk semula.',
            403: 'Akaun ini tidak dibenarkan. Hubungi pentadbir.',
            419: 'Sesi tamat. Sila cuba semula.',
            422: 'Kelayakan atau kod pengesahan tidak sah.',
            429: 'Akses disekat sementara. Cuba semula selepas tempoh bertenang.',
            503: 'Perkhidmatan pengesahan belum tersedia. Hubungi pentadbir.',
        };
        throw new Error(messages[response.status] ?? 'Sambungan gagal. Sila cuba semula.');
    }
    return response.json() as Promise<T>;
}

export async function readStaffSession(signal?: AbortSignal): Promise<StaffSession> {
    return (await authRequest<{ data: StaffSession }>('session', { signal })).data;
}

async function mutate<T>(path: string, method: string, body?: object): Promise<T> {
    const session = await readStaffSession();
    return authRequest<T>(path, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': session.csrfToken },
        body: body ? JSON.stringify(body) : undefined,
    });
}

export async function beginStaffLogin(email: string, password: string): Promise<OtpDelivery> {
    return (await mutate<{ data: { otpDelivery: OtpDelivery } }>('session', 'POST', { email, password })).data.otpDelivery;
}

export async function verifyStaffCode(code: string): Promise<StaffSession> {
    return (await mutate<{ data: StaffSession }>('verify', 'POST', { code })).data;
}

export async function endStaffSession(): Promise<void> {
    await mutate('session', 'DELETE');
}
