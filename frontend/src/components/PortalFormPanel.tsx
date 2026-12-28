import { useEffect, useState, type FormEvent } from 'react';
import { retryNote, useAutomaticRetry } from '../services/automaticRetry';
import { readStaffSession } from '../services/session';
import { Panel } from './ui';

interface SourceLinks { form: string | null; workbook?: boolean; carbon?: boolean; safe?: boolean; folder?: boolean }

export function PortalFormPanel({ parking = false }: { parking?: boolean }) {
    const [links, setLinks] = useState<SourceLinks>();
    const [error, setError] = useState('');
    const [linksFailed, setLinksFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [portal, setPortal] = useState<'workbook' | 'carbon' | 'safe' | null>(null);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        const controller = new AbortController();
        setLinksFailed(false);
        async function load() {
            try {
                const response = await fetch('/api/v1/portal-forms/' + (parking ? 'parking-warta' : 'smart-city'), { signal: controller.signal, headers: { Accept: 'application/json' } });
                if (!response.ok) { throw new Error(); }
                const result = await response.json();
                if (!result.data || !('form' in result.data)) { throw new Error(); }
                setLinks(result.data);
            } catch {
                if (!controller.signal.aborted) { setLinksFailed(true); }
            }
        }
        void load();
        return () => controller.abort();
    }, [attempt, parking]);

    useAutomaticRetry({ failed: linksFailed, loaded: !!links, retry: () => setAttempt((value) => value + 1) });

    async function openPortal(event: FormEvent) {
        event.preventDefault();
        if (!portal || busy) { return; }
        const tab = window.open('', '_blank');
        if (!tab) { setError('Sila benarkan tetingkap baharu dan cuba semula.'); return; }
        tab.opener = null;
        setBusy(true);
        setError('');
        try {
            const session = await readStaffSession();
            const response = await fetch('/api/v1/portal-forms/smart-city/open', {
                method: 'POST', credentials: 'same-origin',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': session.csrfToken },
                body: JSON.stringify({ email, password, portal }),
            });
            if (!response.ok) {
                throw new Error(response.status === 422 ? 'Nama pengguna atau kata laluan tidak sah.' : response.status === 429 ? 'Terlalu banyak cubaan. Sila cuba semula sebentar lagi.' : 'Pengesahan gagal. Sila cuba semula.');
            }
            const result = await response.json();
            tab.location.replace(result.url);
            setPassword('');
            setPortal(null);
        } catch (cause) {
            tab.close();
            setPassword('');
            setError(cause instanceof Error ? cause.message : 'Pengesahan gagal.');
        } finally { setBusy(false); }
    }

    return <Panel title={parking ? 'Warta tempat letak kereta' : 'Program pelaksanaan Smart City'}><div className="grid gap-3 p-4 text-sm">
        <p>{parking ? 'Kemasukan maklumat warta TLK melalui borang portal MBDK.' : 'Buka fail Excel Smart City untuk melihat dan mengemas kini rekod. Kebenaran akses diurus oleh SharePoint MBDK.'}</p>
        {links && <div className="flex flex-wrap items-center gap-4">
            {parking && (links.form ? <a className="rounded bg-cyan-700 px-4 py-3 font-semibold text-white" href={links.form} target="_blank" rel="noopener noreferrer">Key-in warta TLK ↗</a> : <p role="status">Pautan borang rasmi MBDK belum tersedia.</p>)}
            {links.workbook && <button className="rounded bg-cyan-700 px-4 py-3 font-semibold text-white" type="button" onClick={() => { setPortal('workbook'); setError(''); }}>Buka portal Bandar Pintar ↗</button>}
            {links.carbon && <button className="rounded bg-cyan-700 px-4 py-3 font-semibold text-white" type="button" onClick={() => { setPortal('carbon'); setError(''); }}>Buka portal Bandar Rendah Karbon ↗</button>}
            {links.safe && <button className="rounded bg-cyan-700 px-4 py-3 font-semibold text-white" type="button" onClick={() => { setPortal('safe'); setError(''); }}>Buka portal Bandar Selamat ↗</button>}
        </div>}
        {portal && <form className="grid max-w-md gap-3 rounded-lg border border-slate-600 p-4" onSubmit={openPortal}>
            <p className="font-semibold">Sahkan akaun dashboard</p>
            <label className="grid gap-1">Nama pengguna<input autoComplete="username" className="rounded border border-slate-500 bg-transparent p-2" required type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label className="grid gap-1">Kata laluan<input autoComplete="current-password" className="rounded border border-slate-500 bg-transparent p-2" required type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            <div className="flex gap-3"><button className="rounded bg-cyan-700 px-4 py-2 font-semibold text-white disabled:opacity-50" disabled={busy} type="submit">{busy ? 'Mengesahkan…' : 'Sahkan dan buka portal'}</button><button type="button" disabled={busy} onClick={() => { setPortal(null); setPassword(''); setError(''); }}>Batal</button></div>
        </form>}
        {error && <p role="status">{error}</p>}
        {linksFailed && <p role="status">Pautan portal gagal dimuatkan. {retryNote}</p>}
        {!links && !linksFailed && <p role="status">Memuatkan pautan…</p>}
    </div></Panel>;
}
