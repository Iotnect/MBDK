import { useEffect, useState } from 'react';
import { Panel } from './ui';

interface SourceLinks { form: string | null; workbook?: string; carbon?: string; safe?: string; folder?: string }

export function PortalFormPanel({ parking = false }: { parking?: boolean }) {
    const [links, setLinks] = useState<SourceLinks>();
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        setError('');
        async function load() {
            try {
                const response = await fetch('/api/v1/portal-forms/' + (parking ? 'parking-warta' : 'smart-city'), { signal: controller.signal, headers: { Accept: 'application/json' } });
                if (!response.ok) { throw new Error(); }
                const result = await response.json();
                if (!result.data || !('form' in result.data)) { throw new Error(); }
                setLinks(result.data);
            } catch {
                if (!controller.signal.aborted) { setError('Pautan portal gagal dimuatkan.'); }
            }
        }
        void load();
        return () => controller.abort();
    }, [attempt, parking]);

    return <Panel title={parking ? 'Warta tempat letak kereta' : 'Program pelaksanaan Smart City'}><div className="grid gap-3 p-4 text-sm">
        <p>{parking ? 'Kemasukan maklumat warta TLK melalui borang portal MBDK.' : 'Buka fail Excel Smart City untuk melihat dan mengemas kini rekod. Kebenaran akses diurus oleh SharePoint MBDK.'}</p>
        {links && <div className="flex flex-wrap items-center gap-4">
            {parking && (links.form ? <a className="rounded bg-cyan-700 px-4 py-3 font-semibold text-white" href={links.form} target="_blank" rel="noopener noreferrer">Key-in warta TLK ↗</a> : <p role="status">Pautan borang rasmi MBDK belum tersedia.</p>)}
            {links.workbook && <a className="rounded bg-cyan-700 px-4 py-3 font-semibold text-white" href={links.workbook} target="_blank" rel="noopener noreferrer">Buka BANDAR PINTAR.xlsx ↗</a>}
            {links.carbon && <a className="rounded bg-cyan-700 px-4 py-3 font-semibold text-white" href={links.carbon} target="_blank" rel="noopener noreferrer">Buka BANDAR RENDAH KARBON.xlsx ↗</a>}
            {links.safe && <a className="rounded bg-cyan-700 px-4 py-3 font-semibold text-white" href={links.safe} target="_blank" rel="noopener noreferrer">Buka BANDAR SELAMAT.xlsx ↗</a>}
            {links.folder && <a className="py-3 underline" href={links.folder} target="_blank" rel="noopener noreferrer">Buka folder semua fail Excel ↗</a>}
        </div>}
        {error && <div role="status">{error} <button className="underline" type="button" onClick={() => setAttempt((value) => value + 1)}>Cuba semula</button></div>}
        {!links && !error && <p role="status">Memuatkan pautan…</p>}
    </div></Panel>;
}
