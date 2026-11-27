<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\Response;

class EnsureCctvAccess
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next, string $access = 'machine'): Response
    {
        abort_unless(config('cctv.enabled'), 404);
        if ($access === 'staff') {
            Gate::authorize('view-cctv');

            return $next($request);
        }

        $key = config('cctv.api_key');
        abort_unless(is_string($key) && strlen($key) >= 32
            && hash_equals($key, $request->bearerToken() ?? ''), 401, 'Akses backend CCTV tidak sah.');

        return $next($request);
    }
}
