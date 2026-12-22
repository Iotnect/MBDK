export interface PublicServiceLink {
    label: string;
    href: string;
    description?: string;
}

export interface PublicServiceGroup {
    id: string;
    label: string;
    description: string;
    sections: { label: string; links: PublicServiceLink[] }[];
}

export const publicQuickLinks: PublicServiceLink[] = [
    { label: 'Semak Kompaun', href: 'https://ipay.mpklang.gov.my/home/direct', description: 'Semakan dan bayaran kompaun' },
    { label: 'Semak Cukai', href: 'https://ipay.mpklang.gov.my/home/cukai', description: 'Semakan dan bayaran cukai taksiran' },
    { label: 'Permohonan dan Pembaharuan Penjaja', href: 'https://mylesen.mbdk.gov.my/login' },
    { label: 'Permohonan Lesen', href: 'https://mylesen.mbdk.gov.my/login', description: 'Permohonan melalui MyLesen MBDK' },
    { label: 'Pembaharuan Lesen', href: 'https://ilesen.mpklang.gov.my/', description: 'Pembaharuan melalui iLesen' },
    { label: 'Aduan Awam', href: 'https://aduan.mbdk.gov.my/', description: 'Salurkan aduan kepada MBDK' },
    { label: 'Lesen Anjing', href: 'https://mylesen.mbdk.gov.my/login' },
    { label: 'iPay', href: 'https://ipay.mpklang.gov.my/' },
    { label: 'iPortal', href: 'https://iportal.mbdk.gov.my/' },
    { label: 'Sisa Pepejal', href: 'https://clean4u.mpklang.gov.my/login' },
    { label: 'Permohonan Tender', href: 'https://tender.selangor.my/', description: 'Tender dan sebut harga Selangor' },
    { label: 'GO MBDK', href: 'https://go.mbdk.gov.my/' },
    { label: 'Portal OSC', href: 'https://portalosc.kpkt.gov.my/osc/' },
    { label: 'OSC 3 PLUS ONLINE', href: 'https://osc3plus.kpkt.gov.my/' },
    { label: 'SISPAA', href: 'https://mbdk.spab.gov.my/eApps/system/index.do' },
];

