export interface FacilityCategory {
    id: string;
    label: string;
    /** The marker's outline as an SVG path in a 24 × 24 box, unlike any other in its group. Routes and roads are lines and have none. */
    shape?: string;
    corridor?: boolean;
}
export interface FacilityGroup { label: string; color: string; categories: FacilityCategory[] }

/** The 38 sublayers of the council's DATA KEMUDAHAN AWAM service. Corridors are long strips, so they get no centre marker. */
export const facilityGroups: FacilityGroup[] = [
    { label: 'Keselamatan & kesihatan', color: '#dc2626', categories: [
        { id: 'balai-polis', label: 'Balai polis', shape: 'M12 1.5 21 5v7c0 5.5-4 9-9 10.5C7 21 3 17.5 3 12V5z' },
        { id: 'balai-bomba', label: 'Balai bomba', shape: 'M13 1c1 4 7 7 7 13.5a8 8 0 0 1-16 0C4 11 6 9 7 6.5c1.5 1 2.2 2.3 2.5 4C12 8 13.5 5 13 1z' },
        { id: 'hospital', label: 'Hospital', shape: 'M8.5 2h7v6.5H22v7h-6.5V22h-7v-6.5H2v-7h6.5z' },
        { id: 'klinik-kesihatan', label: 'Klinik kesihatan', shape: 'M12 21.5 3.2 12.7a5.7 5.7 0 0 1 8.1-8.1l.7.7.7-.7a5.7 5.7 0 0 1 8.1 8.1z' },
        { id: 'apam', label: 'APAM (Pertahanan Awam)', shape: 'M12 2 23 21.5H1z' },
        { id: 'aadk', label: 'AADK (Antidadah)', shape: 'M7.5 2h9L22 7.5v9L16.5 22h-9L2 16.5v-9z' },
    ] },
    { label: 'Pendidikan & komuniti', color: '#7c3aed', categories: [
        { id: 'sekolah', label: 'Sekolah', shape: 'M12 3.5 23.5 9 12 14.5.5 9zM5 12.8l7 3.4 7-3.4v4.7c-3.5 3.5-10.5 3.5-14 0z' },
        { id: 'dewan-komuniti', label: 'Dewan komuniti / serbaguna', shape: 'M12 2 23 11.5h-3V22H4V11.5H1zM9.5 22v-6h5v6z' },
    ] },
    { label: 'Rumah ibadat & perkuburan', color: '#0f766e', categories: [
        { id: 'masjid', label: 'Masjid', shape: 'M12 1c.6 2.5 8 5 8 10.5 0 1-.3 1.8-.8 2.5H22v8H2v-8h2.8c-.5-.7-.8-1.5-.8-2.5C4 6 11.4 3.5 12 1zM9.5 22v-3.5a2.5 2.5 0 0 1 5 0V22z' },
        { id: 'surau', label: 'Surau', shape: 'M15.5 2.2A10 10 0 1 0 21.8 15 8 8 0 1 1 15.5 2.2z' },
        { id: 'rumah-ibadat-bukan-islam', label: 'Rumah ibadat bukan Islam', shape: 'M12 1 23 12 12 23 1 12z' },
        { id: 'perkuburan-islam', label: 'Perkuburan Islam', shape: 'M6 3l3.5 4.5V18h5V7.5L18 3l3.5 4.5V18H23v4H1v-4h1.5V7.5z' },
        { id: 'perkuburan-bukan-islam', label: 'Perkuburan bukan Islam', shape: 'M5.5 18V9a6.5 6.5 0 0 1 13 0v9H22v4H2v-4z' },
    ] },
    { label: 'Pasar & penjaja', color: '#c2410c', categories: [
        { id: 'pasar-awam', label: 'Pasar awam', shape: 'M3 8h4.5a4.5 4.5 0 0 1 9 0H21l1.5 14h-21zM9.8 8h4.4a2.2 2.2 0 0 0-4.4 0z' },
        { id: 'tapak-gerai', label: 'Tapak gerai', shape: 'M3.5 2h17L23 9.5a3 3 0 0 1-2.5 2.5V22h-17V12A3 3 0 0 1 1 9.5zM6.5 13h11v5h-11z' },
        { id: 'tapak-penjaja', label: 'Tapak penjaja', shape: 'M12 2a10.5 10.5 0 0 1 10.5 11h-9.2v6a3.3 3.3 0 0 1-6.6 0h2.6a.7.7 0 0 0 1.4 0v-6H1.5A10.5 10.5 0 0 1 12 2z' },
    ] },
    { label: 'Pengangkutan awam', color: '#1d4ed8', categories: [
        { id: 'hentian-bas', label: 'Hentian bas Smart Selangor', shape: 'M12 1a7 7 0 0 1 1.5 13.8V20H17v3H7v-3h3.5v-5.2A7 7 0 0 1 12 1z' },
        { id: 'bas-smart-selangor', label: 'Laluan bas Smart Selangor' },
        { id: 'bas-komersial', label: 'Jaringan bas komersial' },
        { id: 'terminal', label: 'Terminal hentian', shape: 'M12 1.5 21.5 7v10L12 22.5 2.5 17V7z' },
        { id: 'stesen-komuter', label: 'Stesen Komuter', shape: 'M8 1.5h8a4 4 0 0 1 4 4V14a4 4 0 0 1-2.6 3.7L21 22.5h-4L14.5 19h-5L7 22.5H3l3.6-4.8A4 4 0 0 1 4 14V5.5a4 4 0 0 1 4-4zM7 6v5h10V6z' },
        { id: 'ktmb', label: 'Laluan KTMB' },
        { id: 'stesen-lrt3', label: 'Stesen LRT3', shape: 'M1 5h13c5 0 9 5 9 9.5 0 2-1.5 3.5-3.5 3.5H1zM4 8.5v4h4v-4zM10.5 8.5v4h4v-4z' },
        { id: 'lrt3', label: 'Laluan LRT3' },
        { id: 'ecrl', label: 'Laluan ECRL' },
        { id: 'jeti-pelabuhan', label: 'Jeti pelabuhan', shape: 'M11 1.5V14H3.5zM13 4.5 20 14h-7zM1.5 16h21L19 22H5z' },
    ] },
    { label: 'Jalan utama', color: '#a16207', categories: [
        { id: 'lebuhraya', label: 'Lebuh raya' },
        { id: 'lebuhraya-wce', label: 'Lebuh raya WCE' },
        { id: 'jalan-persekutuan', label: 'Jalan persekutuan' },
        { id: 'jalan-negeri', label: 'Jalan negeri' },
    ] },
    { label: 'Utiliti & infrastruktur', color: '#475569', categories: [
        { id: 'pencawang-elektrik', label: 'Pencawang elektrik TNB', shape: 'M14 1 3.5 13.5H11L9.5 23 20.5 9.5H13z' },
        { id: 'rintis-tnb', label: 'Talian rintis TNB', corridor: true },
        { id: 'tangki-air', label: 'Tangki air', shape: 'M12 1.5c4.5 5.5 7.5 9 7.5 13a7.5 7.5 0 0 1-15 0c0-4 3-7.5 7.5-13z' },
        { id: 'kolam-tadahan', label: 'Kolam tadahan', shape: 'M1 5.5c3-3.5 6-3.5 9-1s5 2.5 7 0 4-2 6-.5v5c-2-1.5-3.5-1-5.5 1s-5 2-8 0-5-2-8.5 1.5zM1 15.5c3-3.5 6-3.5 9-1s5 2.5 7 0 4-2 6-.5v5c-2-1.5-3.5-1-5.5 1s-5 2-8 0-5-2-8.5 1.5z' },
        { id: 'pembentungan', label: 'Pembentungan', shape: 'M12 1.5a10.5 10.5 0 1 1 0 21 10.5 10.5 0 0 1 0-21zM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z' },
        { id: 'paip-gas', label: 'Laluan paip gas', corridor: true },
        { id: 'telco', label: 'Telekomunikasi', shape: 'M12 22.5.8 8.5a16 16 0 0 1 22.4 0z' },
        { id: 'hidrografi', label: 'Pusat hidrografi', shape: 'M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3z' },
    ] },
];
