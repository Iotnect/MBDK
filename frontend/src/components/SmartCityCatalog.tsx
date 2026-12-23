import { useEffect, useId, useState } from 'react';
import { ChevronDown, ExternalLink, Layers3, Search } from 'lucide-react';
import { readIndicatorReport, type IndicatorRecord, type SmartCityInitiative } from '../services/executiveIndicators';
import { readSmartCityCatalog, safeSmartCityUrl, type CatalogIndicator, type CatalogInitiative, type SmartCityCatalogReport, type SmartCityLink } from '../services/smartCityCatalog';
import { ExecutiveIndicatorForm } from './ExecutiveIndicatorForm';
import { SmartCityIndicatorEditor } from './SmartCityIndicatorEditor';

const currentYear = Number(new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date()));
const pageSize = 10;
const frame = 'rounded-xl border border-slate-700 bg-ink-850 light:border-slate-200 light:bg-white';
const control = 'rounded-lg border border-slate-600 bg-ink-950 px-3 py-2 text-sm text-white light:border-slate-300 light:bg-white light:text-slate-900';
const muted = 'text-slate-400 light:text-slate-600';

function ReferenceLinks({ links }: { links: SmartCityLink[] }) {
    return <ul className="grid gap-2">{links.filter((link) => safeSmartCityUrl(link.url)).map((link, index) => <li key={`${link.url}-${index}`}>
        <a className="inline-flex max-w-full items-start gap-2 break-all text-sm font-semibold text-cyan-300 underline decoration-cyan-500/40 underline-offset-4 light:text-civic-700" href={link.url} rel="noopener noreferrer" target="_blank">
            <ExternalLink aria-hidden size={15} className="mt-0.5 shrink-0" /><span>{link.label}<span className="sr-only"> (tab baharu)</span></span>
        </a>
    </li>)}</ul>;
}

function InitiativeItem({ initiative, catalog, onRecord }: {
    initiative: CatalogInitiative; catalog: SmartCityCatalogReport['data']; onRecord?: (initiative: CatalogInitiative) => void;
}) {
    const links = catalog.indicators.flatMap((indicator) => indicator.links.filter((link) => link.initiative_code === initiative.code));
    const uniqueLinks = links.filter((link, index) => links.findIndex((other) => other.url === link.url) === index);
    return <li className="grid min-w-0 gap-3 border-b border-slate-700/70 py-4 last:border-0 light:border-slate-200 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="grid min-w-0 gap-2">
            <p className="text-sm font-semibold leading-6"><span className={`mr-2 font-mono text-xs ${muted}`}>{initiative.source_code}</span>{initiative.name}</p>
            <p className={`text-xs leading-5 ${muted}`}>{catalog.domains[initiative.domain]} · {initiative.status ? catalog.statuses[initiative.status] ?? initiative.status : 'Status belum direkodkan'}{initiative.agency ? ` · ${initiative.agency}` : ''}</p>
            {initiative.indicator_codes.length > 0 && <p className={`text-xs ${muted}`}>Indikator berkaitan: {initiative.indicator_codes.join(', ')}</p>}
            {uniqueLinks.length > 0 && <ReferenceLinks links={uniqueLinks} />}
        </div>
        {onRecord && <button className={`${control} h-fit text-xs`} onClick={() => onRecord(initiative)} type="button" aria-label={`Kemaskini status ${initiative.source_code}`}>Kemaskini status</button>}
    </li>;
}

