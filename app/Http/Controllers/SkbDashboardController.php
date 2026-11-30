<?php

namespace App\Http\Controllers;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class SkbDashboardController extends Controller
{
    public function __invoke(Request $request, string $dataset): JsonResponse
    {
        $definition = config('skb.datasets.'.$dataset);
        abort_unless(is_array($definition), 404);
        abort_unless(config('skb.enabled'), 503, 'Integrasi SKB belum diaktifkan.');
        $datasetId = (string) ($definition['id'] ?? '');
        abort_unless(Str::isUuid($datasetId), 503, $definition['notice']);
        abort_if($dataset === 'expenditure' && strcasecmp($datasetId, config('skb.datasets.other.id')) === 0, 503, $definition['notice']);
        $validated = $request->validate([
            'datefiscal' => ['required', 'date_format:Y-m-d', 'regex:/^\d{4}-12-31$/'],
            'dateto' => ['required', 'date_format:Y-m-d', 'after_or_equal:2000-01-01', 'before_or_equal:'.now('Asia/Kuala_Lumpur')->toDateString(), 'before_or_equal:datefiscal'],
        ]);
        abort_unless(substr($validated['datefiscal'], 0, 4) === substr($validated['dateto'], 0, 4), 422, 'Tarikh mesti dalam tahun fiskal yang dipilih.');
        $parameters = $definition['dates'] ? $validated : [];
        if ($dataset === 'deposits') {
            $parameters['deptcode'] = '%';
        }
        try {
            $response = Http::acceptJson()->connectTimeout(5)->timeout(25)->withoutRedirecting()
                ->get('https://skb.mpklang.gov.my/data-api/api/dataset/'.$datasetId.'/data', $parameters);
        } catch (ConnectionException) {
            abort(502, 'Sambungan SKB gagal. Cuba semula.');
        }
        abort_unless($response->successful(), 502, 'Sumber SKB belum tersedia untuk tempoh ini.');
        $data = $response->json();
        abort_unless(is_array($data) && array_is_list($data), 502, 'Format respons SKB tidak dikenali.');

        return response()->json(['data' => $data, 'meta' => [
            'source' => 'SKB EIS', 'receivedAt' => now()->toIso8601String(),
            'datefiscal' => $validated['datefiscal'], 'dateto' => $definition['dates'] ? $validated['dateto'] : null,
            'notice' => $dataset === 'expenditure' ? null : $definition['notice'],
        ]])->header('Cache-Control', 'private, no-store');
    }
}
