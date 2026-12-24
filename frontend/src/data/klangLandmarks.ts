export interface CameraStop {
    id: string;
    name: string;
    fact: string;
    position: [longitude: number, latitude: number];
    zoom: number;
    pitch: number;
}

export interface KlangLandmark extends CameraStop {
    /** Keeps its label in the wide view, where the town-centre landmarks would overlap. */
    district?: boolean;
    icon?: 'ship' | 'shop';
    photo?: { src: string; author: string; licence: string; source: string };
}

const commons = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`;

export const klangOverview: CameraStop = {
    id: 'klang',
    name: 'Seluruh Klang',
    fact: 'Dari pusat bandar diraja di tebing Sungai Klang hingga ke pelabuhan dan pulau di Selat Melaka.',
    position: [101.345, 2.995],
    zoom: 11.4,
    pitch: 50,
};

/** Positions come from OpenStreetMap. */
export const klangLandmarks: KlangLandmark[] = [
    {
        id: 'istana-alam-shah',
        name: 'Istana Alam Shah',
        fact: 'Istana rasmi Sultan Selangor, dibina pada 1950-an di tapak Istana Mahkota Puri.',
        position: [101.4493, 3.03618],
        zoom: 16.1,
        pitch: 60,
        photo: { src: 'landmarks/istana-alam-shah.webp', author: 'Tony Ng', licence: 'CC BY-SA 3.0', source: commons('Istana_Alam_Shah_-_panoramio.jpg') },
    },
    {
        id: 'masjid-sultan-suleiman',
        name: 'Masjid Sultan Suleiman',
        fact: 'Masjid diraja dari awal 1930-an, reka bentuk arkitek British Leofric Kesteven.',
        position: [101.45055, 3.03448],
        zoom: 16.5,
        pitch: 60,
        photo: { src: 'landmarks/masjid-sultan-suleiman.webp', author: 'Qaedi Shamsuddin', licence: 'CC BY 2.0', source: commons('The_Exterior_of_Masjid_Diraja_Sultan_Suleiman.jpg') },
    },
    {
        id: 'galeri-diraja',
        name: 'Galeri Diraja',
        fact: 'Galeri Diraja Sultan Abdul Aziz menempati Bangunan Sultan Suleiman yang dibina pada 1909.',
        position: [101.44924, 3.04127],
        zoom: 16.4,
        pitch: 60,
        photo: { src: 'landmarks/galeri-diraja.webp', author: '*angys*', licence: 'CC BY-SA 4.0', source: commons('Sultan_Abdul_Aziz_Royal_Gallery_(211027).jpg') },
    },
    {
        id: 'little-india',
        name: 'Little India',
        fact: 'Deretan kedai tekstil dan gerai makanan di Jalan Tengku Kelana.',
        position: [101.447, 3.04037],
        zoom: 16.3,
        pitch: 60,
        icon: 'shop',
    },
    {
        id: 'kota-raja-mahadi',
        name: 'Kota Raja Mahadi',
        fact: 'Tinggalan kubu Raja Mahadi daripada Perang Saudara Selangor.',
        position: [101.44508, 3.04505],
        zoom: 16.3,
        pitch: 60,
        photo: { src: 'landmarks/kota-raja-mahadi.webp', author: 'SNN95', licence: 'CC BY 4.0', source: commons('Kota_Raja_Mahadi.jpg') },
    },
    {
        id: 'jambatan-kota',
        name: 'Jambatan Kota',
        fact: 'Jambatan dua tingkat pertama di Malaysia. Dek bawahnya untuk pejalan kaki dan penunggang basikal.',
        position: [101.44752, 3.04691],
        zoom: 16.1,
        pitch: 60,
        district: true,
        photo: { src: 'landmarks/jambatan-kota.webp', author: 'Chareinity', licence: 'CC0', source: commons('Kota_Bridge_Both_Decks_in_View.jpg') },
    },
    {
        id: 'pelabuhan-klang',
        name: 'Pelabuhan Klang',
        fact: 'Pelabuhan kontena ke-10 tersibuk di dunia, dengan 15.14 juta TEU pada 2025.',
        position: [101.2953, 2.9314],
        zoom: 14.2,
        pitch: 58,
        district: true,
        icon: 'ship',
    },
    {
        id: 'pulau-ketam',
        name: 'Pulau Ketam',
        fact: 'Kampung nelayan di atas tiang, 30 hingga 45 minit menaiki feri dari Pelabuhan Klang.',
        position: [101.25285, 3.01786],
        zoom: 15.4,
        pitch: 58,
        district: true,
        photo: { src: 'landmarks/pulau-ketam.webp', author: 'Pescov', licence: 'CC BY-SA 3.0', source: commons('High_Tide_Pulau_Ketam.JPG') },
    },
];
