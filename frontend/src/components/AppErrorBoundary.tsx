import { Component, type ReactNode } from 'react';
import { PageLoadError, reloadOnce } from '../lazyPage';

interface AppErrorBoundaryProps {
    children: ReactNode;
    /** The error is cleared when this changes, so navigating away recovers the app. */
    resetKey: string;
}

interface AppErrorBoundaryState {
    status: 'ready' | 'recovering' | 'failed';
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
    state: AppErrorBoundaryState = { status: 'ready' };

    private reloading = false;

    static getDerivedStateFromError(): AppErrorBoundaryState {
        return { status: 'recovering' };
    }

    componentDidCatch(error: unknown): void {
        if (this.reloading) { return; }
        this.reloading = error instanceof PageLoadError && reloadOnce(error.page);
        if (!this.reloading) { this.setState({ status: 'failed' }); }
    }

    componentDidUpdate(previous: AppErrorBoundaryProps): void {
        if (this.state.status !== 'ready' && !this.reloading && previous.resetKey !== this.props.resetKey) {
            this.setState({ status: 'ready' });
        }
    }

    render(): ReactNode {
        if (this.state.status === 'ready') { return this.props.children; }

        if (this.state.status === 'recovering') {
            return <div className="flex min-h-screen items-center justify-center bg-ink-950 text-sm text-slate-400" role="status">Memuatkan modul…</div>;
        }

        return (
            <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ink-950 px-5 text-center" role="alert">
                <h1 className="text-xl font-bold text-white">Halaman gagal dimuatkan</h1>
                <p className="max-w-md text-sm text-slate-400">Semak sambungan internet anda, kemudian muat semula halaman ini.</p>
                <button className="cursor-pointer rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-500" onClick={() => window.location.reload()} type="button">Muat semula</button>
            </main>
        );
    }
}
