import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { connectLocalCamera, disconnectLocalCamera, readLocalCameras, startDssCamera, type LocalCamera } from '../services/cctv';
import { Panel } from './ui';

const buttonClass = 'min-h-11 cursor-pointer rounded-lg border border-slate-500 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:cursor-wait disabled:opacity-50 light:border-slate-500 light:text-slate-800 light:hover:bg-slate-100';

function HlsVideo({ source, name, onReconnect, onVideo }: { source: string; name: string; onReconnect?: () => void; onVideo?: (video: HTMLVideoElement | null) => void }) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [status, setStatus] = useState('Menyambung…');
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [retryable, setRetryable] = useState(true);

    useEffect(() => {
        onVideo?.(videoRef.current);
        return () => onVideo?.(null);
    }, [onVideo]);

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
        setError(null);
        setRetryable(true);
        setStatus('Menyambung…');
        const timeout = setTimeout(() => {
            setError('Video belum diterima. Semak kamera, pilihan stream dan URL DSS yang terkini.');
        }, 35_000);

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
                        void video.play().catch(() => { clearTimeout(timeout); setStatus('Tekan Play untuk mula'); });
                        return;
                    }
                    setRetryable(false);
                    throw new Error('Browser ini tidak menyokong HLS. Cuba Chrome atau Edge terkini.');
                }
                const hls = new Hls({ maxBufferLength: 20, backBufferLength: 10 });
                dispose = () => hls.destroy();
                hls.on(Hls.Events.MANIFEST_PARSED, () => { void video!.play().catch(() => { clearTimeout(timeout); setStatus('Tekan Play untuk mula'); }); });
                hls.on(Hls.Events.ERROR, (_event, data) => {
                    if (!data.fatal) { return; }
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
                    clearTimeout(timeout);
                    setError(reason instanceof Error ? reason.message : 'Sambungan video gagal.');
                }
            }
        }
        void start();
        const playing = () => { clearTimeout(timeout); setError(null); setStatus('Langsung'); };
        const waiting = () => setStatus('Menimbal…');
        const progressing = () => {
            if (!video.paused && video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
                setStatus('Langsung');
            }
        };
        const paused = () => setStatus('Dijeda');
        const failed = () => { clearTimeout(timeout); setRetryable(video.error?.code === MediaError.MEDIA_ERR_NETWORK); setError('Video tidak dapat dimainkan. Semak stream dan codec kamera.'); };
        video.addEventListener('playing', playing);
        video.addEventListener('waiting', waiting);
        video.addEventListener('timeupdate', progressing);
        video.addEventListener('pause', paused);
        video.addEventListener('error', failed);
        return () => {
            controller.abort();
            clearTimeout(timeout);
            dispose?.();
            video.removeEventListener('playing', playing);
            video.removeEventListener('waiting', waiting);
            video.removeEventListener('timeupdate', progressing);
            video.removeEventListener('pause', paused);
            video.removeEventListener('error', failed);
            video.pause();
            video.removeAttribute('src');
            video.load();
        };
    }, [source, attempt]);

    return <div>
        <div className="relative aspect-video bg-black">
            <video ref={videoRef} aria-label={`Suapan langsung ${name}`} autoPlay className="size-full object-contain" controls muted playsInline />
        </div>
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 p-3">
            <p className={`min-w-0 flex-1 text-xs ${error ? 'text-red-300 light:text-red-700' : 'text-slate-300 light:text-slate-700'}`} role="status">{error ?? status}</p>
            <button className={buttonClass} onClick={onReconnect ?? (() => setAttempt((value) => value + 1))} type="button">Sambung semula</button>
        </div>
    </div>;
}

