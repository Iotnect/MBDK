import { useCallback, useEffect, useRef, useState } from 'react';
import { readLocalCameras, startDssCamera, type LocalCamera } from '../services/cctv';
import { Panel } from './ui';

const buttonClass = 'min-h-11 cursor-pointer rounded-lg border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:cursor-wait disabled:opacity-50 light:border-slate-300 light:text-slate-800 light:hover:bg-slate-100';

function HlsVideo({ source, name, revision, onReconnect }: { source: string; name: string; revision: number; onReconnect?: () => void }) {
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

    return <div>
        <div className="relative aspect-video bg-black">
            <video ref={videoRef} aria-label={`Suapan langsung ${name}`} autoPlay className="size-full object-contain" controls={false} muted playsInline />
            <canvas aria-label={`Frame terakhir ${name}`} aria-hidden={!holding || !hasFrame} className={`absolute inset-0 size-full object-contain ${holding && hasFrame ? '' : 'hidden'}`} height={540} ref={canvasRef} role="img" width={960} />
            {!hasFrame && <p aria-hidden="true" className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-slate-300">{error && !retryable ? 'Video tidak dapat dimainkan' : 'Sedang menyambung kamera…'}</p>}
        </div>
        <p className="sr-only" role="status">{shownStatus}</p>
        {error && <p className="sr-only" role="alert">{error}</p>}
    </div>;
}

function CameraCard({ camera, automatic, staff }: { camera: LocalCamera; automatic: boolean; staff: boolean }) {
    const [source, setSource] = useState(automatic ? null : camera.source);
    const [revision, setRevision] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [connectionAttempt, setConnectionAttempt] = useState(0);
    const reconnect = useCallback(() => setConnectionAttempt((value) => value + 1), []);

    useEffect(() => {
        if (!automatic) { return; }
        let active = true;
        let retry: ReturnType<typeof setTimeout> | undefined;
        setError(null);
        void startDssCamera(camera.id, staff).then((nextSource) => {
            if (active) {
                setSource(nextSource);
                setRevision((value) => value + 1);
            }
        }).catch((reason: unknown) => {
            if (active) {
                setError(reason instanceof Error ? reason.message : 'Sambungan DSS gagal.');
                retry = setTimeout(reconnect, 10_000);
            }
        });
        return () => { active = false; clearTimeout(retry); };
    }, [automatic, camera.id, connectionAttempt, reconnect, staff]);

    return <Panel title={camera.name}>
        {source ? <HlsVideo name={camera.name} onReconnect={automatic ? reconnect : undefined} revision={revision} source={source} /> : <div className="flex aspect-video items-center justify-center bg-black p-4 text-center text-xs text-slate-300"><p role="status">{automatic ? 'Sedang menyambung kamera…' : 'Belum disambungkan'}</p></div>}
        {error && <p className="sr-only" role="alert">{error}</p>}
    </Panel>;
}

export function LocalCctvPanel({ staff = false }: { staff?: boolean } = {}) {
    const [cameras, setCameras] = useState<LocalCamera[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [automatic, setAutomatic] = useState(false);
    useEffect(() => {
        const controller = new AbortController();
        setError(null);
        void readLocalCameras(controller.signal, staff).then((session) => { setCameras(session.data); setAutomatic(session.automatic); }).catch((reason: unknown) => {
            if (!controller.signal.aborted) { setError(reason instanceof Error ? reason.message : 'Sambungan CCTV DSS tidak tersedia.'); }
        });
        return () => controller.abort();
    }, [attempt, staff]);

    return <section aria-label="CCTV DSS langsung" className="flex flex-col gap-4">
        <p className="max-w-3xl text-sm leading-6 text-slate-300 light:text-slate-700">Suapan langsung {cameras?.length ? `${cameras.length} kamera berbeza ` : ''}daripada DSS Pro. Video dimainkan secara automatik tanpa audio.</p>
        {error ? <div className="panel flex flex-wrap items-center justify-between gap-3 p-4"><p className="text-sm text-red-300 light:text-red-700" role="alert">{error}</p><button className={buttonClass} onClick={() => setAttempt((value) => value + 1)} type="button">Cuba semula</button></div>
            : cameras?.length ? <div className={`grid items-start gap-4 ${cameras.length > 2 ? 'sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5' : 'xl:grid-cols-2'}`}>{cameras.map((camera) => <CameraCard automatic={automatic} camera={camera} key={camera.id} staff={staff} />)}</div>
                : cameras ? <p className="text-sm text-slate-400 light:text-slate-600" role="status">Tiada kamera DSS dikonfigurasi.</p>
                : <p className="text-sm text-slate-400 light:text-slate-600" role="status">{staff ? 'Memuatkan kamera DSS…' : 'Memuatkan kamera local…'}</p>}
    </section>;
}
