<?php

namespace App\Http\Controllers\Concerns;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

trait ReadsDashboardSources
{
    /**
     * @param  array<string, string|int>  $query
     * @return array<array-key, mixed>
     */
    private function fetch(string $url, array $query = []): array
    {
        try {
            $response = Http::acceptJson()->connectTimeout(4)->timeout(9)->withoutRedirecting()->get($url, $query);
        } catch (ConnectionException) {
            abort(502, 'Sambungan ke sumber data gagal.');
        }

        abort_unless($response->successful(), 502, 'Sumber data tidak tersedia.');
        $payload = $response->json();
        abort_unless(is_array($payload), 502, 'Format sumber data tidak dikenali.');

        return $payload;
    }

    /** @param callable(): array<array-key, mixed> $load */
    private function sourceResponse(string $key, string $source, callable $load, int $ttl = 300): JsonResponse
    {
        $snapshot = Cache::remember('dashboard-source:v2:'.$key, $ttl, fn (): array => [
            'data' => $load(),
            'meta' => ['source' => $source, 'receivedAt' => now()->toIso8601String()],
        ]);

        return response()->json($snapshot)->header('Cache-Control', 'private, no-store');
    }
}
