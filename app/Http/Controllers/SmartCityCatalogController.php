<?php

namespace App\Http\Controllers;

use App\Http\Requests\ConfirmSmartCityIndicatorsRequest;
use App\Http\Requests\SaveSmartCityIndicatorRequest;
use App\Services\SmartCityCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SmartCityCatalogController extends Controller
{
    public function index(Request $request, SmartCityCatalog $catalog): JsonResponse
    {
        $year = now('Asia/Kuala_Lumpur')->year;
        $validated = $request->validate(['year' => ['sometimes', 'integer', 'min:2000', 'max:'.$year]]);

        return response()->json($catalog->report((int) ($validated['year'] ?? $year)))
            ->header('Cache-Control', 'no-store');
    }

    public function update(SaveSmartCityIndicatorRequest $request, int $indicator, SmartCityCatalog $catalog): JsonResponse
    {
        abort_unless(DB::table('smart_city_indicator_catalog')->where('code', $indicator)->exists(), 404);

        return response()->json(['data' => $catalog->saveIndicator($indicator, $request->validated())])
            ->header('Cache-Control', 'private, no-store');
    }

    public function confirm(ConfirmSmartCityIndicatorsRequest $request, SmartCityCatalog $catalog): JsonResponse
    {
        $validated = $request->validated();

        return response()->json(['data' => $catalog->confirmIndicators($validated['codes'], $validated['confirmed'])])
            ->header('Cache-Control', 'private, no-store');
    }
}
