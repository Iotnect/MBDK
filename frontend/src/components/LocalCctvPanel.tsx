import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { readLocalCameras, startDssCamera, type LocalCamera } from '../services/cctv';
import { Panel } from './ui';
import { canAccessModule, isDemoAuth, useAuth } from '../auth';

const buttonClass = 'min-h-11 cursor-pointer rounded-lg border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:cursor-wait disabled:opacity-50 light:border-slate-300 light:text-slate-800 light:hover:bg-slate-100';

function HlsVideo({ source, name, revision, onReconnect, fill = false }: { source: string; name: string; revision: number; onReconnect?: () => void; fill?: boolean }) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const hasFrameRef = useRef(false);
    const lastProgress = useRef(0);
    const [status, setStatus] = useState('Menyambung…');
    const [error, setError] = useState<string | null>(null);
    const [retryable, setRetryable] = useState(true);
    const [hasFrame, setHasFrame] = useState(false);
    const [holding, setHolding] = useState(false);

    useEffect(() => {
        if (!error || !retryable || !onReconnect) { return; }
        const retry = setTimeout(onReconnect, 5_000);
        return () => clearTimeout(retry);
    }, [error, retryable, onReconnect]);

    useEffect(() => {
        const video = videoRef.current;
        if (!video) { return; }
        const controller = new AbortController();
        let dispose: (() => void) | undefined;
        let frameCallback = 0;
        let recoveryRequested = false;
        let lastSnapshot = 0;
        let latestMediaTime = -1;
        setError(null);
        setRetryable(true);
        setHolding(hasFrameRef.current);
        setStatus(hasFrameRef.current ? 'Menyambung semula…' : 'Menyambung…');
        lastProgress.current = Date.now();

        const snapshot = () => {
            const canvas = canvasRef.current;
            if (!canvas || !video.videoWidth || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) { return; }
            const width = Math.min(video.videoWidth, 960);
            const height = Math.round(width * video.videoHeight / video.videoWidth);
            if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
            try {
                canvas.getContext('2d', { alpha: false })?.drawImage(video, 0, 0, width, height);
                hasFrameRef.current = true;
                setHasFrame(true);
            } catch { /* A frame may become unavailable while the media buffer changes. */ }
        };
        const freeze = () => { snapshot(); setHolding(hasFrameRef.current); };
        const progress = () => {
            if (video.currentTime === latestMediaTime || video.paused || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) { return; }
            latestMediaTime = video.currentTime;
            const now = Date.now();
            lastProgress.current = now;
            recoveryRequested = false;
            setHolding(false);
            setStatus('Langsung');
            if (now - lastSnapshot >= 1_000) {
                snapshot();
                lastSnapshot = now;
            }
        };
        const presented = () => {
            progress();
            frameCallback = video.requestVideoFrameCallback(presented);
        };
        if (video.requestVideoFrameCallback) { frameCallback = video.requestVideoFrameCallback(presented); }

        const timeout = setTimeout(() => {
            freeze();
            setError('Video belum diterima. Semak kamera, pilihan stream dan URL DSS yang terkini.');
        }, 35_000);
        const watchdog = setInterval(() => {
            if (!hasFrameRef.current || document.hidden) { return; }
            const age = Date.now() - lastProgress.current;
            if (age >= 4_000) { freeze(); setStatus('Menunggu data baharu'); }
            if (age >= 30_000 && !recoveryRequested && onReconnect) {
                recoveryRequested = true;
                onReconnect();
            }
        }, 1_000);
        const play = () => {
            void video.play().catch(() => {
                if (controller.signal.aborted) { return; }
                setStatus('Video dijeda oleh browser.');
            });
        };

        async function start() {
            try {
                const response = await fetch(source, { signal: controller.signal, headers: { Accept: 'application/vnd.apple.mpegurl' } });
                if (!response.ok) {
                    const body = await response.json().catch(() => null) as { message?: string } | null;
                    throw new Error(body?.message ?? 'Stream DSS tidak tersedia. Tampal streamUrl baharu.');
                }
                if (controller.signal.aborted || !video) { return; }
                const { default: Hls } = await import('hls.js');
                if (controller.signal.aborted) { return; }
                if (!Hls.isSupported()) {
                    if (video.canPlayType('application/vnd.apple.mpegurl')) {
                        video.src = source;
                        play();
                        return;
                    }
                    setRetryable(false);
                    throw new Error('Browser ini tidak menyokong HLS. Cuba Chrome atau Edge terkini.');
                }
                const hls = new Hls({ maxBufferLength: 30, backBufferLength: 10, lowLatencyMode: false, liveSyncDurationCount: 4 });
                dispose = () => hls.destroy();
                hls.on(Hls.Events.MANIFEST_PARSED, play);
                hls.on(Hls.Events.ERROR, (_event, data) => {
                    if (!data.fatal) { return; }
                    freeze();
                    clearTimeout(timeout);
                    setRetryable(data.type !== Hls.ErrorTypes.MEDIA_ERROR);
                    setError(data.type === Hls.ErrorTypes.MEDIA_ERROR
                        ? 'Video tidak dapat dinyahkod. Semak sokongan codec browser; cuba stream H.264 daripada DSS.'
                        : 'Stream terputus atau ditolak oleh DSS. Cuba sambung semula atau tampal streamUrl baharu.');
                    hls.destroy();
                });
                hls.loadSource(source);
                hls.attachMedia(video);
            } catch (reason) {
                if (!controller.signal.aborted) {
                    freeze();
                    clearTimeout(timeout);
                    setError(reason instanceof Error ? reason.message : 'Sambungan video gagal.');
                }
            }
        }
        void start();
        const playing = () => { clearTimeout(timeout); setError(null); progress(); };
        const waiting = () => { freeze(); setStatus(hasFrameRef.current ? 'Menunggu data baharu' : 'Menyambung…'); };
        const failed = () => { freeze(); clearTimeout(timeout); setRetryable(video.error?.code === MediaError.MEDIA_ERR_NETWORK); setError('Video tidak dapat dimainkan. Semak stream dan codec kamera.'); };
        video.addEventListener('playing', playing);
        video.addEventListener('waiting', waiting);
        video.addEventListener('stalled', waiting);
        video.addEventListener('timeupdate', progress);
        video.addEventListener('error', failed);
        return () => {
            controller.abort();
            clearTimeout(timeout);
            clearInterval(watchdog);
            if (frameCallback) { video.cancelVideoFrameCallback(frameCallback); }
            dispose?.();
            video.removeEventListener('playing', playing);
            video.removeEventListener('waiting', waiting);
            video.removeEventListener('stalled', waiting);
            video.removeEventListener('timeupdate', progress);
            video.removeEventListener('error', failed);
            video.pause();
            video.srcObject = null;
            video.removeAttribute('src');
            video.load();
        };
    }, [source, revision, onReconnect]);
    const shownStatus = error ? hasFrame ? 'Menunggu data baharu' : 'Video belum tersedia' : status;

    return <div className={fill ? 'h-full' : undefined}>
        <div className={`relative bg-black ${fill ? 'h-full' : 'aspect-video'}`}>
            <video ref={videoRef} aria-label={`Suapan langsung ${name}`} autoPlay className="size-full object-contain" controls={false} muted playsInline />
            <canvas aria-label={`Frame terakhir ${name}`} aria-hidden={!holding || !hasFrame} className={`absolute inset-0 size-full object-contain ${holding && hasFrame ? '' : 'hidden'}`} height={540} ref={canvasRef} role="img" width={960} />
            {!hasFrame && <p aria-hidden="true" className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-slate-300">{error && !retryable ? 'Video tidak dapat dimainkan' : 'Sedang menyambung kamera…'}</p>}
        </div>
        <p className="sr-only" role="status">{shownStatus}</p>
        {error && <p className="sr-only" role="alert">{error}</p>}
    </div>;
}

