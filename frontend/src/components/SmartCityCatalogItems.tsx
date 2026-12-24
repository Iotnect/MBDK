import type { ReactNode } from 'react';
import { ChevronDown, ExternalLink, LockKeyhole } from 'lucide-react';
import { readMethod, reviewIssues, safeSmartCityUrl, type CatalogIndicator, type CatalogInitiative, type SmartCityCatalogReport, type SmartCityLink } from '../services/smartCityCatalog';

type Catalog = SmartCityCatalogReport['data'];

export const frame = 'rounded-xl border border-slate-700 bg-ink-850 light:border-slate-200 light:bg-white';
export const control = 'rounded-lg border border-slate-600 bg-ink-950 px-3 py-2 text-sm text-white disabled:opacity-50 light:border-slate-300 light:bg-white light:text-slate-900';
export const muted = 'text-slate-400 light:text-slate-600';
const accent = 'text-cyan-300 light:text-civic-700';
const warning = 'rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm leading-6 text-amber-200 light:text-amber-900';

export interface LinkEntry { link: SmartCityLink; initiatives: CatalogInitiative[]; indicators: CatalogIndicator[] }

/** One entry per address, with every initiative and indicator that uses it. */
export function collectLinks(indicators: CatalogIndicator[], initiatives: Map<string, CatalogInitiative>): LinkEntry[] {
    const entries = new Map<string, LinkEntry>();
    for (const indicator of indicators) {
        for (const link of indicator.links) {
            if (!safeSmartCityUrl(link.url)) { continue; }
            const entry = entries.get(link.url) ?? { link, initiatives: [], indicators: [] };
            const owner = link.initiative_code ? initiatives.get(link.initiative_code) : undefined;
            if (owner && !entry.initiatives.includes(owner)) { entry.initiatives.push(owner); }
            if (!entry.indicators.includes(indicator)) { entry.indicators.push(indicator); }
            entries.set(link.url, entry);
        }
    }
    return [...entries.values()].sort((a, b) => Number(a.link.staff_only ?? false) - Number(b.link.staff_only ?? false));
}

export function ReferenceLink({ link }: { link: SmartCityLink }) {
    const Icon = link.staff_only ? LockKeyhole : ExternalLink;
    return <a className={`inline-flex max-w-full items-start gap-2 text-sm font-semibold underline decoration-current/30 underline-offset-4 hover:decoration-current ${accent}`} href={link.url} rel="noopener noreferrer" target="_blank">
        <Icon aria-hidden className="mt-0.5 shrink-0" size={15} />
        <span className="min-w-0 break-words">{link.label}{link.staff_only && <span className={`font-normal ${muted}`}> · log masuk pegawai</span>}<span className="sr-only"> (tab baharu)</span></span>
    </a>;
}

function LinkList({ links }: { links: SmartCityLink[] }) {
    return <ul className="flex flex-wrap gap-x-5 gap-y-2">{links.map((link) => <li className="min-w-0" key={link.url}><ReferenceLink link={link} /></li>)}</ul>;
}

function RelatedIndicators({ indicators, onOpen }: { indicators: CatalogIndicator[]; onOpen: (indicator: CatalogIndicator) => void }) {
    return <p className={`text-xs leading-6 ${muted}`}>Menyokong indikator: {indicators.map((indicator, index) => <span key={indicator.code}>{index > 0 && ', '}
        <button className="text-left underline decoration-current/30 underline-offset-4 hover:decoration-current" onClick={() => onOpen(indicator)} type="button">{indicator.name}</button></span>)}</p>;
}