function CameraCard({ camera, automatic, staff, compact, onVideo }: { camera: LocalCamera; automatic: boolean; staff: boolean; compact: boolean; onVideo: (id: string, video: HTMLVideoElement | null) => void }) {
    const [source, setSource] = useState(automatic ? null : camera.source);
    const [revision, setRevision] = useState(0);
    const [url, setUrl] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [stopped, setStopped] = useState(false);
    const [connectionAttempt, setConnectionAttempt] = useState(0);
    const reconnect = useCallback(() => setConnectionAttempt((value) => value + 1), []);
    const publishVideo = useCallback((video: HTMLVideoElement | null) => onVideo(camera.id, video), [camera.id, onVideo]);

    useEffect(() => {
        if (!automatic || stopped) { return; }
        let active = true;
        let retry: ReturnType<typeof setTimeout> | undefined;
        setBusy(true);
        setError(null);
        setSource(null);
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
        {source ? <HlsVideo key={revision} name={camera.name} onReconnect={automatic && !stopped ? reconnect : undefined} onVideo={publishVideo} source={source} /> : <div className="flex aspect-video items-center justify-center bg-black p-6 text-center text-sm text-slate-300" role="status">{automatic && !stopped ? busy ? 'Menyambung kamera…' : 'Menunggu sambungan semula…' : 'Belum disambungkan'}</div>}
        <details open={!compact || stopped || Boolean(error) || !automatic}>
            <summary className="min-h-11 cursor-pointer px-4 py-3 text-xs font-semibold text-slate-200 light:text-slate-800">Kawalan kamera sumber</summary>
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

function MirroredFeed({ camera, video, number }: { camera: LocalCamera; video: HTMLVideoElement | null; number: number }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [ready, setReady] = useState(false);
    const [paused, setPaused] = useState(false);
    const [waiting, setWaiting] = useState(true);
    const [fullscreenError, setFullscreenError] = useState(false);

    useEffect(() => {
        const canvas = canvasRef.current;
        const context = canvas?.getContext('2d', { alpha: false });
        setReady(false);
        setPaused(video?.paused ?? false);
        setWaiting(!video || video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA);
        if (!video || !canvas || !context) { return; }
        let frame = 0;
        let animation = 0;
        let lastDraw = 0;
        let drawn = false;
        const draw = (now: number) => {
            if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth && now - lastDraw >= 66) {
                const width = Math.min(video.videoWidth, 960);
                const height = Math.round(width * video.videoHeight / video.videoWidth);
                if (canvas.width !== width || canvas.height !== height) {
                    canvas.width = width;
                    canvas.height = height;
                }
                context.drawImage(video, 0, 0, width, height);
                lastDraw = now;
                if (!drawn) { drawn = true; setReady(true); setWaiting(false); }
            }
            if (video.requestVideoFrameCallback) { frame = video.requestVideoFrameCallback(draw); }
            else { animation = requestAnimationFrame(draw); }
        };
        const pause = () => setPaused(true);
        const play = () => { setPaused(false); setWaiting(false); };
        const buffer = () => setWaiting(true);
        video.addEventListener('pause', pause);
        video.addEventListener('playing', play);
        video.addEventListener('waiting', buffer);
        draw(performance.now());
        return () => {
            if (frame) { video.cancelVideoFrameCallback(frame); }
            cancelAnimationFrame(animation);
            video.removeEventListener('pause', pause);
            video.removeEventListener('playing', play);
            video.removeEventListener('waiting', buffer);
        };
    }, [video]);

    return <Panel eyebrow={`Paparan demo ${String(number).padStart(2, '0')}`} title={camera.name}>
        <div className="relative aspect-video bg-black">
            <canvas aria-label={`Paparan ulangan langsung ${number}: ${camera.name}`} className="size-full object-contain" height={540} ref={canvasRef} role="img" width={960} />
            {!ready && <p className="absolute inset-0 flex items-center justify-center bg-black p-4 text-center text-xs text-slate-300">Menunggu video kamera sumber…</p>}
        </div>
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 p-3">
            <p className="min-w-0 flex-1 text-xs text-slate-300 light:text-slate-700">{paused ? 'Dijeda pada kamera sumber' : waiting ? 'Menunggu video kamera sumber' : 'Ulangan langsung untuk demo'}</p>
            <button className={buttonClass} disabled={!ready} onClick={() => { setFullscreenError(false); void canvasRef.current?.requestFullscreen().catch(() => setFullscreenError(true)); }} type="button">Skrin penuh</button>
        </div>
        {fullscreenError && <p className="px-3 pb-3 text-xs text-red-300 light:text-red-700" role="alert">Browser tidak membenarkan skrin penuh. Cuba sekali lagi.</p>}
    </Panel>;
}

export function LocalCctvPanel({ staff = false }: { staff?: boolean } = {}) {
    const [cameras, setCameras] = useState<LocalCamera[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [automatic, setAutomatic] = useState(false);
    const [expanded, setExpanded] = useState(true);
    const [videos, setVideos] = useState<Record<string, HTMLVideoElement | null>>({});
    const publishVideo = useCallback((id: string, video: HTMLVideoElement | null) => {
        setVideos((current) => current[id] === video ? current : { ...current, [id]: video });
    }, []);
    useEffect(() => {
        const controller = new AbortController();
        setError(null);
        void readLocalCameras(controller.signal, staff).then((session) => { setCameras(session.data); setAutomatic(session.automatic); }).catch((reason: unknown) => {
            if (!controller.signal.aborted) { setError(reason instanceof Error ? reason.message : 'Sambungan CCTV DSS tidak tersedia.'); }
        });
        return () => controller.abort();
    }, [attempt, staff]);

    return <section aria-label={staff ? 'CCTV Krematorium langsung' : 'CCTV Krematorium local'} className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-3xl text-sm leading-6 text-slate-300 light:text-slate-700">{expanded ? '10 paparan demo daripada 2 kamera Krematorium. Petak tambahan mengulang video langsung CAM 1 dan CAM 2, bukan kamera berbeza.' : 'Suapan langsung Krematorium daripada DSS Pro. CAM 1 dan CAM 2 dimainkan secara automatik apabila halaman ini dibuka.'}</p>
            <div aria-label="Bilangan paparan langsung" className="flex flex-wrap gap-2">{([false, true] as const).map((value) => <button aria-pressed={expanded === value} className={expanded === value ? 'min-h-11 cursor-pointer rounded-lg border border-cyan-600 bg-cyan-700 px-3 py-2 text-xs font-semibold text-white hover:bg-cyan-800' : buttonClass} key={String(value)} onClick={() => setExpanded(value)} type="button">{value ? '10 paparan demo' : '2 kamera asal'}</button>)}</div>
        </div>
        {error ? <div className="panel flex flex-wrap items-center justify-between gap-3 p-4"><p className="text-sm text-red-300 light:text-red-700" role="alert">{error}</p><button className={buttonClass} onClick={() => setAttempt((value) => value + 1)} type="button">Cuba semula</button></div>
            : cameras.length ? <div className={`grid items-start gap-4 ${expanded ? 'sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5' : 'xl:grid-cols-2'}`}>
                {cameras.map((camera) => <CameraCard automatic={automatic} camera={camera} compact={expanded} key={camera.id} onVideo={publishVideo} staff={staff} />)}
                {expanded && Array.from({ length: Math.max(0, 10 - cameras.length) }, (_, index) => {
                    const camera = cameras[index % cameras.length];
                    return <MirroredFeed camera={camera} key={`demo-${index}`} number={cameras.length + index + 1} video={videos[camera.id] ?? null} />;
                })}
            </div>
                : <p className="text-sm text-slate-400 light:text-slate-600" role="status">{staff ? 'Memuatkan kamera DSS…' : 'Memuatkan kamera local…'}</p>}
    </section>;
}
