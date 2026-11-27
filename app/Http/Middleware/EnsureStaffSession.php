<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\Response;

class EnsureStaffSession
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        abort_unless($request->user(), 401, 'Sila log masuk semula.');
        abort_unless(Gate::allows('access-staff'), 403, 'Akses kakitangan tidak dibenarkan.');
        if ($request->session()->get('staff.verified_user') !== $request->user()?->getKey()
            || (int) $request->session()->get('staff.last_activity', 0) <= now()->timestamp - 900) {
            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
            abort(401, 'Sesi kakitangan tamat. Sila log masuk semula.');
        }
        if (! $request->isMethod('GET')) {
            $request->session()->put('staff.last_activity', now()->timestamp);
        }

        return $next($request);
    }
}
