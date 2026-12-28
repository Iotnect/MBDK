import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { retryNote, useAutomaticRetry } from '../services/automaticRetry';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { Download, LayoutGrid, Search } from 'lucide-react';
import { fallbackDomainIcon, smartCityDomains } from '../data/smartCityDomains';
import { readIndicatorReport, type SmartCityInitiative } from '../services/executiveIndicators';
import { confirmSmartCityIndicators, readSmartCityCatalog, reviewIssues, reviewSheetCsv, type CatalogIndicator, type CatalogInitiative, type SmartCityCatalogReport } from '../services/smartCityCatalog';
import { ExecutiveIndicatorForm } from './ExecutiveIndicatorForm';
import { collectLinks, control, frame, IndicatorItem, InitiativeItem, LinkItem, muted } from './SmartCityCatalogItems';
import { SmartCityIndicatorEditor } from './SmartCityIndicatorEditor';

const currentYear = Number(new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date()));
const listStep = 20;

type View = 'indicators' | 'initiatives' | 'links';
type Review = 'all' | 'pending' | 'decision' | 'confirmed';

const viewLabels: Record<View, string> = { indicators: 'Indikator', initiatives: 'Inisiatif', links: 'Pautan' };
const reviewLabels: Record<Review, string> = { all: 'Semua status', pending: 'Menunggu JPB', decision: 'Perlu keputusan', confirmed: 'Disahkan JPB' };