function CameraCard({ camera, automatic, staff, compact, index }: { camera: LocalCamera; automatic: boolean; staff: boolean; compact: boolean; index: number }) {
    const [source, setSource] = useState(automatic ? null : camera.source);
    const [revision, setRevision] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [connectionAttempt, setConnectionAttempt] = useState(0);
    const failures = useRef(0);
    const reconnect = useCallback(() => setConnectionAttempt((value) => value + 1), []);

    useEffect(() => {
        if (!automatic) { return; }
        let active = true;
        let retry: ReturnType<typeof setTimeout> | undefined;
        setError(null);
        const start = () => void startDssCamera(camera.id, staff).then((nextSource) => {
            if (active) {
                failures.current = 0;
                setSource(nextSource);
                setRevision((value) => value + 1);
            }
        }).catch((reason: unknown) => {
            if (active) {
                setError(reason instanceof Error ? reason.message : 'Sambungan DSS gagal.');
                failures.current += 1;
                const delay = Math.min(60_000, 10_000 * 2 ** Math.min(failures.current - 1, 3));
                retry = setTimeout(reconnect, delay + Math.random() * 3_000);
            }
        });
        retry = setTimeout(start, connectionAttempt === 0 ? index * 750 : 0);
        return () => { active = false; clearTimeout(retry); };
    }, [automatic, camera.id, connectionAttempt, index, reconnect, staff]);

    const media = source ? <HlsVideo fill={compact} name={camera.name} onReconnect={automatic ? reconnect : undefined} revision={revision} source={source} /> : <div className={`flex items-center justify-center bg-black p-4 text-center text-xs text-slate-300 ${compact ? 'h-full' : 'aspect-video'}`}><p role="status">{error ? 'Sambungan kamera gagal. Mencuba semula…' : automatic ? 'Sedang menyambung kamera…' : 'Belum disambungkan'}</p></div>;

    if (compact) {
        return <article aria-label={camera.name} className="relative min-h-[137px] min-w-0 overflow-hidden bg-black">
            <div className="absolute inset-0">{media}</div>
            <p className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-slate-950/95 px-2 py-1 text-[10px] font-semibold text-slate-100" title={camera.name}>{camera.name}</p>
            {error && <p className="sr-only" role="alert">{error}</p>}
        </article>;
    }

    return <Panel title={camera.name}>
        {media}
        {error && <p className="sr-only" role="alert">{error}</p>}
    </Panel>;
}