export function InitiativeItem({ initiative, catalog, manage, contextDomain, showIndicators, onOpenIndicator, onRecord }: {
    initiative: CatalogInitiative; catalog: Catalog; manage: boolean; contextDomain: string | null; showIndicators: boolean;
    onOpenIndicator: (indicator: CatalogIndicator) => void; onRecord?: (initiative: CatalogInitiative) => void;
}) {
    const indicators = catalog.indicators.filter((indicator) => indicator.initiative_codes.includes(initiative.code));
    const links = indicators.flatMap((indicator) => indicator.links).filter((link) => link.initiative_code === initiative.code && safeSmartCityUrl(link.url));
    const uniqueLinks = links.filter((link, index) => links.findIndex((other) => other.url === link.url) === index);
    const details = [
        initiative.domain === contextDomain ? '' : catalog.domains[initiative.domain],
        initiative.status ? catalog.statuses[initiative.status] ?? initiative.status : manage ? 'Status belum direkodkan' : '',
        initiative.agency ?? '',
    ].filter(Boolean).join(' · ');

    return <li className="flex min-w-0 flex-wrap items-start justify-between gap-3 border-b border-slate-700/70 py-4 last:border-0 light:border-slate-200">
        <div className="grid min-w-0 flex-1 basis-64 gap-1.5">
            <p className="text-sm font-medium leading-6">{manage && <span className={`mr-2 font-mono text-xs ${muted}`}>{initiative.source_code}</span>}{initiative.name}</p>
            {details && <p className={`text-xs leading-5 ${muted}`}>{details}</p>}
            {uniqueLinks.length > 0 && <LinkList links={uniqueLinks} />}
            {showIndicators && indicators.length > 0 && <RelatedIndicators indicators={indicators} onOpen={onOpenIndicator} />}
            {manage && showIndicators && indicators.length === 0 && <p className="text-xs text-amber-300 light:text-amber-800">Tidak dirujuk oleh mana-mana indikator.</p>}
            {manage && showIndicators && initiative.review_note && <p className={warning}>{initiative.review_note}</p>}
        </div>
        {onRecord && <button aria-label={`Kemaskini status ${initiative.source_code}`} className={`${control} text-xs`} onClick={() => onRecord(initiative)} type="button">Kemaskini status</button>}
    </li>;
}

export function LinkItem({ entry, onOpenIndicator }: { entry: LinkEntry; onOpenIndicator: (indicator: CatalogIndicator) => void }) {
    return <li className="grid min-w-0 gap-1.5 border-b border-slate-700/70 py-4 last:border-0 light:border-slate-200">
        <ReferenceLink link={entry.link} />
        {entry.initiatives.length > 0 && <p className={`text-xs leading-5 ${muted}`}>{entry.initiatives.map((initiative) => initiative.name).join('; ')}</p>}
        <RelatedIndicators indicators={entry.indicators} onOpen={onOpenIndicator} />
    </li>;
}

