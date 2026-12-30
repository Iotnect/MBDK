import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, Eye, EyeOff, KeyRound, Moon, ShieldCheck, Siren, Sun, UserCog, Users } from 'lucide-react';
import { isDemoAuth, useAuth } from '../auth';
import { HardcodedIndicator } from '../components/ui';
import type { OtpDelivery } from '../services/session';
import type { UserRole } from '../types';

const crestUrl = `${import.meta.env.BASE_URL}logo.mbdk.png`;

const personas = [
    { role: 'it' as const, label: 'Jabatan Teknologi Maklumat', detail: 'Akses penuh · pentadbiran · konfigurasi integrasi', icon: UserCog },
    { role: 'management' as const, label: 'Pengurusan Atasan', detail: 'Dashboard eksekutif · laporan · analitik', icon: Building2 },
    { role: 'enforcement' as const, label: 'Pegawai Penguat Kuasa', detail: 'CCTV · dron · trafik · GIS · parkir', icon: Siren },
];

export function LoginPage() {
    const [theme, setTheme] = useState<'light' | 'dark'>(() => {
        try {
            return localStorage.getItem('mbdk-theme') === 'light' ? 'light' : 'dark';
        } catch {
            return 'dark';
        }
    });
    const [showPassword, setShowPassword] = useState(false);
    const [persona, setPersona] = useState<UserRole>('enforcement');
    const [step, setStep] = useState<'credentials' | 'mfa'>('credentials');
    const [otpDelivery, setOtpDelivery] = useState<OtpDelivery>('email');
    const { signIn, beginSignIn } = useAuth();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const navigate = useNavigate();
    /** A visitor may leave while a code is being verified; the late response must not pull them back. */
    const onPage = useRef(false);

    useEffect(() => {
        onPage.current = true;
        return () => { onPage.current = false; };
    }, []);

    const instructions = step === 'credentials'
        ? 'Masukkan kelayakan anda untuk meneruskan.'
        : (otpDelivery === 'demo' ? 'Masukkan kod pengesahan demo 6 digit.' : 'Masukkan kod 6 digit yang dihantar ke e-mel berdaftar.');

    function toggleTheme() {
        const nextTheme = theme === 'dark' ? 'light' : 'dark';
        setTheme(nextTheme);
        try {
            localStorage.setItem('mbdk-theme', nextTheme);
        } catch {
            // The theme remains usable when browser storage is unavailable.
        }
    }

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        setBusy(true);
        setError('');
        try {
            if (step === 'credentials') {
                setOtpDelivery(await beginSignIn(String(values.get('email')), String(values.get('password'))));
                setStep('mfa');
                return;
            }
            await signIn(String(values.get('code')), persona);
            if (onPage.current) { navigate('/dashboard'); }
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Log masuk gagal. Sila cuba semula.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <main className="app-shell relative grid min-h-screen bg-ink-950 lg:grid-cols-2" data-theme={theme}>
            <Link className="absolute left-5 top-5 z-10 flex h-10 items-center gap-2 rounded-lg border border-slate-700 bg-ink-800 px-3 text-xs font-semibold text-slate-200 hover:border-cyan-400 hover:text-cyan-300 light:border-slate-300 light:text-slate-700 light:hover:border-cyan-700 light:hover:text-cyan-700" to="/">
                <ArrowLeft aria-hidden="true" size={16} /> Kembali ke Portal Awam
            </Link>
            <button aria-label={theme === 'dark' ? 'Aktifkan light mode' : 'Aktifkan dark mode'} aria-pressed={theme === 'light'} className="absolute right-5 top-5 z-10 flex size-10 items-center justify-center rounded-lg border border-slate-700 bg-ink-800 text-slate-200 hover:border-cyan-400 hover:text-cyan-300 light:border-slate-300 light:text-slate-700 light:hover:border-cyan-700 light:hover:text-cyan-700" onClick={toggleTheme} title={theme === 'dark' ? 'Light mode' : 'Dark mode'} type="button">
                {theme === 'dark' ? <Sun aria-hidden="true" size={16} /> : <Moon aria-hidden="true" size={16} />}
            </button>
            <section className="relative hidden overflow-hidden border-r border-slate-800 light:border-slate-300 lg:flex lg:flex-col lg:items-center lg:justify-center">
                <div className="absolute inset-0 soft-grid opacity-50" />
                <div className="relative flex max-w-md flex-col items-center px-10 text-center">
                    <img alt="Jata MBDK" className="h-40 w-32 object-contain" src={crestUrl} />
                    <h1 className="mt-7 text-3xl font-bold tracking-tight text-white light:text-slate-900">Dashboard Pemantauan Pintar MBDK</h1>
                    <p className="mt-3 text-sm text-slate-400 light:text-slate-600">Pemantauan bandar bersepadu untuk Bandaraya Diraja Klang</p>
                    <div className="mt-8 flex gap-5 text-slate-600 light:text-slate-500"><ShieldCheck size={20} /><KeyRound size={20} /><Users size={20} /></div>
                </div>
            </section>

            <section className="flex items-center justify-center px-5 pb-12 pt-20 lg:pt-12">
                <form aria-busy={busy} className="w-full max-w-lg" onSubmit={(event) => void submit(event)}>
                    <div className="mb-8 flex items-center gap-3 lg:hidden"><img alt="Jata MBDK" className="h-14 w-12 object-contain" src={crestUrl} /><div><p className="font-bold text-white light:text-slate-900">Pemantauan Pintar MBDK</p><p className="text-xs text-slate-500">Bandaraya Diraja Klang</p></div></div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-400 light:text-cyan-700">Akses Kakitangan</p>
                    <div className="mt-2 flex items-center gap-2">
                        {(isDemoAuth || (step === 'mfa' && otpDelivery === 'demo')) && <HardcodedIndicator label={step === 'mfa' ? 'MFA simulasi' : 'Log masuk simulasi'} />}
                        <h2 className="text-3xl font-bold text-white light:text-slate-900">{step === 'credentials' ? 'Log masuk' : 'Pengesahan MFA'}</h2>
                    </div>
                    <p className="mt-2 text-sm text-slate-400 light:text-slate-600">{instructions}</p>
                    {error && <p className="mt-4 text-sm text-red-300 light:text-red-700" role="alert">{error}</p>}

                    {step === 'credentials' ? (
                        <div className="mt-8 flex flex-col gap-5" key="credentials">
                            <label className="flex flex-col gap-2 text-xs font-medium text-slate-300 light:text-slate-700">Nama pengguna<input autoComplete="username" className="rounded-lg border border-slate-700 bg-ink-800 px-4 py-3 text-sm text-white placeholder:text-slate-600 light:border-slate-300 light:text-slate-900" defaultValue={isDemoAuth ? 'penguatkuasa@mbdk.com' : undefined} name="email" required type="email" /></label>
                            <label className="flex flex-col gap-2 text-xs font-medium text-slate-300 light:text-slate-700">Kata laluan<span className="relative"><input autoComplete="current-password" className="w-full rounded-lg border border-slate-700 bg-ink-800 px-4 py-3 pr-12 text-sm text-white placeholder:text-slate-600 light:border-slate-300 light:text-slate-900" defaultValue={isDemoAuth ? 'demonstrasi' : undefined} name="password" required type={showPassword ? 'text' : 'password'} /><button aria-label={showPassword ? 'Sembunyikan kata laluan' : 'Tunjukkan kata laluan'} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 light:text-slate-600" onClick={() => setShowPassword((value) => !value)} type="button">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
                        </div>
                    ) : (
                        <div className="mt-8" key="mfa"><label className="flex flex-col gap-2 text-xs font-medium text-slate-300 light:text-slate-700">Kod pengesahan<input autoComplete="one-time-code" autoFocus className="rounded-lg border border-cyan-500/50 bg-ink-800 px-4 py-4 text-center text-2xl font-bold tracking-[0.5em] text-white light:border-cyan-700 light:text-slate-900" defaultValue={isDemoAuth ? '246810' : undefined} inputMode="numeric" maxLength={6} minLength={6} name="code" pattern="[0-9]{6}" required /></label></div>
                    )}

                    {isDemoAuth && <div className="mt-7 rounded-xl border border-slate-700 bg-ink-900 p-4 light:border-slate-300">
                        <div className="flex items-center justify-between gap-3"><p className="flex items-center gap-2 text-xs font-semibold text-slate-300 light:text-slate-700"><HardcodedIndicator />Persona demonstrasi</p><span className="rounded bg-amber-400/10 px-2 py-1 text-[9px] font-bold uppercase text-amber-300 light:text-amber-800">Bukan produksi</span></div>
                        <div className="mt-3 flex flex-col gap-2">
                            {personas.map(({ role, label, detail, icon: Icon }) => <button className={`flex items-center gap-3 rounded-lg border p-3 text-left ${persona === role ? 'border-cyan-500/60 bg-cyan-500/10' : 'border-slate-700 bg-ink-800 hover:border-slate-600 light:border-slate-300 light:hover:border-slate-500'}`} key={role} onClick={() => setPersona(role)} type="button"><span className={`rounded-lg p-2 ${persona === role ? 'bg-cyan-500/20 text-cyan-300 light:text-cyan-700' : 'bg-slate-800 text-slate-500 light:text-slate-600'}`}><Icon size={16} /></span><span><span className="block text-xs font-semibold text-slate-200 light:text-slate-900">{label}</span><span className="mt-1 block text-[10px] text-slate-500 light:text-slate-600">{detail}</span></span></button>)}
                        </div>
                    </div>}

                    <button className="mt-6 w-full cursor-pointer rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-wait disabled:opacity-50" disabled={busy} type="submit">{step === 'credentials' ? 'Teruskan dengan MFA' : 'Sahkan & buka dashboard'}</button>
                    {step === 'mfa' && <button className="mt-3 w-full px-4 py-2 text-xs text-slate-500 hover:text-white light:text-slate-600 light:hover:text-slate-900" onClick={() => setStep('credentials')} type="button">Kembali ke kelayakan</button>}
                    <p className="mt-7 text-center text-[11px] leading-5 text-slate-400 light:text-slate-600">{isDemoAuth ? 'Mockup demonstrasi. Tiada kelayakan sebenar dihantar atau disimpan.' : 'Akses modul ditentukan mengikut peranan akaun kakitangan.'}</p>
                </form>
            </section>
        </main>
    );
}
