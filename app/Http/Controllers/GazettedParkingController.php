<?php

namespace App\Http\Controllers;

use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class GazettedParkingController extends Controller
{
    public function index(): JsonResponse
    {
        $rows = $this->locations()->orderBy('id')->get([
            'id', 'region', 'zone', 'area_code', 'area', 'location', 'gazette_dates', 'source_updated_on',
        ]);

        return response()->json([
            'data' => $rows->map(static fn (object $row): array => [
                'id' => (int) $row->id,
                'region' => $row->region,
                'zone' => (int) $row->zone,
                'areaCode' => (int) $row->area_code,
                'area' => $row->area,
                'location' => $row->location,
                'gazetteDates' => json_decode($row->gazette_dates, true, flags: JSON_THROW_ON_ERROR),
            ]),
            'meta' => [
                'total' => $rows->count(),
                'sourceUpdatedOn' => $rows->max('source_updated_on'),
            ],
        ])->header('Cache-Control', 'no-store, private');
    }

    public function summary(): JsonResponse
    {
        $groups = $this->locations()
            ->select('region', 'zone', 'area_code', 'area')
            ->selectRaw('COUNT(*) AS total, MAX(source_updated_on) AS source_updated_on')
            ->groupBy('region', 'zone', 'area_code', 'area')
            ->orderBy('region')->orderBy('zone')->get();
        $areaKey = static fn (object $row): string => json_encode([$row->area_code, $row->area], JSON_THROW_ON_ERROR);

        return response()->json([
            'data' => [
                'total' => (int) $groups->sum('total'),
                'sourceUpdatedOn' => $groups->max('source_updated_on'),
                'regions' => $groups->groupBy('region')->map(static fn (Collection $rows, string $name): array => [
                    'name' => $name,
                    'total' => (int) $rows->sum('total'),
                    'areaCount' => $rows->unique($areaKey)->count(),
                ])->values(),
                'zones' => $groups->groupBy('zone')->map(static fn (Collection $rows, int $zone): array => [
                    'number' => $zone,
                    'total' => (int) $rows->sum('total'),
                ])->sortBy('number')->values(),
                'areaCount' => $groups->unique($areaKey)->count(),
            ],
        ])->header('Cache-Control', 'no-store, private');
    }

    private function locations(): Builder
    {
        return DB::connection(config('database.parking_connection'))->table('gazetted_parking_locations');
    }
}