export const publicServiceGroups: PublicServiceGroup[] = [
    {
        id: 'laman-utama', label: 'Laman Utama', description: 'Pautan pantas dan hebahan rasmi Majlis.',
        sections: [
            { label: 'Pautan Pantas', links: publicQuickLinks },
            { label: 'Hebahan & Maklumat', links: [
                { label: 'Acara dan Peristiwa Terkini', href: 'https://www.mbdk.gov.my/ms/pusat-media/acara-dan-peristiwa' },
                { label: 'Berita Terkini', href: 'https://www.mbdk.gov.my/ms/pusat-media/berita' },
                { label: 'Pengumuman Terkini', href: 'https://mbdk.gov.my/ms/pusat-media/pengumuman' },
                { label: 'Undian Terkini', href: 'https://www.mbdk.gov.my/' },
                { label: 'Temui Datuk Bandar MBDK', href: 'https://www.mbdk.gov.my/' },
                { label: 'Media Sosial Rasmi', href: 'https://www.mbdk.gov.my/' },
            ] },
        ],
    },
    {
        id: 'mbdk', label: 'MBDK', description: 'Kenali Majlis, pengurusan dan sumber rujukan.',
        sections: [
            { label: 'Profil', links: [
                { label: 'Latar Belakang', href: 'https://www.mbdk.gov.my/ms/profil/perpaduan-adalah-asas-kekuatan' },
                { label: 'Piagam Pelanggan', href: 'https://www.mbdk.gov.my/ms/profil/piagam-pencapaian-piagam-pelanggan' },
                { label: 'Dasar Kualiti', href: 'https://www.mbdk.gov.my/ms/profil/dasar-kualiti-majlis-bandaraya-diraja-klang' },
                { label: 'Pencapaian dan Pengiktirafan', href: 'https://www.mbdk.gov.my/ms/profil/pencapaian-dan-pengiktirafan-mbdk' },
                { label: 'EKSA', href: 'https://www.mbdk.gov.my/ms/profil/ekosistem-kondusif-sektor-awam-eksa-majlis-bandaraya-diraja-klang' },
            ] },
            { label: 'Pengurusan', links: [
                { label: 'Profil Datuk Bandar', href: 'https://www.mbdk.gov.my/ms/pengurusan/profil-datuk-bandar' },
                { label: 'Ahli Majlis', href: 'https://www.mbdk.gov.my/ms/pengurusan/profil-ahli-majlis' },
                { label: 'Carta Organisasi', href: 'https://www.mbdk.gov.my/ms/pengurusan/carta-organisasi' },
                { label: 'Direktori Ketua Jabatan', href: 'https://www.mbdk.gov.my/ms/pengurusan/direktori-ketua-jabatan' },
                { label: 'Jabatan/ Bahagian/ Unit', href: 'https://www.mbdk.gov.my/ms/pengurusan/jabatan' },
                { label: 'Direktori', href: 'https://www.mbdk.gov.my/ms/direktori' },
                { label: 'Ketua Pegawai Digital (CDO)', href: 'https://www.mbdk.gov.my/ms/ketua-pegawai-digital-cdo' },
            ] },
            { label: 'Sumber', links: [
                { label: 'Perundangan', href: 'https://www.mbdk.gov.my/ms/sumber/perundangan' },
                { label: 'Pekeliling dan Garis Panduan', href: 'https://www.mbdk.gov.my/ms/sumber/pekeliling-dan-garis-panduan' },
                { label: 'Pelan Halatuju MBDK', href: 'https://www.mbdk.gov.my/ms/sumber/ringkasan-eksekutif-pelan-strategik-pendigitalan-mpklang-2021-2025' },
                { label: 'Data Terbuka', href: 'https://www.mbdk.gov.my/ms/sumber/data-terbuka' },
                { label: 'Inisiatif Selangor', href: 'https://www.mbdk.gov.my/ms/sumber/inisiatif-selangor' },
            ] },
            { label: 'Pautan Kakitangan', links: [
                { label: 'Sistem Dalaman', href: 'https://www.mbdk.gov.my/ms/sistem-dalaman' },
                { label: 'Muat Turun', href: 'https://www.mbdk.gov.my/ms/muat-turun' },
                { label: 'Talian Kecemasan', href: 'https://www.mbdk.gov.my/ms/talian-kecemasan' },
            ] },
        ],
    },
    {
        id: 'perkhidmatan', label: 'Perkhidmatan', description: 'Kemudahan, borang dan perkhidmatan untuk warga Klang.',
        sections: [{ label: 'Perkhidmatan', links: [
            { label: 'Kemudahan dan Kadar Sewaan', href: 'https://www.mbdk.gov.my/ms/perkhidmatan/kemudahan-dan-kadar-sewaan' },
            { label: 'Borang Perkhidmatan', href: 'https://www.mbdk.gov.my/ms/sumber/borang-perkhidmatan' },
            { label: 'e-Perkhidmatan', href: 'https://www.mbdk.gov.my/ms/e-perkhidmatan' },
            { label: 'Pengurusan Sisa Pepejal', href: 'https://www.mbdk.gov.my/ms/perkhidmatan/pengurusan-sisa-pepejal' },
            { label: 'Kaunter Bayaran', href: 'https://mbdk.gov.my/ms/perkhidmatan/kaunter-bayaran' },
            { label: 'Jawatan Kosong', href: 'https://www.mbdk.gov.my/ms/perkhidmatan/jawatan-kosong' },
        ] }],
    },
    {
        id: 'media', label: 'Media', description: 'Program, pengumuman, berita dan galeri MBDK.',
        sections: [
            { label: 'Pusat Media', links: [
                { label: 'Program Terkini', href: 'https://www.mbdk.gov.my/ms/pusat-media/acara-dan-peristiwa' },
                { label: 'Pengumuman', href: 'https://www.mbdk.gov.my/ms/pusat-media/pengumuman' },
                { label: 'Penerbitan', href: 'https://www.mbdk.gov.my/ms/sumber/penerbitan' },
            ] },
            { label: 'Berita', links: [
                { label: 'Keratan Akhbar', href: 'https://www.mbdk.gov.my/ms/pusat-media/keratan-akhbar' },
                { label: 'Warta Warisan', href: 'https://www.mbdk.gov.my/ms/pusat-media/warta-warisan' },
                { label: 'Berita', href: 'https://www.mbdk.gov.my/ms/pusat-media/berita' },
            ] },
            { label: 'Galeri', links: [
                { label: 'Foto', href: 'https://www.mbdk.gov.my/ms/foto' },
                { label: 'Video', href: 'https://www.mbdk.gov.my/ms/pusat-media/galeri/video/video' },
                { label: 'Siaran Langsung', href: 'https://www.mbdk.gov.my/ms/pusat-media/galeri/siaran-langsung/siaran-langsung' },
                { label: 'Audio', href: 'https://www.mbdk.gov.my/ms/pusat-media/galeri/audio/audio' },
            ] },
        ],
    },
    {
        id: 'info-klang', label: 'Info Klang', description: 'Warisan, pelancongan dan kemudahan di sekitar Klang.',
        sections: [
            { label: 'Klang Bandaraya Diraja', links: [
                { label: 'Sejarah Klang', href: 'https://www.mbdk.gov.my/ms/sejarah-pentadbiran-klang' },
                { label: 'Jejak Warisan', href: 'https://www.mbdk.gov.my/ms/profil/jejak-warisan-bandar-diraja-klang' },
            ] },
            { label: 'Pelancongan', links: [
                { label: 'Lokasi Pelancongan', href: 'https://www.mbdk.gov.my/ms/pelancongan/destinasi-menarik' },
                { label: 'Penginapan', href: 'https://www.mbdk.gov.my/ms/pelancongan/penginapan' },
                { label: 'Tempat Ibadah', href: 'https://www.mbdk.gov.my/ms/pelancongan/masjid' },
                { label: 'Tempat Makan', href: 'https://www.mbdk.gov.my/ms/pelancongan/tempat-makan' },
                { label: 'Pengangkutan', href: 'https://www.mbdk.gov.my/ms/pengangkutan' },
            ] },
            { label: 'Pendidikan', links: [
                { label: 'Sekolah', href: 'https://www.mbdk.gov.my/ms/pendidikan/sekolah' },
                { label: 'Institusi Pengajian Tinggi', href: 'https://www.mbdk.gov.my/ms/pendidikan/institusi-pengajian-tinggi' },
            ] },
            { label: 'Perubatan', links: [
                { label: 'Hospital & Klinik', href: 'https://www.mbdk.gov.my/ms/perubatan/hospital-klinik' },
            ] },
            { label: 'Agensi', links: [
                { label: 'Sektor Awam', href: 'https://www.mbdk.gov.my/ms/agensi/sektor-awam' },
                { label: 'Sektor Swasta', href: 'https://www.mbdk.gov.my/ms/agensi/sektor-swasta' },
            ] },
        ],
    },
    {
        id: 'komuniti', label: 'Komuniti', description: 'Sertai kaji selidik dan sampaikan pandangan anda.',
        sections: [{ label: 'Penyertaan Awam', links: [
            { label: 'ePenyertaan', href: 'https://www.mbdk.gov.my/ms/borang-kaji-selidik-kepuasan-pelanggan' },
            { label: 'Undian', href: 'https://www.mbdk.gov.my/ms#paragraph_41' },
        ] }],
    },
];