export function LocalCctvPanel({ staff = !isDemoAuth && import.meta.env.VITE_DSS_LIVE === 'true', limit, compact = false, carousel = false, gridClassName }: { staff?: boolean; limit?: number; compact?: boolean; carousel?: boolean; gridClassName?: string } = {}) {
    const { role } = useAuth();
    const allowed = canAccessModule(role, ['enforcement', 'it']);
    const enabled = staff || (import.meta.env.DEV && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname));
    const [cameras, setCameras] = useState<LocalCamera[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [automatic, setAutomatic] = useState(false);
    const [activeCameraIndex, setActiveCameraIndex] = useState(0);
    useEffect(() => {
        if (!allowed || !enabled) { return; }
        const controller = new AbortController();
        setError(null);
        void readLocalCameras(controller.signal, staff).then((session) => { setCameras(session.data); setAutomatic(session.automatic); }).catch((reason: unknown) => {
            if (!controller.signal.aborted) { setError(reason instanceof Error ? reason.message : 'Sambungan CCTV DSS tidak tersedia.'); }
        });
        return () => controller.abort();
    }, [attempt, staff, allowed, enabled]);

    if (!allowed) { return <p className="p-4 text-sm text-slate-300 light:text-slate-700" role="status">Akses CCTV memerlukan kebenaran pemantauan kamera.</p>; }
    if (!enabled) { return <p className="p-4 text-sm text-slate-300 light:text-slate-700" role="status">Sambungan CCTV langsung belum diaktifkan.</p>; }
    const selectedCameras = cameras?.slice(0, limit);
    const cameraCount = selectedCameras?.length ?? 0;
    const currentCameraIndex = cameraCount ? activeCameraIndex % cameraCount : 0;
    const compactLayout = compact || carousel;

    return <section aria-label="CCTV DSS langsung" className={carousel ? 'flex flex-col' : compactLayout ? 'flex min-h-0 flex-1 flex-col' : 'flex flex-col gap-4'}>
        {!compactLayout && <p className="max-w-3xl text-sm leading-6 text-slate-300 light:text-slate-700">Suapan langsung {selectedCameras?.length ? `${selectedCameras.length} kamera berbeza ` : ''}daripada DSS Pro. Video dimainkan secara automatik tanpa audio.</p>}
        {error ? <div className="panel flex flex-wrap items-center justify-between gap-3 p-4"><p className="text-sm text-red-300 light:text-red-700" role="alert">{error}</p><button className={buttonClass} onClick={() => setAttempt((value) => value + 1)} type="button">Cuba semula</button></div>
            : selectedCameras?.length ? carousel ? <div className="relative aspect-video min-h-44 overflow-hidden bg-black [&>article]:h-full">
                <CameraCard automatic={automatic} camera={selectedCameras[currentCameraIndex]} compact index={0} key={selectedCameras[currentCameraIndex].id} staff={staff} />
                <span aria-live="polite" className="absolute right-3 top-3 rounded bg-slate-950/80 px-2 py-1 text-xs font-semibold text-white">{currentCameraIndex + 1} / {cameraCount}</span>
                <button aria-label="Kamera sebelumnya" className="absolute left-2 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-slate-950/80 text-white shadow-lg hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 disabled:opacity-50" disabled={cameraCount < 2} onClick={() => setActiveCameraIndex((index) => (index - 1 + cameraCount) % cameraCount)} type="button"><ChevronLeft aria-hidden="true" size={24} /></button>
                <button aria-label="Kamera seterusnya" className="absolute right-2 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-slate-950/80 text-white shadow-lg hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 disabled:opacity-50" disabled={cameraCount < 2} onClick={() => setActiveCameraIndex((index) => (index + 1) % cameraCount)} type="button"><ChevronRight aria-hidden="true" size={24} /></button>
            </div> : <div className={gridClassName ?? `grid items-start gap-4 ${selectedCameras.length > 2 ? 'sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5' : 'xl:grid-cols-2'}`}>{selectedCameras.map((camera, index) => <CameraCard automatic={automatic} camera={camera} compact={compact} index={index} key={camera.id} staff={staff} />)}</div>
                : cameras ? <p className="text-sm text-slate-400 light:text-slate-600" role="status">Tiada kamera DSS dikonfigurasi.</p>
                : <p className="text-sm text-slate-400 light:text-slate-600" role="status">{staff ? 'Memuatkan kamera DSS…' : 'Memuatkan kamera local…'}</p>}
    </section>;
}
