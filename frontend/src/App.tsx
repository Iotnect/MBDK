import { Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, canAccessModule, useAuth } from './auth';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { lazyPage } from './lazyPage';
import type { UserRole } from './types';

const PublicPortal = lazyPage('PublicPortal', () => import('./pages/PublicPortal'));
const PublicMapPage = lazyPage('PublicMapPage', () => import('./pages/PublicMapPage'));
const LoginPage = lazyPage('LoginPage', () => import('./pages/LoginPage'));
const DashboardPage = lazyPage('DashboardPage', () => import('./pages/DashboardPage'));
const CommandCentrePage = lazyPage('CommandCentrePage', () => import('./pages/ControlRoomPage'));
const ExecutivePage = lazyPage('ExecutivePage', () => import('./pages/ExecutivePage'));
const CctvPage = lazyPage('CctvPage', () => import('./pages/OperationalPages'));
const DronePage = lazyPage('DronePage', () => import('./pages/OperationalPages'));
const TrafficPage = lazyPage('TrafficPage', () => import('./pages/OperationalPages'));
const DisasterPage = lazyPage('DisasterPage', () => import('./pages/OperationalPages'));
const GisPage = lazyPage('GisPage', () => import('./pages/OperationalPages'));
const ParkingPage = lazyPage('ParkingPage', () => import('./pages/OperationalPages'));
const SmartCityPage = lazyPage('SmartCityPage', () => import('./pages/StrategicPages'));
const AiAnalyticsPage = lazyPage('AiAnalyticsPage', () => import('./pages/StrategicPages'));
const AdminPage = lazyPage('AdminPage', () => import('./pages/StrategicPages'));

function ProtectedRoute({ children, roles }: { children: ReactNode; roles?: UserRole[] }) {
    const { signedIn, role, ready } = useAuth();
    const location = useLocation();

    if (!ready) {
        return <p role="status">Menyemak sesi kakitangan…</p>;
    }

    if (!signedIn) {
        return <Navigate replace state={{ from: location.pathname }} to="/login" />;
    }

    if (roles && !canAccessModule(role, roles)) {
        return <Navigate replace to="/dashboard" />;
    }

    return children;
}

function AppRoutes() {
    return (
        <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-ink-950 text-sm text-slate-400">Memuatkan modul…</div>}>
            <Routes>
                <Route element={<PublicPortal />} path="/" />
                <Route element={<PublicMapPage />} path="/peta-interaktif" />
                <Route element={<LoginPage />} path="/login" />
                <Route element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} path="/dashboard" />
                <Route element={<ProtectedRoute><CommandCentrePage /></ProtectedRoute>} path="/command-centre" />
                <Route element={<Navigate replace to="/command-centre" />} path="/control-room" />
                <Route element={<ProtectedRoute><ExecutivePage /></ProtectedRoute>} path="/executive" />
                <Route element={<ProtectedRoute roles={['enforcement', 'it']}><CctvPage /></ProtectedRoute>} path="/cctv" />
                <Route element={<ProtectedRoute roles={['enforcement', 'it']}><DronePage /></ProtectedRoute>} path="/drone" />
                <Route element={<ProtectedRoute roles={['enforcement', 'it']}><TrafficPage /></ProtectedRoute>} path="/traffic" />
                <Route element={<ProtectedRoute roles={['enforcement', 'it']}><DisasterPage /></ProtectedRoute>} path="/disaster" />
                <Route element={<ProtectedRoute roles={['enforcement', 'it']}><GisPage /></ProtectedRoute>} path="/gis" />
                <Route element={<ProtectedRoute roles={['enforcement', 'it']}><ParkingPage /></ProtectedRoute>} path="/parking" />
                <Route element={<ProtectedRoute roles={['enforcement', 'it']}><AiAnalyticsPage /></ProtectedRoute>} path="/ai-analytics" />
                <Route element={<ProtectedRoute><SmartCityPage /></ProtectedRoute>} path="/smart-city" />
                <Route element={<ProtectedRoute roles={['it']}><AdminPage /></ProtectedRoute>} path="/admin" />
                <Route element={<Navigate replace to="/" />} path="*" />
            </Routes>
        </Suspense>
    );
}

export default function App() {
    const { pathname } = useLocation();

    return <AppErrorBoundary resetKey={pathname}><AuthProvider><AppRoutes /></AuthProvider></AppErrorBoundary>;
}