export function SmartCityCatalog({ manage = false }: { manage?: boolean }) {
    const [report, setReport] = useState<SmartCityCatalogReport | null>(null);
    const [year, setYear] = useState(currentYear);
    const [attempt, setAttempt] = useState(0);
    const [error, setError] = useState('');
    const [permissionError, setPermissionError] = useState('');
    const [canWrite, setCanWrite] = useState(false);
    const [annualRecords, setAnnualRecords] = useState<SmartCityInitiative[]>([]);
    const [domain, setDomain] = useState('all');
    const [listOpen, setListOpen] = useState(manage);
    const [view, setView] = useState<'indicators' | 'initiatives'>('indicators');
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(1);
    const [expanded, setExpanded] = useState<number | null>(null);
    const [editing, setEditing] = useState<CatalogIndicator | null>(null);
    const [recording, setRecording] = useState<SmartCityInitiative | null>(null);
    const [message, setMessage] = useState('');
    const id = useId();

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

    function chooseDomain(value: string) { setDomain(value); setListOpen(true); setPage(1); setExpanded(null); setEditing(null); setRecording(null); setMessage(''); }

    function toggleDomain(value: string) {
        if (listOpen && domain === value) {
            setListOpen(false); setExpanded(null); setEditing(null); setRecording(null); setMessage('');
            return;
        }
        chooseDomain(value);
    }

    function savedIndicator(indicator: CatalogIndicator) {
        setReport((current) => current && ({ ...current, data: { ...current.data,
            indicators: current.data.indicators.map((item) => item.code === indicator.code ? indicator : item),
            initiatives: current.data.initiatives.map((item) => ({ ...item, indicator_codes: [
                ...item.indicator_codes.filter((code) => code !== indicator.code),
                ...(indicator.initiative_codes.includes(item.code) ? [indicator.code] : []),
            ].sort((a, b) => a - b) })),
        } }));
        setEditing(null); setMessage(`Pemetaan indikator ${indicator.code} berjaya disimpan.`);
    }

    function recordStatus(initiative: CatalogInitiative) {
        setEditing(null); setMessage('');
        const annual = annualRecords.find((record) => record.code === initiative.code);
        setRecording({ ...initiative, id: annual?.id ?? 0, year, status: initiative.status ?? '', source: annual?.source ?? null });
    }

    const heading = <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300 light:text-civic-700"><Layers3 aria-hidden size={16} />Bandar Pintar Klang</p><h2 className="mt-2 text-2xl font-bold" id={`${id}-title`}>Domain Bandar Pintar</h2><p className={`mt-2 max-w-2xl text-sm leading-6 ${muted}`}>Terokai indikator, inisiatif berkaitan dan pautan perkhidmatan mengikut tujuh domain.</p></div>
        <label className={`grid gap-1 text-xs ${muted}`}>Tahun status pelaksanaan<select className={control} value={year} onChange={(event) => { setYear(Number(event.target.value)); setRecording(null); setMessage(''); }}>
            {Array.from({ length: currentYear - 1999 }, (_, index) => currentYear - index).map((value) => <option key={value}>{value}</option>)}
        </select></label>
    </div>;

    if (error || !report) {
        return <section aria-labelledby={`${id}-title`} className="grid gap-5 text-slate-100 light:text-slate-900" data-theme={manage ? undefined : 'light'}>
            {heading}{error ? <div className={`${frame} flex flex-wrap items-center gap-3 p-4`}><p role="alert">{error}</p><button className={control} onClick={() => setAttempt((value) => value + 1)} type="button">Cuba semula katalog</button></div> : <p className={`text-sm ${muted}`} role="status">Memuatkan domain dan indikator…</p>}
        </section>;
    }

    const { data: catalog } = report;
    const unmapped = catalog.indicators.filter((indicator) => !indicator.domain).length;
    const pending = catalog.indicators.filter((indicator) => !indicator.domain_confirmed).length;
    const search = query.trim().toLowerCase();
    const filteredIndicators = catalog.indicators.filter((indicator) =>
        (domain === 'all' || (domain === 'unmapped' ? !indicator.domain : indicator.domain === domain)) &&
        `${indicator.code} ${indicator.name} ${indicator.initiative_codes.join(' ')} ${catalog.initiatives.filter((item) => indicator.initiative_codes.includes(item.code)).map((item) => item.name).join(' ')}`.toLowerCase().includes(search));
    const filteredInitiatives = catalog.initiatives.filter((initiative) =>
        (domain === 'all' || initiative.domain === domain) && `${initiative.code} ${initiative.name}`.toLowerCase().includes(search));
    const total = view === 'indicators' ? filteredIndicators.length : filteredInitiatives.length;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const activePage = Math.min(page, pages);
    const offset = (activePage - 1) * pageSize;
    const formCatalog = { domains: catalog.domains, statuses: catalog.statuses, indicators: Object.fromEntries(catalog.indicators.map((indicator) => [String(indicator.code), indicator.name])) };

    return <section aria-labelledby={`${id}-title`} className="grid min-w-0 gap-5 text-slate-100 light:text-slate-900" data-theme={manage ? undefined : 'light'}>
        {heading}
        <p className={`text-sm ${muted}`}><strong className="text-slate-100 light:text-slate-900">{Object.keys(catalog.domains).length}</strong> domain <span className="mx-2">/</span><strong className="text-slate-100 light:text-slate-900">{catalog.indicators.length}</strong> indikator <span className="mx-2">/</span><strong className="text-slate-100 light:text-slate-900">{catalog.initiatives.length}</strong> inisiatif</p>
        {!report.meta.live && <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-300 light:text-amber-900" role="status">Salinan rujukan Excel. Sambungan data langsung tidak tersedia; status tahunan dan kemas kini terkini tidak dipaparkan.</p>}
        {pending > 0 && <p className={`rounded-lg border border-slate-700 p-3 text-sm leading-6 light:border-slate-200 ${muted}`}><strong>{pending} pemetaan domain belum disahkan JPB.</strong> {unmapped > 0 ? `${unmapped} indikator belum dipetakan. ` : 'Semua indikator telah dipetakan. '}Domain inisiatif kekal mengikut senarai sumber.</p>}
        <div aria-label="Pilihan tujuh domain" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(catalog.domains).map(([code, label]) => {
                const indicatorCount = catalog.indicators.filter((indicator) => indicator.domain === code).length;
                const initiativeCount = catalog.initiatives.filter((initiative) => initiative.domain === code).length;
                const open = listOpen && domain === code;
                return <button aria-label={`Pilih domain ${label}`} aria-expanded={open} aria-controls={`${id}-domain-content`} className={`${frame} grid min-h-28 gap-3 p-4 text-left transition-colors hover:border-cyan-500 light:hover:border-civic-700 ${open ? 'ring-2 ring-cyan-500 light:ring-civic-700' : ''}`} key={code} onClick={() => toggleDomain(code)} type="button">
                    <span className="flex items-start justify-between gap-3"><span className="text-sm font-bold">{label}</span><ChevronDown aria-hidden className={`mt-0.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''} ${muted}`} size={18} /></span><span className={`text-xs ${muted}`}>{indicatorCount} indikator · {initiativeCount} inisiatif</span>
                </button>;
            })}
        </div>
        {manage && permissionError && <p className="text-sm text-amber-300 light:text-amber-800" role="status">{permissionError} Katalog dipaparkan dalam mod bacaan.</p>}
        {message && <p className="rounded-lg border border-emerald-500/40 p-3 text-sm text-emerald-300 light:text-emerald-800" role="status">{message}</p>}
        {editing && canWrite && <SmartCityIndicatorEditor catalog={catalog} indicator={editing} key={editing.code} onClose={() => setEditing(null)} onSaved={savedIndicator} />}
        {recording && canWrite && <ExecutiveIndicatorForm catalog={formCatalog} record={recording} year={year} program="smart-city" zone="" onClose={() => setRecording(null)} onSaved={(_record: IndicatorRecord) => { setRecording(null); setMessage('Status pelaksanaan berjaya disimpan.'); setAttempt((value) => value + 1); }} />}
        <div className={`${frame} overflow-hidden`} id={`${id}-domain-content`} hidden={!listOpen}>
            <div className="grid gap-4 border-b border-slate-700 p-4 light:border-slate-200 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-base font-bold">{domain === 'all' ? 'Semua domain' : domain === 'unmapped' ? 'Indikator belum dipetakan' : catalog.domains[domain]}</h3>
                    <div className="flex flex-wrap gap-2">
                        <button aria-pressed={domain === 'all'} className={`${control} text-xs`} onClick={() => chooseDomain('all')} type="button">Semua domain</button>
                        <button aria-pressed={domain === 'unmapped'} className={`${control} text-xs`} onClick={() => { chooseDomain('unmapped'); setView('indicators'); }} type="button">Belum dipetakan ({unmapped})</button>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex flex-wrap gap-2" aria-label="Jenis senarai Bandar Pintar">
                        <button aria-pressed={view === 'indicators'} className={`rounded-lg px-3 py-2 text-sm font-semibold ${view === 'indicators' ? 'bg-cyan-500/15 text-cyan-300 light:bg-red-50 light:text-civic-700' : muted}`} onClick={() => { setView('indicators'); setPage(1); }} type="button">Indikator</button>
                        <button aria-pressed={view === 'initiatives'} disabled={domain === 'unmapped'} className={`rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-40 ${view === 'initiatives' ? 'bg-cyan-500/15 text-cyan-300 light:bg-red-50 light:text-civic-700' : muted}`} onClick={() => { setView('initiatives'); setPage(1); }} type="button">Senarai inisiatif</button>
                    </div>
                    <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 light:border-slate-300"><Search aria-hidden className={`shrink-0 ${muted}`} size={16} /><span className="sr-only">Cari indikator atau inisiatif</span><input className="w-full min-w-0 bg-transparent text-sm outline-none" onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Cari kod atau nama" type="search" value={query} /></label>
                </div>
                <p aria-live="polite" className={`text-xs ${muted}`}>{total === 0 ? 'Tiada rekod sepadan' : `${offset + 1}–${Math.min(offset + pageSize, total)} daripada ${total} ${view === 'indicators' ? 'indikator' : 'inisiatif'}`}</p>
            </div>
            {total === 0 && <div className={`grid gap-2 p-5 text-sm leading-6 ${muted}`}><p>{view === 'indicators' && domain !== 'all' && !search ? 'Belum ada indikator dipetakan kepada domain ini.' : 'Tiada rekod ditemui. Cuba nama atau kod lain.'}</p>{domain !== 'all' && view === 'indicators' && <p>Inisiatif domain boleh dilihat melalui “Senarai inisiatif”. Pemetaan indikator akan dikemas kini selepas semakan JPB.</p>}</div>}
            {view === 'initiatives' ? <ul className="px-4 sm:px-5">{filteredInitiatives.slice(offset, offset + pageSize).map((initiative) => <InitiativeItem catalog={catalog} initiative={initiative} key={initiative.code} onRecord={canWrite ? recordStatus : undefined} />)}</ul> :
                <div className="divide-y divide-slate-700 light:divide-slate-200">{filteredIndicators.slice(offset, offset + pageSize).map((indicator) => {
                    const open = expanded === indicator.code;
                    const unassignedLinks = indicator.links.filter((link) => !link.initiative_code);
                    return <article key={indicator.code}>
                        <button aria-controls={`${id}-indicator-${indicator.code}`} aria-expanded={open} className="flex w-full items-start gap-3 px-4 py-4 text-left hover:bg-slate-800/40 light:hover:bg-slate-50 sm:px-5" onClick={() => setExpanded(open ? null : indicator.code)} type="button">
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/10 font-mono text-xs font-bold text-cyan-300 light:bg-red-50 light:text-civic-700">{indicator.code}</span>
                            <span className="grid min-w-0 flex-1 gap-2"><span className="text-sm font-semibold leading-6">{indicator.name}</span><span className={`text-xs leading-5 ${muted}`}>{indicator.domain ? `${catalog.domains[indicator.domain]} · ${indicator.domain_confirmed ? 'Disahkan JPB' : 'Pemetaan sementara · menunggu JPB'}` : 'Belum dipetakan kepada domain'}<span className="mx-2">/</span>{indicator.initiative_codes.length} inisiatif</span></span>
                            <ChevronDown aria-hidden className={`mt-1 shrink-0 transition-transform ${open ? 'rotate-180' : ''} ${muted}`} size={17} />
                        </button>
                        {open && <div className="grid gap-5 border-t border-slate-700 bg-ink-950/40 p-4 light:border-slate-200 light:bg-slate-50 sm:p-5" id={`${id}-indicator-${indicator.code}`}>
                            <div className="flex flex-wrap items-center justify-between gap-3"><h4 className="text-sm font-bold">Inisiatif berkaitan · indikator {indicator.code}</h4>{canWrite && <button className={control} onClick={() => { setRecording(null); setEditing(indicator); setMessage(''); }} type="button">Kemaskini pemetaan & pautan</button>}</div>
                            {indicator.domain_mapping_note && <p className={`rounded-lg border border-slate-700 p-3 text-sm leading-6 light:border-slate-200 ${muted}`}><strong>Asas pemetaan{indicator.domain_confirmed ? '' : ' sementara'}:</strong> {indicator.domain_mapping_note}</p>}
                            <ul>{indicator.initiative_codes.map((code) => catalog.initiatives.find((item) => item.code === code)).filter((item): item is CatalogInitiative => !!item).map((initiative) => <InitiativeItem catalog={catalog} initiative={initiative} key={initiative.code} onRecord={canWrite ? recordStatus : undefined} />)}</ul>
                            {indicator.initiative_codes.length === 0 && <p className={`text-sm ${muted}`}>Tiada inisiatif dipautkan setakat ini.</p>}
                            {indicator.unresolved_codes.length > 0 && <p className="rounded-lg border border-amber-500/40 p-3 text-sm text-amber-300 light:text-amber-900">Rujukan inisiatif {indicator.unresolved_codes.join(', ')} dalam Excel belum dikenal pasti dan menunggu semakan.</p>}
                            <div className="grid gap-3"><h4 className="text-sm font-bold">Pautan rujukan indikator</h4>{unassignedLinks.length > 0 ? <><p className={`text-xs ${muted}`}>Pautan sumber ini belum dipadankan kepada inisiatif tertentu.</p><ReferenceLinks links={unassignedLinks} /></> : <p className={`text-sm ${muted}`}>{indicator.links.length ? 'Pautan telah dipaparkan pada inisiatif pemiliknya.' : 'Pautan belum disediakan.'}</p>}{indicator.link_notes && <p className={`whitespace-pre-line text-sm ${muted}`}>Catatan sumber: {indicator.link_notes}</p>}</div>
                            {indicator.description && <details className={`text-sm ${muted}`}><summary className="cursor-pointer font-semibold">Kaedah dan butiran indikator</summary><p className="mt-3 whitespace-pre-line leading-6">{indicator.description}</p></details>}
                        </div>}
                    </article>;
                })}</div>}
            {pages > 1 && <nav aria-label="Halaman senarai Bandar Pintar" className="flex items-center justify-between gap-3 border-t border-slate-700 p-4 light:border-slate-200 sm:px-5"><button className={`${control} disabled:opacity-40`} disabled={activePage === 1} onClick={() => { setPage(activePage - 1); setExpanded(null); }} type="button">Sebelumnya</button><span className={`text-xs ${muted}`}>{activePage} / {pages}</span><button className={`${control} disabled:opacity-40`} disabled={activePage === pages} onClick={() => { setPage(activePage + 1); setExpanded(null); }} type="button">Seterusnya</button></nav>}
        </div>
        <p className={`text-xs leading-5 ${muted}`}>Sumber: {report.meta.source} · Domain indikator dan domain inisiatif diurus secara berasingan. Status pelaksanaan merujuk tahun {year}.</p>
    </section>;
}
