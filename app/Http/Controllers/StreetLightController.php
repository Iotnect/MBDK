<?php

namespace App\Http\Controllers;

use App\Services\SbLightingClient;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class StreetLightController extends Controller
{
    private const CACHE_KEY = 'dashboard-source:v2:street-lights';

    private const FAILURE_KEY = self::CACHE_KEY.':failed';

    public function __invoke(SbLightingClient $lighting): JsonResponse
    {
        if (! $lighting->isConfigured()) {
            return response()->json([
                'code' => 'not_configured',
                'message' => 'Sambungan SB Lighting belum dikonfigurasi.',
            ], 503)->header('Cache-Control', 'private, no-store');
        }

        $snapshot = Cache::get(self::CACHE_KEY);
        if ($snapshot === null) {
            try {
                $snapshot = Cache::lock(self::CACHE_KEY.':lock', 60)->block(5, fn (): array => $this->refresh($lighting));
            } catch (LockTimeoutException) {
                abort(503, 'Data SB Lighting sedang dimuatkan.');
            }
        }

        return response()->json($snapshot)->header('Cache-Control', 'private, no-store');
    }

    /** @return array{data: array<string, mixed>, meta: array{source: string, receivedAt: string}} */
    private function refresh(SbLightingClient $lighting): array
    {
        $snapshot = Cache::get(self::CACHE_KEY);
        if ($snapshot !== null) {
            return $snapshot;
        }
        // Repeated failed logins could lock the vendor account.
        abort_if(Cache::has(self::FAILURE_KEY), 502, 'Sumber data tidak tersedia.');

        try {
            $data = $lighting->snapshot();
        } catch (RuntimeException $exception) {
            Log::warning('SB Lighting refresh failed.', ['reason' => $exception->getMessage()]);
            Cache::put(self::FAILURE_KEY, true, 60);
            abort(502, 'Sumber data tidak tersedia.');
        }

        $snapshot = [
            'data' => $data,
            'meta' => ['source' => 'SB Lighting', 'receivedAt' => now()->toIso8601String()],
        ];
        Cache::put(self::CACHE_KEY, $snapshot, in_array(null, $data, true) ? 60 : 300);

        return $snapshot;
    }
}
