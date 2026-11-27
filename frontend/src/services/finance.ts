export const financeCategories: Record<string, string> = {
    tax: 'Hasil Cukai', non_tax: 'Hasil Bukan Cukai', operating: 'Belanja Mengurus', development: 'Belanja Pembangunan', compound: 'Kutipan Kompaun',
};
export interface FinancialEntry {
    id: number; report_date: string; category: string; estimate: string; actual: string; source: string; author: string; created_at: string;
}
export interface Comparison { name: string; estimate: number | null; actual: number | null; date?: string; source?: string }
export interface FinancialReport {
    revenue: Comparison[]; expenditure: Comparison[]; compound: number | null;
    revenueEstimate: number | null; revenueActual: number | null; expenditureEstimate: number | null; expenditureActual: number | null;
    source: string; receivedAt: string; cutoff: string; notices: string[];
}
type Row = Record<string, unknown>;
export function datasetRows(data: Row[], key: string): Row[] {
    const value = data.find((row) => key in row)?.[key];
    if (!Array.isArray(value)) { return []; }
    return value.flatMap((row: Row) => Array.isArray(row.json) ? row.json as Row[] : [row]);
}
function numeric(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
export function skbReport(summary: Row[], receipts: Row[], compound: Row[], cutoff: string): FinancialReport {
    const revenue = datasetRows(summary, 'anggaranJumlahHasil')[0];
    const expenditure = datasetRows(summary, 'anggaranJumlahBelanja')[0];
    if (!revenue || numeric(revenue.total) === null || numeric(revenue.allocation) === null || !expenditure || numeric(expenditure.total_budget) === null || numeric(expenditure.total_expenditure) === null) {
        throw new Error('Respons ringkasan SKB tidak mengandungi metrik kewangan yang diperlukan.');
    }
    const categories = datasetRows(receipts, 'pecahanKutipanByCat').map((row) => ({ name: String(row.ktrgn_kodumum ?? 'Kategori hasil'), estimate: numeric(row.allocation), actual: numeric(row.total) }));
    return {
        revenue: categories.length ? categories : [{ name: 'Jumlah hasil', estimate: numeric(revenue.allocation), actual: numeric(revenue.total) }],
        expenditure: [{ name: 'Jumlah belanja', estimate: numeric(expenditure.total_budget), actual: numeric(expenditure.total_expenditure) }],
        compound: numeric(datasetRows(compound, 'dataCard')[0]?.total),
        revenueEstimate: numeric(revenue.allocation), revenueActual: numeric(revenue.total), expenditureEstimate: numeric(expenditure.total_budget), expenditureActual: numeric(expenditure.total_expenditure),
        source: 'SKB EIS', receivedAt: new Date().toISOString(), cutoff,
        notices: ['Pecahan belanja mengurus dan pembangunan belum tersedia: endpoint perbelanjaan dalam dokumen bertindih dengan terimaan bukan hasil. Graf SKB menunjukkan jumlah belanja sahaja.'],
    };
}
export function manualReport(entries: FinancialEntry[], cutoff: string, demo: boolean): FinancialReport {
    const selected = Object.keys(financeCategories).flatMap((category) => {
        const row = entries.filter((entry) => entry.category === category && entry.report_date <= cutoff && entry.report_date.slice(0, 4) === cutoff.slice(0, 4))
            .sort((a, b) => b.report_date.localeCompare(a.report_date) || b.id - a.id)[0];
        return row ? [row] : [];
    });
    const comparison = (category: string): Comparison => {
        const row = selected.find((entry) => entry.category === category);
        return { name: financeCategories[category], estimate: row ? Number(row.estimate) : null, actual: row ? Number(row.actual) : null, date: row?.report_date, source: row?.source };
    };
    const revenue = ['tax', 'non_tax'].map(comparison);
    const expenditure = ['operating', 'development'].map(comparison);
    const sum = (rows: Comparison[], field: 'estimate' | 'actual') => rows.every((row) => row[field] !== null) ? rows.reduce((total, row) => total + Math.round(row[field]! * 100), 0) / 100 : null;
    return { revenue, expenditure, compound: selected.find((row) => row.category === 'compound') ? Number(selected.find((row) => row.category === 'compound')!.actual) : null,
        revenueEstimate: sum(revenue, 'estimate'), revenueActual: sum(revenue, 'actual'), expenditureEstimate: sum(expenditure, 'estimate'), expenditureActual: sum(expenditure, 'actual'),
        source: demo ? 'Demo setempat · key-in' : 'Laporan rasmi · key-in', receivedAt: new Date().toISOString(), cutoff,
        notices: ['Nilai sebenar ialah jumlah terkumpul dari awal tahun sehingga tarikh rekod. Rekod terkini setiap kategori digunakan; semakan terdahulu tidak dijumlahkan semula. Kompaun dilapor berasingan dan tidak ditambah semula kepada hasil. Jumlah yang belum lengkap dipaparkan sebagai tidak tersedia.'],
    };
}
export const money = (value: number | null) => value === null ? 'Tidak tersedia' : `RM ${value.toLocaleString('ms-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function exportFinancialReport(report: FinancialReport): void {
    const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
    const table = (title: string, rows: Comparison[]) => `<h2>${title}</h2><table><tr><th>Kategori</th><th>Anggaran tahunan</th><th>Sebenar terkumpul</th><th>Tarikh rekod</th><th>Sumber</th></tr>${rows.map((row) => `<tr><td>${escape(row.name)}</td><td>${money(row.estimate)}</td><td>${money(row.actual)}</td><td>${escape(row.date ?? report.cutoff)}</td><td>${escape(row.source ?? report.source)}</td></tr>`).join('')}</table>`;
    const html = `<!doctype html><html lang="ms"><meta charset="utf-8"><title>Laporan Hasil dan Belanja MBDK</title><style>body{font:16px Arial;margin:40px;color:#182536}table{border-collapse:collapse;width:100%}td,th{border:1px solid #637184;padding:10px;text-align:left}h1{font-size:24px}</style><h1>Laporan Hasil &amp; Belanja MBDK</h1><p>Sumber: ${escape(report.source)}. Tarikh potong: ${escape(report.cutoff)}.</p><p>Dijana: ${new Date().toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur' })}</p><p>Anggaran hasil: ${money(report.revenueEstimate)}. Hasil sebenar: ${money(report.revenueActual)}.</p><p>Belanja sebenar: ${money(report.expenditureActual)}. Baki peruntukan: ${money(report.expenditureEstimate === null || report.expenditureActual === null ? null : report.expenditureEstimate - report.expenditureActual)}.</p><p>Kutipan kompaun: ${money(report.compound)}.</p>${table('Hasil: Anggaran vs Sebenar', report.revenue)}${table('Belanja: Anggaran vs Sebenar', report.expenditure)}${report.notices.map((notice) => `<p>${escape(notice)}</p>`).join('')}</html>`;
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `Laporan-Hasil-Belanja-${report.cutoff}.html`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
