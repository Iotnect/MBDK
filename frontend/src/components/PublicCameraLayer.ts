import L from 'leaflet';

export const publicCameras = [
    { id: 'DEMO-01', location: 'Pusat bandar Klang', coordinates: [3.0448394, 101.4447363], image: 'public-camera-01.png', width: 830, height: 392 },
    { id: 'DEMO-02', location: 'Pelabuhan Klang', coordinates: [3.0027625, 101.3966735], image: 'public-camera-02.png', width: 822, height: 404 },
] as const;

interface CameraImageOptions {
    source: string;
    alt: string;
    width: number;
    height: number;
    loadingText: string;
    errorText: string;
}

/** A camera picture that keeps its space while loading and can be retried when it fails. */
export function cameraImage({ source, alt, width, height, loadingText, errorText }: CameraImageOptions): HTMLElement {
    const frame = document.createElement('div');
    frame.className = 'public-camera-image';
    frame.style.aspectRatio = `${width} / ${height}`;
    const image = document.createElement('img');
    image.alt = alt;
    image.width = width;
    image.height = height;
    image.referrerPolicy = 'no-referrer';
    const loading = document.createElement('p');
    loading.className = 'public-camera-loading';
    loading.setAttribute('role', 'status');
    loading.textContent = loadingText;
    const error = document.createElement('div');
    error.className = 'public-camera-error';
    error.hidden = true;
    const errorMessage = document.createElement('p');
    errorMessage.setAttribute('role', 'alert');
    errorMessage.textContent = errorText;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Cuba semula gambar';
    retry.addEventListener('click', () => { error.hidden = true; loading.hidden = false; image.src = source; });
    error.append(errorMessage, retry);
    image.addEventListener('load', () => { loading.hidden = true; image.hidden = false; error.hidden = true; });
    image.addEventListener('error', () => { loading.hidden = true; image.hidden = true; error.hidden = false; });
    image.src = source;
    frame.append(image, loading, error);
    return frame;
}

export function cameraPopup(camera: typeof publicCameras[number]): HTMLElement {
    const content = document.createElement('article');
    content.className = 'public-camera-info';
    content.setAttribute('aria-label', `Maklumat kamera ${camera.id}`);
    const title = document.createElement('h2');
    title.className = 'flex items-center gap-2';
    const staticIndicator = document.createElement('span');
    staticIndicator.className = 'inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-red-800 text-xs font-bold text-white';
    staticIndicator.title = 'Gambar kamera demo statik';
    staticIndicator.setAttribute('aria-hidden', 'true');
    staticIndicator.textContent = '!';
    title.append(staticIndicator, camera.id);
    const location = document.createElement('p');
    location.textContent = `Lokasi: ${camera.location} (lokasi contoh)`;
    const category = document.createElement('p');
    category.textContent = 'Kategori: Pemantauan jalan (demo)';
    const figure = document.createElement('figure');
    const frame = cameraImage({
        source: `${import.meta.env.BASE_URL}cctv_demo/${camera.image}`,
        alt: `Gambar kamera ${camera.id}, demonstrasi pemantauan jalan`,
        width: camera.width,
        height: camera.height,
        loadingText: 'Memuatkan gambar demo…',
        errorText: 'Gambar demo tidak dapat dimuatkan.',
    });
    const caption = document.createElement('figcaption');
    caption.textContent = 'Gambar demo statik. Bukan siaran langsung; lokasi penanda ialah contoh.';
    figure.append(frame, caption);
    content.append(title, location, category, figure);
    return content;
}

export function addPublicCameraLayer(map: L.Map): void {
    for (const camera of publicCameras) {
        const icon = L.divIcon({
            className: 'public-camera-pin',
            iconSize: [44, 44], iconAnchor: [22, 22], popupAnchor: [0, -24],
            html: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 10 6-3v10l-6-3z"/></svg>',
        });
        const marker = L.marker([...camera.coordinates], { icon, title: `Kamera demo ${camera.id}`, keyboard: true })
            .bindTooltip(camera.id, { direction: 'top', offset: [0, -20] })
            .bindPopup(() => cameraPopup(camera), {
                className: 'public-camera-popup',
                maxWidth: Math.min(340, map.getSize().x - 64), minWidth: 200,
                maxHeight: Math.max(180, map.getSize().y - 120),
                autoPanPaddingTopLeft: [12, 84], autoPanPaddingBottomRight: [12, 32],
            }).addTo(map);
        const element = marker.getElement()!;
        element.setAttribute('aria-label', `Kamera demo ${camera.id}`);
        element.setAttribute('aria-expanded', 'false');
        element.addEventListener('keydown', (event) => {
            if (event.key === ' ') { event.preventDefault(); marker.openPopup(); }
        });
        marker.on('popupopen', () => {
            map.setView(marker.getLatLng(), Math.max(map.getZoom(), 12), { animate: false });
            marker.getPopup()?.update();
            element.setAttribute('aria-expanded', 'true');
            marker.getPopup()?.getElement()?.querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label', 'Tutup maklumat kamera');
        });
        marker.on('popupclose', () => element.setAttribute('aria-expanded', 'false'));
    }
}
