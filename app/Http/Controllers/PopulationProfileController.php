<?php

namespace App\Http\Controllers;

use App\Http\Requests\SaveDistrictPopulationYearRequest;
use App\Http\Requests\SavePopulationProfileRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class PopulationProfileController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'data' => DB::table('population_profiles')->orderByDesc('year')->get(),
        ])->header('Cache-Control', 'no-store');
    }

    public function update(SavePopulationProfileRequest $request): JsonResponse
    {
        $record = $request->validated();
        $now = now();
        DB::table('population_profiles')->upsert([
            [...$record, 'created_at' => $now, 'updated_at' => $now],
        ], ['year'], array_diff(array_keys($record), ['year']));

        return response()->json([
            'data' => DB::table('population_profiles')->where('year', $record['year'])->first(),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function districtIndex(): JsonResponse
    {
        return response()->json([
            'data' => DB::table('district_population_years')->orderByDesc('year')->get(),
        ])->header('Cache-Control', 'no-store');
    }

    public function updateDistrict(SaveDistrictPopulationYearRequest $request): JsonResponse
    {
        $record = $request->validated();
        $now = now();
        DB::table('district_population_years')->upsert([
            [...$record, 'created_at' => $now, 'updated_at' => $now],
        ], ['year'], array_diff(array_keys($record), ['year']));

        return response()->json([
            'data' => DB::table('district_population_years')->where('year', $record['year'])->first(),
        ])->header('Cache-Control', 'private, no-store');
    }
}