function matches(text: string, words: string[]): boolean {
    const value = text.toLowerCase();
    return words.every((word) => value.includes(word));
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function scrollToStart(element: HTMLElement | null, smooth: boolean): void {
    element?.scrollIntoView({ block: 'start', behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'instant' });
}

export function SmartCityCatalog({ manage = false }: { manage?: boolean }) {
    const [report, setReport] = useState<SmartCityCatalogReport | null>(null);
    const [year, setYear] = useState(currentYear);
    const [attempt, setAttempt] = useState(0);
    const [error, setError] = useState('');
    const [permissionError, setPermissionError] = useState('');
    const [canWrite, setCanWrite] = useState(false);
    const [annualRecords, setAnnualRecords] = useState<SmartCityInitiative[]>([]);
    const [view, setView] = useState<View>('indicators');
    const [review, setReview] = useState<Review>('all');
    const [query, setQuery] = useState('');
    const [limit, setLimit] = useState(listStep);
    const [editing, setEditing] = useState<number | null>(null);
    const [recording, setRecording] = useState<SmartCityInitiative | null>(null);
    const [confirming, setConfirming] = useState(false);
    const [message, setMessage] = useState('');
    const [actionError, setActionError] = useState('');
    const id = useId();
    const navigate = useNavigate();
    const location = useLocation();
    const navigationType = useNavigationType();
    const panel = useRef<HTMLDivElement>(null);
    const domainList = useRef<HTMLDivElement>(null);

    const parameters = new URLSearchParams(location.search);
    const requestedDomain = parameters.get('domain');
    const selected = requestedDomain && (requestedDomain === 'all' || !report || requestedDomain in report.data.domains) ? requestedDomain : manage ? 'all' : null;
    const expanded = Number(parameters.get('indikator')) || null;
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const searching = words.length > 0;
    const selection = `${selected}:${expanded ?? ''}`;
    const previousSelection = useRef(selection);
    const revealTarget = useRef<string | null>(requestedDomain ? selection : null);
    const revealSmoothly = useRef(false);

    useEffect(() => {
        const controller = new AbortController();
        setReport(null); setError(''); setPermissionError(''); setCanWrite(false);
        void Promise.all([
            readSmartCityCatalog(year, controller.signal),
            manage ? readIndicatorReport('smart-city', year, controller.signal).catch((cause: unknown) => {
                if (!controller.signal.aborted) { setPermissionError(cause instanceof Error ? cause.message : 'Hak kemas kini tidak dapat disemak.'); }
                return null;
            }) : Promise.resolve(null),
        ]).then(([catalog, annual]) => {
            if (!controller.signal.aborted) {
                setReport(catalog); setCanWrite(!!annual?.meta.canWrite && catalog.meta.live);
                setAnnualRecords((annual?.data ?? []).filter((record): record is SmartCityInitiative => 'code' in record));
            }
        }).catch((cause: unknown) => {
            if (!controller.signal.aborted) { setError(cause instanceof Error ? cause.message : 'Maklumat Bandar Pintar gagal dimuatkan.'); }
        });
        return () => controller.abort();
    }, [year, attempt, manage]);

    useAutomaticRetry({ failed: !!error, loaded: !!report, retry: () => setAttempt((value) => value + 1) });

    // Fade the existing panel instead of remounting it, which would discard an unsaved staff draft.
    const loaded = report !== null;
    useLayoutEffect(() => {
        if (!loaded || !selected || prefersReducedMotion()) { return; }
        const fade = panel.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease-out' });
        return () => fade?.cancel();
    }, [selected, loaded]);

    // Back and Forward restore a selection from the address, so show its list the same way a click does.
    useEffect(() => {
        if (previousSelection.current === selection) { return; }
        previousSelection.current = selection;
        if (navigationType !== 'POP') { return; }
        setQuery(''); setView('indicators'); setReview('all'); setEditing(null); setRecording(null);
        revealTarget.current = selected ? selection : null;
        revealSmoothly.current = false;
    }, [selection, selected, navigationType]);

    // The chosen list renders below the domain cards, so move the reader to it once it is on the page.
    useEffect(() => {
        if (!report || searching || revealTarget.current !== selection) { return; }
        const element = expanded ? document.getElementById(`${id}-indicator-${expanded}`) : panel.current;
        if (!element) { return; }
        revealTarget.current = null;
        const smooth = revealSmoothly.current;
        // On Back, the browser moves focus to the address fragment after popstate; wait for it to finish.
        requestAnimationFrame(() => {
            scrollToStart(element, smooth);
            element.querySelector<HTMLElement>(expanded ? 'button' : 'h3')?.focus({ preventScroll: true });
        });
    });

    function show(domain: string | null, indicator: number | null, replace = false) {
        const next = new URLSearchParams(location.search);
        if (domain) { next.set('domain', domain); } else { next.delete('domain'); }
        if (indicator) { next.set('indikator', String(indicator)); } else { next.delete('indikator'); }
        const search = next.toString();
        navigate({ search: search ? `?${search}` : '', hash: location.hash }, { replace, preventScrollReset: true });
    }

    function clearMessages() { setMessage(''); setActionError(''); }

    function chooseDomain(domain: string) {
        setQuery(''); setView('indicators'); setLimit(listStep); setEditing(null); setRecording(null); clearMessages();
        revealTarget.current = `${domain}:`;
        revealSmoothly.current = true;
        show(domain, null);
    }

    function openIndicator(indicator: CatalogIndicator) {
        const domain = indicator.domain ?? 'all';
        setQuery(''); setView('indicators'); setReview('all'); setEditing(null); setRecording(null); clearMessages();
        revealTarget.current = `${domain}:${indicator.code}`;
        revealSmoothly.current = true;
        show(domain, indicator.code);
    }

    function toggleIndicator(code: number) {
        setEditing(null);
        show(selected ?? 'all', expanded === code ? null : code, true);
    }

    function replaceIndicators(updated: CatalogIndicator[]) {
        const byCode = new Map(updated.map((indicator) => [indicator.code, indicator]));
        setReport((current) => current && ({ ...current, data: { ...current.data,
            indicators: current.data.indicators.map((indicator) => byCode.get(indicator.code) ?? indicator),
        } }));
    }

    async function confirmIndicators(codes: number[], confirmed: boolean) {
        if (confirming) { return; }
        setConfirming(true); clearMessages();
        try {
            const updated = await confirmSmartCityIndicators(codes, confirmed);
            replaceIndicators(updated);
            setMessage(confirmed ? `${updated.length} indikator ditandakan disahkan JPB.` : 'Pengesahan JPB dibatalkan.');
        } catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Pengesahan gagal disimpan.'); }
        finally { setConfirming(false); }
    }

    function recordStatus(initiative: CatalogInitiative) {
        setEditing(null); clearMessages();
        const annual = annualRecords.find((record) => record.code === initiative.code);
        const indicatorCodes = (catalog?.indicators ?? []).filter((indicator) => indicator.initiative_codes.includes(initiative.code)).map((indicator) => indicator.code);
        setRecording({ ...initiative, indicator_codes: indicatorCodes, id: annual?.id ?? 0, year, status: initiative.status ?? '', source: annual?.source ?? null });
    }

    const catalog = report?.data;
    const initiatives = useMemo(() => new Map((catalog?.initiatives ?? []).map((initiative) => [initiative.code, initiative])), [catalog]);

    const statusYears = report?.meta.status_years ?? [];
    const heading = <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
            <h2 className={manage ? 'text-2xl font-bold' : 'text-3xl font-extrabold tracking-tight'} id={`${id}-title`}>Bandar Pintar Klang</h2>
            <p className={`mt-2 max-w-2xl text-sm leading-6 ${muted}`}>Pilih satu domain untuk melihat perkara yang diukur, inisiatif yang menyokongnya dan pautan perkhidmatan berkaitan.</p>
        </div>
        {(manage || statusYears.length > 0) && <label className={`grid gap-1 text-xs ${muted}`}>Tahun status pelaksanaan<select className={control} onChange={(event) => { setYear(Number(event.target.value)); setRecording(null); clearMessages(); }} value={year}>
            {(manage ? Array.from({ length: currentYear - 1999 }, (_, index) => currentYear - index) : [...new Set([currentYear, ...statusYears])]).map((value) => <option key={value}>{value}</option>)}
        </select></label>}
    </div>;
    const theme = manage ? undefined : 'light';

    if (error || !report || !catalog) {
        return <section aria-labelledby={`${id}-title`} className="grid gap-5 text-slate-100 light:text-slate-900" data-theme={theme}>
            {heading}{error ? <p className={`${frame} p-4`} role="alert">{error} {retryNote}</p> : <p className={`text-sm ${muted}`} role="status">Memuatkan domain dan indikator…</p>}
        </section>;
    }

    const issueCount = (indicator: CatalogIndicator) => indicator.domain_confirmed ? 0 : reviewIssues(indicator, initiatives).length;
    const confirmedCount = catalog.indicators.filter((indicator) => indicator.domain_confirmed).length;
    const decisionCount = catalog.indicators.filter((indicator) => issueCount(indicator) > 0).length;
    const inScope = (domain: string | null) => searching || selected === 'all' || domain === selected;

    const shownIndicators = catalog.indicators.filter((indicator) => inScope(indicator.domain)
        && (!manage || review === 'all' || (review === 'confirmed' ? indicator.domain_confirmed : review === 'pending' ? !indicator.domain_confirmed : issueCount(indicator) > 0))
        && matches([indicator.code, indicator.name, indicator.summary, indicator.domain && catalog.domains[indicator.domain],
            ...indicator.initiative_codes.map((code) => `${code} ${initiatives.get(code)?.name ?? ''}`), ...indicator.links.map((link) => link.label)].join(' '), words));
    const shownInitiatives = catalog.initiatives.filter((initiative) => inScope(initiative.domain)
        && matches(`${initiative.code} ${initiative.source_code} ${initiative.name} ${initiative.agency ?? ''}`, words));
    const shownLinks = collectLinks(catalog.indicators.filter((indicator) => inScope(indicator.domain)), initiatives)
        .filter(({ link, initiatives: owners, indicators }) => matches([link.label, link.url, ...owners.map((owner) => owner.name), ...indicators.map((indicator) => `${indicator.name} ${indicator.summary ?? ''}`)].join(' '), words));
    const totals: Record<View, number> = { indicators: shownIndicators.length, initiatives: shownInitiatives.length, links: shownLinks.length };
    const activeView = totals[view] > 0 ? view : (Object.keys(totals) as View[]).find((key) => searching && totals[key] > 0) ?? view;
    const wide = searching || selected === 'all';
    const expandedPosition = shownIndicators.findIndex((indicator) => indicator.code === expanded) + 1;
    const visible = wide ? Math.max(limit, activeView === 'indicators' ? expandedPosition : 0) : totals[activeView];
    const ready = shownIndicators.filter((indicator) => !indicator.domain_confirmed && issueCount(indicator) === 0);
    const formCatalog = { domains: catalog.domains, statuses: catalog.statuses, indicators: Object.fromEntries(catalog.indicators.map((indicator) => [String(indicator.code), indicator.name])) };
    const title = searching ? `Hasil carian “${query.trim()}”` : selected === 'all' ? 'Semua domain' : catalog.domains[selected ?? ''];
    const cards = [
        ...Object.entries(catalog.domains).map(([code, label]) => ({
            code, label, icon: smartCityDomains[code]?.icon ?? fallbackDomainIcon, summary: smartCityDomains[code]?.summary ?? '', tone: smartCityDomains[code]?.publicTone ?? 'bg-slate-700',
            count: `${catalog.indicators.filter((indicator) => indicator.domain === code).length} indikator · ${catalog.initiatives.filter((initiative) => initiative.domain === code).length} inisiatif`,
        })),
        { code: 'all', label: 'Semua domain', icon: LayoutGrid, tone: 'bg-slate-700', summary: 'Senarai penuh ketujuh-tujuh domain', count: `${catalog.indicators.length} indikator · ${catalog.initiatives.length} inisiatif` },
    ];

    function downloadReviewSheet() {
        if (!catalog) { return; }
        const url = URL.createObjectURL(new Blob([reviewSheetCsv(catalog)], { type: 'text/csv;charset=utf-8' }));
        const anchor = document.createElement('a');
        anchor.href = url; anchor.download = 'semakan-jpb-bandar-pintar.csv'; anchor.click();
        URL.revokeObjectURL(url);
    }

    return <section aria-labelledby={`${id}-title`} className="grid min-w-0 gap-5 text-slate-100 light:text-slate-900" data-theme={theme}>
        {heading}
        {manage && !report.meta.live && <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-300 light:text-amber-900" role="status">Data langsung tidak tersedia. Ini salinan rujukan; suntingan dan status tahunan dimatikan.</p>}
        {manage && permissionError && <p className="text-sm text-amber-300 light:text-amber-800" role="status">{permissionError} Katalog dipaparkan dalam mod bacaan.</p>}
        {manage && <div className={`${frame} grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center`}>
            <div className="grid gap-2">
                <h3 className="text-sm font-bold">Semakan JPB: {confirmedCount} daripada {catalog.indicators.length} indikator disahkan</h3>
                <div aria-hidden className="h-2 overflow-hidden rounded-full bg-slate-800 light:bg-slate-200"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${confirmedCount / catalog.indicators.length * 100}%` }} /></div>
                <p className={`text-sm leading-6 ${muted}`}>{decisionCount} perlu keputusan kerana data Excel tidak konsisten. {catalog.indicators.length - confirmedCount - decisionCount} lagi sedia untuk disahkan.</p>
            </div>
            <button className={`${control} flex w-fit items-center gap-2`} onClick={downloadReviewSheet} type="button"><Download aria-hidden size={15} />Muat turun borang semakan</button>
        </div>}
        <label className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-600 px-4 py-3 focus-within:outline-2 focus-within:outline-cyan-400 light:border-slate-300 light:bg-white light:focus-within:outline-civic-700">
            <Search aria-hidden className={`shrink-0 ${muted}`} size={18} /><span className="sr-only">Cari dalam semua domain</span>
            <input className="w-full min-w-0 bg-transparent text-base outline-none" onChange={(event) => { setQuery(event.target.value); setLimit(listStep); }} placeholder="Cari, contohnya parkir atau banjir" type="search" value={query} />
        </label>
        <div aria-label="Pilihan domain" className="grid scroll-mt-24 grid-cols-2 gap-3 lg:grid-cols-4" ref={domainList} role="group">
            {cards.map(({ code, label, icon: Icon, summary, count, tone }) => {
                const active = !searching && selected === code;
                return <button aria-label={`Pilih domain ${label}`} aria-pressed={active} className={`${frame} flex min-w-0 flex-col gap-2 p-3 text-left hover:border-cyan-500 light:hover:border-civic-700 sm:p-4 ${active ? 'ring-2 ring-cyan-500 light:ring-civic-700' : ''}`} key={code} onClick={() => chooseDomain(code)} type="button">
                    {manage ? <Icon aria-hidden className="text-cyan-300 light:text-civic-700" size={22} /> : <span className={`flex size-11 items-center justify-center rounded-lg text-white ${tone}`}><Icon aria-hidden size={22} /></span>}
                    <span className="text-sm font-bold leading-5">{label}</span>
                    <span className={`hidden text-sm leading-5 sm:block ${muted}`}>{summary}</span>
                    <span className={`mt-auto text-xs leading-5 ${muted}`}>{count}</span>
                </button>;
            })}
        </div>
        {message && <p className="rounded-lg border border-emerald-500/40 p-3 text-sm text-emerald-300 light:text-emerald-800" role="status">{message}</p>}
        {actionError && <p className="rounded-lg border border-red-500/40 p-3 text-sm text-red-300 light:text-red-800" role="alert">{actionError}</p>}
        {recording && canWrite && <ExecutiveIndicatorForm catalog={formCatalog} onClose={() => setRecording(null)} onSaved={() => { setRecording(null); setMessage('Status pelaksanaan berjaya disimpan.'); setAttempt((value) => value + 1); }} program="smart-city" record={recording} year={year} zone="" />}
        {(selected || searching) && <div className={`${frame} scroll-mt-24 overflow-hidden`} ref={panel}>
            <div className="grid gap-4 border-b border-slate-700 p-4 light:border-slate-200 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0"><h3 className="break-words text-lg font-bold outline-none" tabIndex={-1}>{title}</h3>{!searching && selected && smartCityDomains[selected] && <p className={`mt-1 text-sm ${muted}`}>{smartCityDomains[selected].summary}</p>}</div>
                    {searching ? <button className={control} onClick={() => setQuery('')} type="button">Padam carian</button>
                        : <button className={control} onClick={() => { scrollToStart(domainList.current, true); domainList.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true }); }} type="button">Tukar domain</button>}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div aria-label="Jenis senarai" className="flex flex-wrap gap-1" role="group">
                        {(Object.keys(viewLabels) as View[]).map((key) => <button aria-pressed={activeView === key} className={`rounded-lg px-3 py-2 text-sm font-semibold ${activeView === key ? 'bg-cyan-500/15 text-cyan-300 light:bg-red-50 light:text-civic-700' : muted}`} key={key} onClick={() => { setView(key); setLimit(listStep); }} type="button">{viewLabels[key]} ({totals[key]})</button>)}
                    </div>
                    {manage && activeView === 'indicators' && <label className={`flex items-center gap-2 text-sm ${muted}`}>Status semakan<select className={control} onChange={(event) => { setReview(event.target.value as Review); setLimit(listStep); }} value={review}>
                        {(Object.keys(reviewLabels) as Review[]).map((key) => <option key={key} value={key}>{reviewLabels[key]}</option>)}
                    </select></label>}
                </div>
                {canWrite && activeView === 'indicators' && ready.length > 0 && <button className={`${control} w-fit`} disabled={confirming} onClick={() => { if (window.confirm(`Tandakan ${ready.length} indikator dalam senarai ini sebagai disahkan JPB? Indikator yang perlu keputusan tidak termasuk.`)) { void confirmIndicators(ready.map((indicator) => indicator.code), true); } }} type="button">Sahkan {ready.length} indikator yang sedia</button>}
            </div>
            <p aria-live="polite" className="sr-only">{totals[activeView]} {viewLabels[activeView].toLowerCase()} ditemui</p>
            {totals[activeView] === 0 && <p className={`p-5 text-sm leading-6 ${muted}`}>{searching ? 'Tiada padanan. Cuba perkataan lain yang lebih ringkas.' : activeView === 'links' ? 'Belum ada pautan untuk domain ini.' : 'Tiada rekod untuk pilihan ini.'}</p>}
            {activeView === 'indicators' && <div className="divide-y divide-slate-700 light:divide-slate-200">{shownIndicators.slice(0, visible).map((indicator) => <IndicatorItem
                catalog={catalog} confirming={confirming} id={`${id}-indicator-${indicator.code}`} indicator={indicator} initiatives={initiatives} key={indicator.code} manage={manage}
                editor={canWrite && editing === indicator.code ? <SmartCityIndicatorEditor catalog={catalog} indicator={indicator} onClose={() => setEditing(null)} onSaved={(saved) => { replaceIndicators([saved]); setEditing(null); setMessage(`Pemetaan indikator ${saved.code} berjaya disimpan.`); }} /> : null}
                onConfirm={canWrite ? (confirmed) => void confirmIndicators([indicator.code], confirmed) : undefined}
                onEdit={canWrite ? () => { setRecording(null); setEditing(indicator.code); clearMessages(); } : undefined}
                onOpenIndicator={openIndicator} onRecord={canWrite ? recordStatus : undefined} onToggle={() => toggleIndicator(indicator.code)} open={expanded === indicator.code} showDomain={wide}
            />)}</div>}
            {activeView === 'initiatives' && <ul className="px-4 sm:px-5">{shownInitiatives.slice(0, visible).map((initiative) => <InitiativeItem catalog={catalog} contextDomain={wide ? null : selected} initiative={initiative} key={initiative.code} manage={manage} onOpenIndicator={openIndicator} onRecord={canWrite ? recordStatus : undefined} showIndicators />)}</ul>}
            {activeView === 'links' && <ul className="px-4 sm:px-5">{shownLinks.slice(0, visible).map((entry) => <LinkItem entry={entry} key={entry.link.url} onOpenIndicator={openIndicator} />)}</ul>}
            {visible < totals[activeView] && <div className="border-t border-slate-700 p-4 text-center light:border-slate-200"><button className={control} onClick={() => setLimit(visible + listStep)} type="button">Tunjuk {Math.min(listStep, totals[activeView] - visible)} lagi</button></div>}
        </div>}
        {!manage && confirmedCount < catalog.indicators.length && <p className={`text-xs leading-5 ${muted}`}>Padanan domain, inisiatif dan pautan ialah cadangan awal yang masih disemak oleh MBDK.</p>}
        {manage && <p className={`text-xs leading-5 ${muted}`}>Sumber: {report.meta.source}. Status pelaksanaan merujuk tahun {year}.</p>}
    </section>;
}
