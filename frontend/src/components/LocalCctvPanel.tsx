import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { connectLocalCamera, disconnectLocalCamera, readLocalCameras, startDssCamera, type LocalCamera } from '../services/cctv';
import { Panel } from './ui';

const buttonClass = 'min-h-11 cursor-pointer rounded-lg border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:cursor-wait disabled:opacity-50 light:border-slate-300 light:text-slate-800 light:hover:bg-slate-100';

function HlsVideo({ source, name, revision, onReconnect }: { source: string; name: string; revision: number; onReconnect?: () => void }) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const viewportRef = useRef<HTMLDivElement>(null);
    const hasFrameRef = useRef(false);
    const userPaused = useRef(false);
    const lastProgress = useRef(0);
    const [status, setStatus] = useState('Menyambung…');
    const [error, setError] = useState<string | null>(null);
    const [controlError, setControlError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [retryable, setRetryable] = useState(true);
    const [hasFrame, setHasFrame] = useState(false);
    const [holding, setHolding] = useState(false);
    const [paused, setPaused] = useState(false);
    const [needsPlay, setNeedsPlay] = useState(false);
    const [lastFrameAt, setLastFrameAt] = useState<number | null>(null);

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
                setLastFrameAt(now);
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
            if (!hasFrameRef.current || userPaused.current) { return; }
            const age = Date.now() - lastProgress.current;
            if (age >= 4_000) { freeze(); setStatus('Menunggu data baharu'); }
            if (age >= 30_000 && !recoveryRequested && onReconnect) {
                recoveryRequested = true;
                onReconnect();
            }
        }, 1_000);
        const play = () => {
            if (userPaused.current) { return; }
            void video.play().catch(() => {
                if (controller.signal.aborted) { return; }
                clearTimeout(timeout);
                setNeedsPlay(true);
                setStatus('Tekan Main untuk mula');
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
        const playing = () => { clearTimeout(timeout); setError(null); setNeedsPlay(false); progress(); };
        const waiting = () => { freeze(); setStatus(hasFrameRef.current ? 'Menunggu data baharu' : 'Menyambung…'); };
        const pausedVideo = () => { if (userPaused.current) { freeze(); setStatus('Dijeda'); } };
        const failed = () => { freeze(); clearTimeout(timeout); setRetryable(video.error?.code === MediaError.MEDIA_ERR_NETWORK); setError('Video tidak dapat dimainkan. Semak stream dan codec kamera.'); };
        video.addEventListener('playing', playing);
        video.addEventListener('waiting', waiting);
        video.addEventListener('stalled', waiting);
        video.addEventListener('timeupdate', progress);
        video.addEventListener('pause', pausedVideo);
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
            video.removeEventListener('pause', pausedVideo);
            video.removeEventListener('error', failed);
            video.pause();
            video.srcObject = null;
            video.removeAttribute('src');
            video.load();
        };
    }, [source, revision, attempt, onReconnect]);

    const togglePlayback = () => {
        const video = videoRef.current;
        if (!video) { return; }
        if (userPaused.current || needsPlay) {
            userPaused.current = false;
            lastProgress.current = Date.now();
            setPaused(false);
            setNeedsPlay(false);
            setStatus('Menunggu data baharu');
            void video.play().catch(() => { setNeedsPlay(true); setStatus('Tekan Main untuk mula'); });
        } else {
            userPaused.current = true;
            setPaused(true);
            video.pause();
        }
    };
    const shownStatus = paused ? 'Dijeda' : error ? hasFrame ? 'Menunggu data baharu' : 'Video belum tersedia' : status;

    return <div>
        <div className="relative aspect-video bg-black" ref={viewportRef}>
            <video ref={videoRef} aria-label={`Suapan langsung ${name}`} autoPlay={!paused} className="size-full object-contain" controls={false} muted playsInline />
            <canvas aria-label={`Frame terakhir ${name}`} aria-hidden={!holding || !hasFrame} className={`absolute inset-0 size-full object-contain ${holding && hasFrame ? '' : 'hidden'}`} height={540} ref={canvasRef} role="img" width={960} />
            {!hasFrame && <p className="absolute inset-0 flex items-center justify-center bg-black p-4 text-center text-xs text-slate-300">{error ? 'Video belum tersedia' : 'Menunggu video kamera…'}</p>}
        </div>
        <div className="flex flex-col gap-2 p-3">
            <div className="min-h-10 text-xs leading-5 text-slate-300 light:text-slate-700" role="status">
                <p>{shownStatus}</p>
                {lastFrameAt !== null && <p>Frame diterima <time dateTime={new Date(lastFrameAt).toISOString()}>{new Date(lastFrameAt).toLocaleTimeString('ms-MY', { hour12: false })}</time></p>}
            </div>
            <div className="flex flex-wrap gap-2">
                <button aria-label={`${paused || needsPlay ? 'Mainkan' : 'Jeda'} video ${name}`} className={buttonClass} disabled={!hasFrame && !needsPlay} onClick={togglePlayback} type="button">{paused || needsPlay ? 'Main' : 'Jeda'}</button>
                <button aria-label={`Skrin penuh ${name}`} className={buttonClass} disabled={!hasFrame} onClick={() => { setControlError(null); void viewportRef.current?.requestFullscreen().catch(() => setControlError('Browser tidak membenarkan skrin penuh.')); }} type="button">Skrin penuh</button>
                <button className={buttonClass} onClick={onReconnect ?? (() => setAttempt((value) => value + 1))} type="button">Sambung semula</button>
            </div>
            {error && <details><summary className="min-h-11 cursor-pointer py-3 text-xs text-slate-300 light:text-slate-700">Butiran sambungan</summary><p className="text-xs leading-5 text-red-300 light:text-red-700" role="alert">{error}</p></details>}
            {controlError && <p className="text-xs text-red-300 light:text-red-700" role="alert">{controlError}</p>}
        </div>
    </div>;
}

