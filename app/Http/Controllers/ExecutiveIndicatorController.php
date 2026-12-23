<?php

namespace App\Http\Controllers;

use App\Http\Requests\SaveExecutiveIndicatorRequest;
use App\Services\SmartCityCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ExecutiveIndicatorController extends Controller
{
    private const array TABLES = [
        'smart-city' => 'smart_city_initiatives',
        'safe-city' => 'safe_city_crime_records',
        'low-carbon-city' => 'low_carbon_city_measurements',
    ];

    public function index(Request $request, string $program): JsonResponse
    {
        $validated = $request->validate([
            'year' => ['required', 'integer', 'min:2000', 'max:'.now('Asia/Kuala_Lumpur')->year],
        ]);

        $records = DB::table(self::TABLES[$program])->where('year', $validated['year'])
            ->orderByDesc('updated_at')->orderByDesc('id')->get()
            ->map(fn (object $record): array => $this->serializeRecord($record));

        return response()->json([
            'data' => $records,
            'meta' => [
                'catalog' => config("executive_indicators.{$program}"),
                'canWrite' => $request->user()->can('record-executive-indicators'),
                'history' => $this->history($program, (int) $validated['year']),
            ],
        ])->header('Cache-Control', 'private, no-store');
    }

    /** @return list<array{year: int, value: int|float, zone_key?: string, zone?: string}> */
    private function history(string $program, int $year): array
    {
        if ($program === 'smart-city' || $year === 2000) {
            return [];
        }

        $query = DB::table(self::TABLES[$program])->whereBetween('year', [max(2000, $year - 4), $year - 1]);

        if ($program === 'safe-city') {
            return $query->select('year')->selectRaw('SUM(cases) as total')
                ->groupBy('year')->orderBy('year')->get()
                ->map(fn (object $row): array => ['year' => (int) $row->year, 'value' => (int) $row->total])
                ->all();
        }

        return $query->select('year', 'zone_key')
            ->selectRaw('MAX(zone) as zone, SUM(CASE WHEN sector != ? THEN carbon_tonnes END) as total', ['greenery'])
            ->groupBy('year', 'zone_key')->orderBy('year')->orderBy('zone_key')->get()
            ->map(fn (object $row): array => [
                'year' => (int) $row->year,
                'value' => round((float) $row->total, 3),
                'zone_key' => $row->zone_key,
                'zone' => $row->zone,
            ])->all();
    }

    public function update(SaveExecutiveIndicatorRequest $request, string $program, SmartCityCatalog $catalog): JsonResponse
    {
        $record = $request->validated();
        $record['source'] ??= null;

        if ($program === 'smart-city') {
            $record['agency'] ??= null;
            $record['indicator_codes'] = json_encode(array_map('intval', $record['indicator_codes']), JSON_THROW_ON_ERROR);
        }

        if ($program === 'low-carbon-city') {
            $record['zone_key'] = Str::lower($record['zone']);
            $record['activity_value'] ??= null;
            $record['carbon_tonnes'] ??= null;
        }

        $identity = match ($program) {
            'smart-city' => ['year', 'code'],
            'safe-city' => ['year', 'area', 'category'],
            'low-carbon-city' => ['year', 'zone_key', 'sector'],
        };
        $record['user_id'] = $request->user()->getKey();
        $record['updated_at'] = now();
        $values = array_diff(array_keys($record), $identity);
        $table = DB::table(self::TABLES[$program]);
        DB::transaction(function () use ($table, $record, $identity, $values, $program, $request, $catalog): void {
            $table->upsert([...$record, 'created_at' => $record['updated_at']], $identity, $values);
            if ($program === 'smart-city') {
                $catalog->syncInitiative($request->validated());
            }
        });

        $saved = $table->useWritePdo()->where(array_intersect_key($record, array_flip($identity)))->first();

        return response()->json(['data' => $this->serializeRecord($saved)])->header('Cache-Control', 'private, no-store');
    }

    /** @return array<string, mixed> */
    private function serializeRecord(object $row): array
    {
        $record = (array) $row;
        unset($record['user_id'], $record['created_at']);

        if (isset($record['indicator_codes'])) {
            $record['indicator_codes'] = json_decode($record['indicator_codes'], true, 4, JSON_THROW_ON_ERROR);
        }

        foreach (['activity_value', 'carbon_tonnes'] as $column) {
            if (isset($record[$column])) {
                $record[$column] = (float) $record[$column];
            }
        }

        return $record;
    }
}
