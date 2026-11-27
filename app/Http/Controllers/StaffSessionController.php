<?php

namespace App\Http\Controllers;

use App\Mail\EisLoginCode;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;
use Throwable;

class StaffSessionController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $authorized = $request->user() !== null
            && Gate::allows('access-staff')
            && $request->session()->get('staff.verified_user') === $request->user()->getKey()
            && (int) $request->session()->get('staff.last_activity', 0) > now()->timestamp - 900;
        if ($authorized) {
            $request->session()->put('staff.last_activity', now()->timestamp);
        }

        return response()->json(['data' => [
            'authorized' => $authorized,
            'user' => $authorized ? $request->user()->only(['id', 'name', 'email', 'role']) : null,
            'permissions' => $authorized ? array_values(array_filter(['view-eis', 'view-skb', 'write-finance'], fn (string $ability): bool => Gate::allows($ability))) : [],
            'csrfToken' => csrf_token(),
        ]])->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request): JsonResponse
    {
        $credentials = $request->validate(['email' => ['required', 'email', 'max:254'], 'password' => ['required', 'string', 'max:1024']]);
        $credentials['email'] = mb_strtolower(trim($credentials['email']));
        $subject = hash('sha256', $credentials['email']);
        $request->session()->forget('staff.challenge');
        $this->checkLock($request, $subject);
        if (! Auth::validate($credentials)) {
            $this->failed($request, $subject);
        }
        $user = User::where('email', $credentials['email'])->firstOrFail();
        if (! Gate::forUser($user)->allows('access-staff')) {
            $this->audit($request, 'access_denied', $subject, $user);
            abort(403, 'Akses kakitangan tidak dibenarkan.');
        }
        if (($user->last_login_at ?? $user->created_at)->lt(now()->subMonths(6))) {
            $this->audit($request, 'account_inactive', $subject, $user);
            abort(403, 'Akaun tidak aktif. Hubungi pentadbir.');
        }
        $demoCode = $user->isDemoSuperadmin() ? config('demo.superadmin_otp') : null;
        $usesDemoCode = is_string($demoCode) && preg_match('/\A[0-9]{6}\z/', $demoCode) === 1;
        if (! $usesDemoCode) {
            $transport = config('mail.mailers.'.config('mail.default').'.transport');
            abort_unless(in_array($transport, ['smtp', 'ses', 'postmark', 'resend', 'mailgun'], true), 503, 'Penghantaran OTP belum dikonfigurasi.');
        }
        $code = $usesDemoCode ? $demoCode : (string) random_int(100000, 999999);
        $request->session()->regenerate();
        $request->session()->put('staff.challenge', [
            'user_id' => $user->getKey(), 'subject' => $subject,
            'hash' => Hash::make($code), 'expires' => now()->timestamp + 300,
        ]);
        if (! $usesDemoCode) {
            try {
                Mail::to($user)->send(new EisLoginCode($code));
            } catch (Throwable) {
                $request->session()->forget('staff.challenge');
                $this->audit($request, 'otp_delivery_failed', $subject, $user);
                abort(503, 'Penghantaran OTP gagal. Cuba semula.');
            }
        }
        $this->audit($request, 'mfa_challenge', $subject, $user);

        return response()->json(['data' => [
            'mfaRequired' => true,
            'otpDelivery' => $usesDemoCode ? 'demo' : 'email',
            'csrfToken' => csrf_token(),
        ]])->header('Cache-Control', 'private, no-store');
    }

    public function verify(Request $request): JsonResponse
    {
        $validated = $request->validate(['code' => ['required', 'string', 'regex:/^[0-9]{6}$/']]);
        $challenge = $request->session()->get('staff.challenge');
        abort_unless(is_array($challenge), 401, 'Sila log masuk semula.');
        $this->checkLock($request, $challenge['subject']);
        if ($challenge['expires'] <= now()->timestamp || ! Hash::check($validated['code'], $challenge['hash'])) {
            $this->failed($request, $challenge['subject']);
        }
        $request->session()->forget('staff.challenge');
        $user = User::findOrFail($challenge['user_id']);
        abort_unless(hash_equals($challenge['subject'], hash('sha256', mb_strtolower($user->email))), 401, 'Sila log masuk semula.');
        abort_unless(Gate::forUser($user)->allows('access-staff'), 403, 'Akses kakitangan tidak dibenarkan.');
        Auth::login($user);
        $request->session()->regenerate();
        $request->session()->put('staff.verified_user', $user->getKey());
        $request->session()->put('staff.last_activity', now()->timestamp);
        $user->forceFill(['last_login_at' => now()])->save();
        RateLimiter::clear('eis-failures:'.$challenge['subject']);
        $this->audit($request, 'login_success', $challenge['subject'], $user);

        return $this->show($request);
    }

    public function destroy(Request $request): JsonResponse
    {
        if ($request->user()) {
            $this->audit($request, 'logout', hash('sha256', $request->user()->email), $request->user());
        }
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return $this->show($request);
    }

    private function checkLock(Request $request, string $subject): void
    {
        if (Cache::has('eis-locked:'.$subject)) {
            $this->audit($request, 'account_locked', $subject);
            abort(429, 'Akaun disekat selama 30 minit selepas tiga cubaan gagal.');
        }
    }

    private function failed(Request $request, string $subject): never
    {
        $attempts = RateLimiter::hit('eis-failures:'.$subject, 1800);
        $this->audit($request, 'login_failed', $subject);
        if ($attempts >= 3) {
            Cache::put('eis-locked:'.$subject, true, now()->addMinutes(30));
            $request->session()->forget('staff.challenge');
            abort(429, 'Akaun disekat selama 30 minit selepas tiga cubaan gagal.');
        }
        throw ValidationException::withMessages(['email' => 'Kelayakan atau kod pengesahan tidak sah.']);
    }

    private function audit(Request $request, string $event, string $subject, ?User $user = null): void
    {
        DB::table('eis_auth_events')->insert([
            'user_id' => $user?->getKey(), 'event' => $event,
            'subject_hash' => $subject, 'ip_address' => $request->ip(),
            'device_id' => hash('sha256', (string) $request->userAgent()), 'created_at' => now(),
        ]);
    }
}
