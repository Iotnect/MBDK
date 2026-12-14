<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class GazettedParkingController extends Controller
{
    public function index(): JsonResponse
    {
        $rows = DB::table('gazetted_parking_locations')->orderBy('id')->get([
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
        $summary = DB::table('gazetted_parking_locations')
            ->selectRaw('COUNT(*) AS total, MAX(source_updated_on) AS source_updated_on')
            ->first();

        return response()->json([
            'data' => [
                'total' => (int) $summary->total,
                'sourceUpdatedOn' => $summary->source_updated_on,
            ],
        ])->header('Cache-Control', 'no-store, private');
    }
}