export function IndicatorItem({ indicator, catalog, initiatives, id, open, manage, showDomain, onToggle, onOpenIndicator, onRecord, onEdit, onConfirm, confirming, editor }: {
    indicator: CatalogIndicator; catalog: Catalog; initiatives: Map<string, CatalogInitiative>; id: string; open: boolean; manage: boolean; showDomain: boolean;
    onToggle: () => void; onOpenIndicator: (indicator: CatalogIndicator) => void; onRecord?: (initiative: CatalogInitiative) => void;
    onEdit?: () => void; onConfirm?: (confirmed: boolean) => void; confirming: boolean; editor: ReactNode;
}) {
    const linked = indicator.initiative_codes.map((code) => initiatives.get(code)).filter((item): item is CatalogInitiative => !!item);
    const links = indicator.links.filter((link) => safeSmartCityUrl(link.url));
    const otherLinks = links.filter((link) => !link.initiative_code);
    const issues = manage && !indicator.domain_confirmed ? reviewIssues(indicator, initiatives) : [];
    const method = readMethod(indicator.description);
    const counts = [
        showDomain ? (indicator.domain ? catalog.domains[indicator.domain] : 'Belum dipetakan kepada domain') : '',
        linked.length > 0 ? `${linked.length} inisiatif` : '',
        links.length > 0 ? `${links.length} pautan` : '',
        manage ? (indicator.domain_confirmed ? 'Disahkan JPB' : 'Menunggu JPB') : '',
    ].filter(Boolean).join(' · ');

    return <article className="scroll-mt-24" id={id}>
        <h4>
            <button aria-controls={`${id}-details`} aria-expanded={open} className="flex w-full items-start gap-3 px-4 py-4 text-left hover:bg-slate-800/40 light:hover:bg-slate-50 sm:px-5" onClick={onToggle} type="button">
                <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/10 text-xs font-bold tabular-nums light:bg-red-50 ${accent}`}>{indicator.code}</span>
                <span className="grid min-w-0 flex-1 gap-1">
                    <span className="text-sm font-semibold leading-6">{indicator.name}</span>
                    {indicator.summary && <span className="text-sm font-normal leading-6 text-slate-300 light:text-slate-700">{indicator.summary}</span>}
                    <span className={`text-xs font-normal leading-5 ${muted}`}>{counts}</span>
                    {issues.length > 0 && <span className="text-xs font-semibold text-amber-300 light:text-amber-800">Perlu keputusan JPB</span>}
                </span>
                <ChevronDown aria-hidden className={`mt-1 shrink-0 transition-transform ${open ? 'rotate-180' : ''} ${muted}`} size={17} />
            </button>
        </h4>
        {open && <div className="grid gap-5 border-t border-slate-700 bg-ink-950/40 p-4 light:border-slate-200 light:bg-slate-50 sm:p-5 sm:pl-16" id={`${id}-details`}>
            {editor ?? <>
                {manage && <div className="grid gap-3">
                    {issues.length > 0 && <div className={warning}><p className="font-semibold">Perlu keputusan JPB</p><ul className="mt-1 list-disc pl-5">{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul></div>}
                    {indicator.domain_mapping_note && <p className={`text-sm leading-6 ${muted}`}><strong>Asas domain:</strong> {indicator.domain_mapping_note}</p>}
                    {(onEdit || onConfirm) && <div className="flex flex-wrap gap-2">
                        {onConfirm && indicator.domain && <button className={control} disabled={confirming} onClick={() => onConfirm(!indicator.domain_confirmed)} type="button">{indicator.domain_confirmed ? 'Batalkan pengesahan JPB' : 'Tandakan disahkan JPB'}</button>}
                        {onEdit && <button className={control} onClick={onEdit} type="button">Kemaskini pemetaan & pautan</button>}
                    </div>}
                </div>}
                <div>
                    <h5 className="text-sm font-bold">Inisiatif berkaitan</h5>
                    {linked.length > 0 ? <ul>{linked.map((initiative) => <InitiativeItem catalog={catalog} contextDomain={indicator.domain} initiative={initiative} key={initiative.code} manage={manage} onOpenIndicator={onOpenIndicator} onRecord={onRecord} showIndicators={false} />)}</ul>
                        : <p className={`mt-2 text-sm ${muted}`}>Belum ada inisiatif khusus untuk indikator ini.</p>}
                </div>
                {otherLinks.length > 0 && <div className="grid gap-3"><h5 className="text-sm font-bold">Pautan berkaitan</h5>{manage && <p className={`text-xs ${muted}`}>Inisiatif pemilik pautan ini belum dikenal pasti.</p>}<LinkList links={otherLinks} /></div>}
                {manage && indicator.link_notes && <p className={`whitespace-pre-line text-sm ${muted}`}>Catatan sumber: {indicator.link_notes}</p>}
                {method && <details className="text-sm"><summary className="cursor-pointer font-semibold">Cara indikator ini diukur</summary>
                    <dl className={`mt-3 grid gap-3 leading-6 ${muted}`}>
                        <div><dt className="font-semibold text-slate-200 light:text-slate-800">Yang dikira</dt><dd>{method.measured}</dd></div>
                        <div><dt className="font-semibold text-slate-200 light:text-slate-800">Dibandingkan dengan</dt><dd>{method.compared}</dd></div>
                    </dl>
                </details>}
            </>}
        </div>}
    </article>;
}
