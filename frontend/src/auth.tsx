import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { UserRole } from './types';
import { beginStaffLogin, endStaffSession, readStaffSession, verifyStaffCode, type StaffSession } from './services/session';

export const isDemoAuth = import.meta.env.VITE_AUTH_MODE !== 'session';

export function canAccessModule(role: UserRole, allowedRoles: readonly string[]): boolean {
    return (!isDemoAuth && role === 'superadmin') || allowedRoles.includes(role);
}

interface AuthContextValue {
    role: UserRole;
    setRole: (role: UserRole) => void;
    signedIn: boolean;
    ready: boolean;
    permissions: string[];
    user: StaffSession['user'];
    beginSignIn: (email: string, password: string) => Promise<void>;
    signIn: (code: string, demoRole: UserRole) => Promise<void>;
    signOut: () => Promise<void>;
    expireSession: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [role, setRoleState] = useState<UserRole>(() => (localStorage.getItem('mbdk-demo-role') as UserRole | null) ?? 'management');
    const [signedIn, setSignedIn] = useState(() => isDemoAuth && localStorage.getItem('mbdk-demo-auth') === 'true');
    const [session, setSession] = useState<StaffSession | null>(null);
    const [ready, setReady] = useState(isDemoAuth);

    function applySession(next: StaffSession) {
        setSession(next);
        setSignedIn(next.authorized && next.user !== null);
        setRoleState(next.user?.role ?? 'public');
    }

    function expireSession() {
        setSignedIn(false);
        setSession(null);
        localStorage.removeItem('mbdk-demo-auth');
    }

    useEffect(() => {
        if (isDemoAuth) { return; }
        const controller = new AbortController();
        void readStaffSession(controller.signal).then(applySession).catch(() => {
            if (!controller.signal.aborted) { expireSession(); }
        }).finally(() => { if (!controller.signal.aborted) { setReady(true); } });
        return () => controller.abort();
    }, []);

    useEffect(() => {
        if (isDemoAuth || !signedIn) { return; }
        let lastRefresh = Date.now();
        let timeout: ReturnType<typeof setTimeout>;
        function touch() {
            clearTimeout(timeout);
            timeout = setTimeout(expireSession, 900_000);
            if (Date.now() - lastRefresh >= 60_000) {
                lastRefresh = Date.now();
                void readStaffSession().then(applySession).catch(expireSession);
            }
        }
        touch();
        window.addEventListener('pointerdown', touch);
        window.addEventListener('keydown', touch);
        return () => {
            clearTimeout(timeout);
            window.removeEventListener('pointerdown', touch);
            window.removeEventListener('keydown', touch);
        };
    }, [signedIn]);

    const demoPermissions = role === 'it' ? ['view-skb'] : ['management', 'enforcement'].includes(role) ? ['view-eis', 'view-skb', 'write-finance'] : [];
    const value: AuthContextValue = {
        role,
        signedIn,
        ready,
        user: session?.user ?? null,
        permissions: isDemoAuth ? signedIn ? demoPermissions : [] : session?.permissions ?? [],
        setRole: (nextRole) => {
            if (!isDemoAuth) { return; }
            setRoleState(nextRole);
            localStorage.setItem('mbdk-demo-role', nextRole);
        },
        beginSignIn: async (email, password) => {
            if (!isDemoAuth) { await beginStaffLogin(email, password); }
        },
        signIn: async (code, nextRole) => {
            if (!isDemoAuth) {
                applySession(await verifyStaffCode(code));
                return;
            }
            if (code !== '246810') { throw new Error('Kod demo ialah 246810.'); }
            setRoleState(nextRole);
            setSignedIn(true);
            localStorage.setItem('mbdk-demo-role', nextRole);
            localStorage.setItem('mbdk-demo-auth', 'true');
        },
        signOut: async () => {
            if (!isDemoAuth) { await endStaffSession(); }
            expireSession();
        },
        expireSession,
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used inside AuthProvider');
    }
    return context;
}