function CameraCard({ camera, automatic, staff, compact }: { camera: LocalCamera; automatic: boolean; staff: boolean; compact: boolean }) {
    const [source, setSource] = useState(automatic ? null : camera.source);
    const [revision, setRevision] = useState(0);
    const [url, setUrl] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [stopped, setStopped] = useState(false);
    const [connectionAttempt, setConnectionAttempt] = useState(0);
    const reconnect = useCallback(() => setConnectionAttempt((value) => value + 1), []);

    useEffect(() => {
        if (!automatic || stopped) { return; }
        let active = true;
        let retry: ReturnType<typeof setTimeout> | undefined;
        setBusy(true);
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
        }).finally(() => { if (active) { setBusy(false); } });
        return () => { active = false; clearTimeout(retry); };
    }, [automatic, stopped, camera.id, connectionAttempt, reconnect, staff]);

    async function connect(event: FormEvent) {
        event.preventDefault();
        setBusy(true); setError(null);
        try {
            setSource(await connectLocalCamera(camera.id, url.trim()));
            setRevision((value) => value + 1);
            setUrl('');
        } catch (reason) { setError(reason instanceof Error ? reason.message : 'Sambungan kamera gagal.'); }
        finally { setBusy(false); }
    }

    async function disconnect() {
        setStopped(true);
        setSource(null);
        setError(null);
        if (staff) {
            setBusy(false);
            return;
        }
        setBusy(true);
        try { await disconnectLocalCamera(camera.id); setSource(null); }
        catch (reason) { setError(reason instanceof Error ? reason.message : 'Kamera tidak dapat diputuskan.'); }
        finally { setBusy(false); }
    }

    return <Panel eyebrow={camera.channel} title={camera.name}>
        {source ? <HlsVideo name={camera.name} onReconnect={automatic && !stopped ? reconnect : undefined} revision={revision} source={source} /> : <div className="flex aspect-video items-center justify-center bg-black p-6 text-center text-sm text-slate-300" role="status">{automatic && !stopped ? busy ? 'Menyambung kamera…' : 'Menunggu sambungan semula…' : 'Belum disambungkan'}</div>}
        <details open={!compact || stopped || Boolean(error) || !automatic}>
            <summary className="min-h-11 cursor-pointer px-4 py-3 text-xs font-semibold text-slate-200 light:text-slate-800">Kawalan kamera</summary>
        <div className="flex flex-col gap-3 border-t border-slate-700/50 p-4 light:border-slate-300">
            {automatic && <div className="flex flex-wrap items-center justify-between gap-3"><p className="flex-1 text-xs leading-5 text-slate-300 light:text-slate-700">Video dimainkan secara automatik tanpa audio. Sambungan dicuba semula jika terputus.</p>{stopped && <button className={buttonClass} disabled={busy} onClick={() => { setStopped(false); reconnect(); }} type="button">Sambung semula</button>}</div>}
            {!automatic && <p className="text-xs leading-5 text-slate-300 light:text-slate-700">{staff ? 'Sambungan DSS belum dikonfigurasi.' : 'Login automatik belum diaktifkan. Untuk ujian sementara, gunakan URL yang berjaya dimainkan dalam VLC.'}</p>}
            {error && <p className="text-xs text-red-300 light:text-red-700" role="alert">{error}</p>}
            {!staff && <details open={!automatic}>
                <summary className="min-h-11 cursor-pointer py-3 text-xs font-semibold text-slate-200 light:text-slate-800">URL daripada Postman</summary>
            <form className="flex flex-col gap-3" onSubmit={(event) => void connect(event)}>
                <label className="flex flex-col gap-2 text-xs text-slate-300 light:text-slate-700" htmlFor={`stream-${camera.id}`}>
                    streamUrl {camera.name}
                    <input autoComplete="off" className="min-h-11 w-full rounded-lg border border-slate-600 bg-ink-950 px-3 py-2 text-sm text-white placeholder:text-slate-400 light:border-slate-300 light:bg-white light:text-slate-900" id={`stream-${camera.id}`} maxLength={4096} onChange={(event) => setUrl(event.target.value)} placeholder="Tampal URL HTTPS daripada Postman" required spellCheck={false} type="password" value={url} />
                </label>
                <p className="text-xs leading-5 text-slate-400 light:text-slate-600">Guna URL penuh untuk channel di atas, tanpa tanda petik. Gantikan URL apabila sesi DSS tamat.</p>
                <div className="flex flex-wrap gap-2">
                    <button className="min-h-11 cursor-pointer rounded-lg bg-cyan-700 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-800 disabled:cursor-wait disabled:opacity-50" disabled={busy} type="submit">{busy ? 'Memproses…' : source ? 'Ganti URL & mainkan' : 'Sambung kamera'}</button>
                </div>
            </form>
            </details>}
        {(source || (automatic && !stopped)) && <button className={`${buttonClass} self-start`} onClick={() => void disconnect()} type="button">{staff ? 'Hentikan video' : 'Putuskan kamera'}</button>}
        </div>
        </details>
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
            : cameras?.length ? <div className={`grid items-start gap-4 ${cameras.length > 2 ? 'sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5' : 'xl:grid-cols-2'}`}>{cameras.map((camera) => <CameraCard automatic={automatic} camera={camera} compact={cameras.length > 2} key={camera.id} staff={staff} />)}</div>
                : cameras ? <p className="text-sm text-slate-400 light:text-slate-600" role="status">Tiada kamera DSS dikonfigurasi.</p>
                : <p className="text-sm text-slate-400 light:text-slate-600" role="status">{staff ? 'Memuatkan kamera DSS…' : 'Memuatkan kamera local…'}</p>}
    </section>;
}
