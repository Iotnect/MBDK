import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { saveIndicatorRecord, type IndicatorCatalog, type IndicatorProgram, type IndicatorRecord } from '../services/executiveIndicators';
import { Panel } from './ui';

const inputClass = 'min-w-0 rounded-lg border border-slate-700 bg-ink-950 px-3 py-2 text-sm text-white disabled:opacity-75 light:border-slate-300 light:text-slate-900';
const fieldClass = 'grid min-w-0 content-start gap-1.5 text-sm text-slate-300 light:text-slate-700';

function RecordSelect({ name, label, options, value, locked }: {
    name: string; label: string; options: Record<string, string>; value?: string; locked?: boolean;
}) {
    const id = useId();
    return <div className={fieldClass}>
        <label htmlFor={id}>{label}</label>
        <select className={inputClass} defaultValue={value ?? ''} disabled={locked} id={id} name={name} required>
            <option disabled value="">Pilih {label.toLocaleLowerCase('ms-MY')}</option>
            {Object.entries(options).map(([code, text]) => <option key={code} value={code}>{text}</option>)}
        </select>
    </div>;
}

interface FormProps {
    program: IndicatorProgram;
    year: number;
    catalog: IndicatorCatalog;
    record: IndicatorRecord | null;
    zone: string;
    onSaved: (record: IndicatorRecord) => void;
    onClose: () => void;
}

