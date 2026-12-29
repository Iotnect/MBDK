export interface FacilityCategory { id: string; label: string; corridor?: boolean }
export interface FacilityGroup { label: string; color: string; categories: FacilityCategory[] }

/** The 38 sublayers of the council's DATA KEMUDAHAN AWAM service. Corridors are long strips, so they get no centre marker. */
export const facilityGroups: FacilityGroup[] = [
    { label: 'Keselamatan & kesihatan', color: '#dc2626', categories: [
        { id: 'balai-polis', label: 'Balai polis' }, { id: 'balai-bomba', label: 'Balai bomba' }, { id: 'hospital', label: 'Hospital' },
        { id: 'klinik-kesihatan', label: 'Klinik kesihatan' }, { id: 'apam', label: 'APAM (Pertahanan Awam)' }, { id: 'aadk', label: 'AADK (Antidadah)' },
    ] },
    { label: 'Pendidikan & komuniti', color: '#7c3aed', categories: [
        { id: 'sekolah', label: 'Sekolah' }, { id: 'dewan-komuniti', label: 'Dewan komuniti / serbaguna' },
    ] },
    { label: 'Rumah ibadat & perkuburan', color: '#0f766e', categories: [
        { id: 'masjid', label: 'Masjid' }, { id: 'surau', label: 'Surau' }, { id: 'rumah-ibadat-bukan-islam', label: 'Rumah ibadat bukan Islam' },
        { id: 'perkuburan-islam', label: 'Perkuburan Islam' }, { id: 'perkuburan-bukan-islam', label: 'Perkuburan bukan Islam' },
    ] },
    { label: 'Pasar & penjaja', color: '#c2410c', categories: [
        { id: 'pasar-awam', label: 'Pasar awam' }, { id: 'tapak-gerai', label: 'Tapak gerai' }, { id: 'tapak-penjaja', label: 'Tapak penjaja' },
    ] },
    { label: 'Pengangkutan awam', color: '#1d4ed8', categories: [
        { id: 'hentian-bas', label: 'Hentian bas Smart Selangor' }, { id: 'bas-smart-selangor', label: 'Laluan bas Smart Selangor' },
        { id: 'bas-komersial', label: 'Jaringan bas komersial' }, { id: 'terminal', label: 'Terminal hentian' },
        { id: 'stesen-komuter', label: 'Stesen Komuter' }, { id: 'ktmb', label: 'Laluan KTMB' }, { id: 'stesen-lrt3', label: 'Stesen LRT3' },
        { id: 'lrt3', label: 'Laluan LRT3' }, { id: 'ecrl', label: 'Laluan ECRL' }, { id: 'jeti-pelabuhan', label: 'Jeti pelabuhan' },
    ] },
    { label: 'Jalan utama', color: '#a16207', categories: [
        { id: 'lebuhraya', label: 'Lebuh raya' }, { id: 'lebuhraya-wce', label: 'Lebuh raya WCE' },
        { id: 'jalan-persekutuan', label: 'Jalan persekutuan' }, { id: 'jalan-negeri', label: 'Jalan negeri' },
    ] },
    { label: 'Utiliti & infrastruktur', color: '#475569', categories: [
        { id: 'pencawang-elektrik', label: 'Pencawang elektrik TNB' }, { id: 'rintis-tnb', label: 'Talian rintis TNB', corridor: true },
        { id: 'tangki-air', label: 'Tangki air' }, { id: 'kolam-tadahan', label: 'Kolam tadahan' }, { id: 'pembentungan', label: 'Pembentungan' },
        { id: 'paip-gas', label: 'Laluan paip gas', corridor: true }, { id: 'telco', label: 'Telekomunikasi' }, { id: 'hidrografi', label: 'Pusat hidrografi' },
    ] },
];
