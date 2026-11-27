<?php

namespace App\Http\Controllers;

use App\Services\EisSnapshot;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Throwable;

class EisDashboardController extends Controller
{
    public function __invoke(Request $request, EisSnapshot $snapshots): JsonResponse
    {
        $year = $this->reportingYear($request);
        abort_unless(config('services.eis.enabled'), 503, 'EIS integration is disabled.');
        $snapshot = $snapshots->read($year);
        abort_if($snapshot === null, 503, 'EIS snapshot is not available yet.');

        return $this->snapshotResponse($snapshot);
    }

    public function refresh(Request $request, EisSnapshot $snapshots): JsonResponse
    {
        $year = $this->reportingYear($request);
        abort_unless(config('services.eis.enabled'), 503, 'EIS integration is disabled.');
        $previous = $snapshots->read($year);
        if ($previous !== null && Carbon::parse($previous['receivedAt'])->gt(now()->subMinute())) {
            return $this->snapshotResponse($previous);
        }
        try {
            $snapshot = $snapshots->sync($year, details: (bool) ($previous['hasDetails'] ?? false));
        } catch (Throwable $exception) {
            Log::warning('EIS source refresh failed; previous snapshot retained.', ['year' => $year, 'failure_type' => $exception::class]);
            abort_if($previous === null, 503, 'Penyegerakan eKompaun gagal. Tiada snapshot tersedia.');

            return $this->snapshotResponse($previous, syncFailed: true);
        }

        return $this->snapshotResponse($snapshot, syncPerformed: true);
    }

    private function reportingYear(Request $request): int
    {
        $validated = $request->validate(['year' => ['sometimes', 'integer', 'min:2000', 'max:'.now('Asia/Kuala_Lumpur')->year]]);

        return (int) ($validated['year'] ?? now('Asia/Kuala_Lumpur')->year);
    }

    /** @param array<string, mixed> $snapshot */
    private function snapshotResponse(array $snapshot, bool $syncFailed = false, bool $syncPerformed = false): JsonResponse
    {
        $stale = Carbon::parse($snapshot['receivedAt'])->lt(now()->subHours(2));

        return response()->json([
            'data' => $snapshot,
            'meta' => ['source' => 'eKompaun EIS', 'receivedAt' => $snapshot['receivedAt'], 'freshness' => $stale ? 'stale' : 'recent', 'degraded' => $stale || $syncFailed, 'syncFailed' => $syncFailed, 'syncPerformed' => $syncPerformed],
        ])->header('Cache-Control', 'private, no-store');
    }
}
