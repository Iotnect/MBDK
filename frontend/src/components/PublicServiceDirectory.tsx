import { useRef, useState } from 'react';
import { ArrowUpRight, Building2, ChevronDown, Globe, House, MapPinned, Newspaper, Search, Users, X } from 'lucide-react';
import { publicServiceGroups } from '../data/publicServiceLinks';

const categoryIcons = [House, Building2, Globe, Newspaper, MapPinned, Users];

export function PublicServiceDirectory() {
    const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const searchInput = useRef<HTMLInputElement>(null);
    const searchTerms = query.trim().toLocaleLowerCase('ms-MY').split(/\s+/).filter(Boolean);
    const isSearching = searchTerms.length > 0;
    const isExpanded = isSearching || selectedGroup !== null;
    const visibleGroups = publicServiceGroups
        .filter((group) => isSearching || group.id === selectedGroup)
        .map((group) => ({
            ...group,
            sections: group.sections.map((section) => ({
                ...section,
                links: section.links.filter((link) => {
                    const searchText = `${group.label} ${section.label} ${link.label} ${link.description ?? ''}`.toLocaleLowerCase('ms-MY');
                    return searchTerms.every((term) => searchText.includes(term));
                }),
            })).filter((section) => section.links.length > 0),
        }))
        .filter((group) => group.sections.length > 0);
    const resultCount = visibleGroups.reduce((total, group) => total + group.sections.reduce((count, section) => count + section.links.length, 0), 0);

    return (
        <section aria-labelledby="public-hebahan-title" className="scroll-mt-6 border-y border-slate-200 bg-white" id="hebahan">
            <div className="mx-auto max-w-7xl px-5 py-12 md:py-16">
                <div className="flex flex-wrap items-end justify-between gap-5">
                    <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-700">Maklumat & Pautan Rasmi</p>
                        <h2 className="mt-2 text-2xl font-bold text-slate-900" id="public-hebahan-title">Hebahan</h2>
                        <p className="mt-2 text-sm text-slate-600">Pilih kategori atau cari perkhidmatan, maklumat Majlis dan info komuniti.</p>
                    </div>
                    <p className="flex items-center gap-1.5 text-xs text-slate-500"><ArrowUpRight aria-hidden="true" size={14} /> Pautan dibuka dalam tab baharu</p>
                </div>

                <div className="relative mt-7">
                    <label className="sr-only" htmlFor="public-service-search">Cari semua pautan MBDK</label>
                    <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                    <input autoComplete="off" className="min-h-13 w-full rounded-xl border border-slate-300 bg-slate-50 py-3 pl-12 pr-14 text-base text-slate-900 placeholder:text-slate-500 focus-visible:outline-civic-700" id="public-service-search" onChange={(event) => setQuery(event.target.value)} placeholder="Cari cukai, lesen, borang, hospital…" ref={searchInput} type="search" value={query} />
                    {query && <button aria-label="Kosongkan carian" className="absolute right-1 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200" onClick={() => { setQuery(''); searchInput.current?.focus(); }} type="button"><X aria-hidden="true" size={18} /></button>}
                </div>

                <div className="mt-4">
                    <div aria-label="Kategori pautan MBDK" className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3" role="group">
                        {publicServiceGroups.map((group, index) => {
                            const Icon = categoryIcons[index];
                            const isSelected = !isSearching && selectedGroup === group.id;
                            const linkCount = group.sections.reduce((total, section) => total + section.links.length, 0);
                            return <button aria-controls="public-directory-results" aria-expanded={isSelected} aria-pressed={isSelected} className={`flex min-h-18 items-center gap-2 rounded-lg border px-3 py-3 text-left text-sm font-semibold transition-colors sm:gap-3 sm:px-4 ${isSelected ? 'border-civic-700 bg-civic-700 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-civic-700 hover:text-civic-700'}`} key={group.id} onClick={() => { setSelectedGroup(isSelected ? null : group.id); setQuery(''); }} type="button">
                                <Icon aria-hidden="true" className="shrink-0" size={17} />
                                <span className="min-w-0 flex-1">{group.label}<span aria-hidden="true" className={`mt-1 block text-[11px] font-normal ${isSelected ? 'text-white/80' : 'text-slate-500'}`}>{linkCount} pautan</span></span>
                                <ChevronDown aria-hidden="true" className={`shrink-0 transition-transform ${isSelected ? 'rotate-180' : ''}`} size={15} />
                            </button>;
                        })}
                    </div>

                    <div className="min-w-0" id="public-directory-results">
                        <p aria-atomic="true" className={isExpanded ? 'mt-6 text-xs text-slate-500' : 'sr-only'} role="status">{isSearching ? `${resultCount} pautan ditemui merentas semua kategori` : selectedGroup ? `${resultCount} pautan dalam kategori ${visibleGroups[0]?.label}` : 'Pilih kategori untuk melihat pautan hebahan.'}</p>
                        {isExpanded && <div className="mt-4 rounded-xl border border-slate-200 p-4 sm:p-6">
                            <div className="mb-4 flex justify-end">
                                <button className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100" onClick={() => { setSelectedGroup(null); setQuery(''); searchInput.current?.focus(); }} type="button">Tutup senarai pautan <X aria-hidden="true" size={15} /></button>
                            </div>
                            {visibleGroups.length > 0 ? <div className="space-y-8">
                                {visibleGroups.map((group) => <div key={group.id}>
                                    <h3 className="text-lg font-bold text-slate-900">{group.label}</h3>
                                    <p className="mt-1 text-sm text-slate-500">{group.description}</p>
                                    <div className="mt-5 space-y-6">
                                        {group.sections.map((section) => <div key={section.label}>
                                            <h4 className="border-b border-slate-200 pb-2 text-xs font-bold uppercase tracking-wider text-civic-700">{section.label}</h4>
                                            <ul className="mt-1 grid gap-x-5 sm:grid-cols-2">
                                                {section.links.map((link) => <li className="min-w-0 border-b border-slate-100" key={link.label}>
                                                    <a className="group flex min-h-13 items-center justify-between gap-3 rounded-sm px-1 py-3 text-sm leading-6 text-slate-700 hover:bg-red-50 hover:text-civic-700 focus-visible:outline-civic-700" href={link.href} rel="noopener noreferrer" target="_blank">
                                                        <span>{link.label}<span className="sr-only"> (tab baharu)</span></span>
                                                        <ArrowUpRight aria-hidden="true" className="shrink-0 text-slate-400 group-hover:text-civic-700" size={15} />
                                                    </a>
                                                </li>)}
                                            </ul>
                                        </div>)}
                                    </div>
                                </div>)}
                            </div> : <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center">
                                <p className="font-semibold text-slate-900">Tiada pautan ditemui</p>
                                <p className="mt-2 text-sm text-slate-600">Cuba kata kunci lain seperti “lesen”, “borang” atau “klinik”.</p>
                                <button className="mt-4 min-h-11 rounded-lg px-4 py-2 text-sm font-semibold text-civic-700 underline hover:bg-red-50" onClick={() => { setQuery(''); searchInput.current?.focus(); }} type="button">Lihat semula kategori</button>
                            </div>}
                        </div>}
                    </div>
                </div>
            </div>
        </section>
    );
}