export function ExecutiveIndicatorForm({ program, year, catalog, record, zone, onSaved, onClose }: FormProps) {
    const formRef = useRef<HTMLFormElement>(null);
    const smart = record && 'code' in record ? record : null;
    const safe = record && 'cases' in record ? record : null;
    const carbon = record && 'zone_key' in record ? record : null;
    const [indicatorCodes, setIndicatorCodes] = useState(smart?.indicator_codes ?? []);
    const [indicatorSearch, setIndicatorSearch] = useState('');
    const [sector, setSector] = useState(carbon?.sector ?? '');
    const [method, setMethod] = useState(carbon?.method ?? '');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const sectorDefinition = catalog.sectors?.[sector];
    const methods = Object.entries(sectorDefinition?.methods ?? {});
    const selectedMethod = method || methods[0]?.[0] || '';
    const filteredIndicators = Object.entries(catalog.indicators ?? {}).filter(([code, label]) =>
        `${code} ${label}`.toLowerCase().includes(indicatorSearch.trim().toLowerCase()));

    useEffect(() => {
        formRef.current?.focus({ preventScroll: true });
        formRef.current?.scrollIntoView({ block: 'start' });
    }, []);

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving) { return; }

        const fields = Object.fromEntries(new FormData(event.currentTarget));
        const identity = smart ? { code: smart.code } : safe ? { area: safe.area, category: safe.category } : carbon ? { zone: carbon.zone, sector } : {};
        const indicators = program === 'smart-city' ? { indicator_codes: indicatorCodes } : {};
        setSaving(true);
        setError('');
        try {
            onSaved(await saveIndicatorRecord(program, { ...fields, ...identity, ...indicators, year }));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Rekod gagal disimpan. Sila cuba semula.');
        } finally {
            setSaving(false);
        }
    }

    return <Panel title={record ? `Kemaskini rekod · ${year}` : `Rekod baharu · ${year}`}>
        <form aria-label="Borang key-in indikator" className="grid scroll-mt-24 gap-4 p-4" onSubmit={save} ref={formRef} tabIndex={-1}>
            <fieldset className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3" disabled={saving}>
                {program === 'smart-city' && <>
                    <label className={fieldClass}>Kod inisiatif
                        <input className={inputClass} defaultValue={smart?.code} maxLength={30} name="code" placeholder="Cth. SG6" readOnly={!!smart} required />
                    </label>
                    <label className={`${fieldClass} lg:col-span-2`}>Nama inisiatif
                        <input className={inputClass} defaultValue={smart?.name} maxLength={255} name="name" required />
                    </label>
                    <RecordSelect label="Domain" name="domain" options={catalog.domains ?? {}} value={smart?.domain} />
                    <RecordSelect label="Status pelaksanaan" name="status" options={catalog.statuses ?? {}} value={smart?.status} />
                    <label className={fieldClass}>Agensi bertanggungjawab
                        <input className={inputClass} defaultValue={smart?.agency ?? ''} maxLength={120} name="agency" />
                    </label>
                    <fieldset className="grid min-w-0 gap-2 rounded-lg border border-slate-700 p-3 sm:col-span-2 lg:col-span-3 light:border-slate-300">
                        <legend className="px-1 text-sm font-medium">Indikator berkaitan · {indicatorCodes.length} dipilih</legend>
                        <label className={fieldClass}>Cari indikator mengikut kod atau nama
                            <input className={inputClass} onChange={(event) => setIndicatorSearch(event.target.value)} type="search" value={indicatorSearch} />
                        </label>
                        <div className="grid max-h-44 gap-2 overflow-y-auto pr-2 md:grid-cols-2">
                            {filteredIndicators.map(([code, label]) => {
                                const number = Number(code);
                                return <label className="flex items-start gap-2 text-sm" key={code}>
                                    <input checked={indicatorCodes.includes(number)} className="mt-1" type="checkbox"
                                        onChange={(event) => {
                                            const checked = event.target.checked;
                                            setIndicatorCodes((current) => checked ? [...current, number] : current.filter((id) => id !== number));
                                        }} />
                                    <span>{code}. {label}</span>
                                </label>;
                            })}
                            {filteredIndicators.length === 0 && <p className="text-sm">Tiada indikator sepadan.</p>}
                        </div>
                    </fieldset>
                </>}
                {program === 'safe-city' && <>
                    <RecordSelect label="Kawasan" locked={!!safe} name="area" options={Object.fromEntries(Object.entries(catalog.areas ?? {}).map(([code, area]) => [code, `${area.label} · ${area.district}`]))} value={safe?.area} />
                    <RecordSelect label="Kategori jenayah" locked={!!safe} name="category" options={Object.fromEntries(Object.entries(catalog.categories ?? {}).map(([code, category]) => [code, category.label]))} value={safe?.category} />
                    <label className={fieldClass}>Bilangan kes setahun
                        <input className={inputClass} defaultValue={safe?.cases} max={2147483647} min={0} name="cases" required step={1} type="number" />
                    </label>
                </>}
                {program === 'low-carbon-city' && <>
                    <label className={fieldClass}>Zon LCC / PBT
                        <input className={inputClass} defaultValue={carbon?.zone ?? zone} maxLength={120} name="zone" readOnly={!!carbon} required />
                    </label>
                    <label className={fieldClass}>Sektor
                        <select aria-label="Sektor" className={inputClass} disabled={!!carbon} name="sector" onChange={(event) => { setSector(event.target.value); setMethod(''); }} required value={sector}>
                            <option disabled value="">Pilih sektor</option>
                            {Object.entries(catalog.sectors ?? {}).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
                        </select>
                    </label>
                    <label className={fieldClass}>Kaedah
                        <select aria-label="Kaedah" className={inputClass} disabled={!sectorDefinition} name="method" onChange={(event) => setMethod(event.target.value)} required value={selectedMethod}>
                            {!sectorDefinition && <option value="">Pilih sektor dahulu</option>}
                            {methods.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                        </select>
                    </label>
                    <label className={fieldClass}>
                        {sectorDefinition ? `${methods.find(([key]) => key === selectedMethod)?.[1] ?? 'Aktiviti tahunan'} (${sectorDefinition.unit})` : 'Aktiviti tahunan'}
                        <input className={inputClass} defaultValue={carbon?.activity_value ?? ''} max={999999999999.999} min={0} name="activity_value" step="0.001" type="number" />
                    </label>
                    <label className={fieldClass}>{sector === 'greenery' ? 'Serapan karbon (tCO₂e)' : 'Pelepasan karbon (tCO₂e)'}
                        <input className={inputClass} defaultValue={carbon?.carbon_tonnes ?? ''} max={999999999999.999} min={0} name="carbon_tonnes" step="0.001" type="number" />
                    </label>
                    <p className="self-end text-sm text-slate-400 light:text-slate-600">Isi nilai aktiviti, angka karbon daripada inventori, atau kedua-duanya.</p>
                </>}
                <label className={`${fieldClass} sm:col-span-2 lg:col-span-3`}>Rujukan sumber (pilihan)
                    <input className={inputClass} defaultValue={record?.source ?? ''} maxLength={240} name="source" />
                </label>
            </fieldset>
            {!record && <p className="text-sm text-slate-400 light:text-slate-600">
                {program === 'smart-city' ? 'Kod inisiatif' : program === 'safe-city' ? 'Kawasan dan kategori' : 'Zon dan sektor'} yang sama akan mengemas kini rekod tahun ini.
            </p>}
            {error && <p className="text-sm text-red-300 light:text-red-700" role="alert">{error}</p>}
            <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                <button className="panel px-3 py-2 text-sm" disabled={saving} onClick={onClose} type="button">Batal</button>
                <button className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={saving} type="submit">
                    <Save aria-hidden size={16} />{saving ? 'Menyimpan…' : 'Simpan rekod'}
                </button>
            </div>
        </form>
    </Panel>;
}
