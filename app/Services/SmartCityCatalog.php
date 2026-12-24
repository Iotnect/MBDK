<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class SmartCityCatalog
{
    /** @return array{data: array<string, mixed>, meta: array<string, mixed>} */
    public function report(int $year): array
    {
        $indicators = DB::table('smart_city_indicator_catalog')->orderBy('code')->get()
            ->map(fn (object $row): array => $this->indicator($row))->all();
        $annual = DB::table('smart_city_initiatives')->where('year', $year)
            ->get(['code', 'status', 'agency'])->keyBy('code');
        $initiatives = DB::table('smart_city_initiative_catalog')->orderBy('source_row')->get()
            ->map(static fn (object $row): array => [
                'code' => $row->code,
                'source_code' => $row->source_code,
                'name' => $row->name,
                'domain' => $row->domain,
                'review_note' => $row->review_note,
                'status' => $annual->get($row->code)?->status,
                'agency' => $annual->get($row->code)?->agency,
                'indicator_codes' => array_values(array_column(array_filter($indicators,
                    static fn (array $indicator): bool => in_array($row->code, $indicator['initiative_codes'], true)), 'code')),
            ])->all();

        return [
            'data' => [
                'domains' => config('executive_indicators.smart-city.domains'),
                'statuses' => config('executive_indicators.smart-city.statuses'),
                'indicators' => $indicators,
                'initiatives' => $initiatives,
            ],
            'meta' => [
                'year' => $year,
                'source' => 'BANDAR PINTAR.xlsx',
                'live' => true,
                'status_years' => DB::table('smart_city_initiatives')->distinct()->orderByDesc('year')->pluck('year')
                    ->map(static fn (mixed $value): int => (int) $value)->all(),
            ],
        ];
    }

    /**
     * The catalog without annual records, for the portal to show when the API is unavailable.
     *
     * @return array{data: array<string, mixed>, meta: array<string, mixed>}
     */
    public function snapshot(): array
    {
        $report = $this->report(now('Asia/Kuala_Lumpur')->year);
        foreach ($report['data']['initiatives'] as &$initiative) {
            $initiative['status'] = null;
            $initiative['agency'] = null;
        }
        $report['meta'] = ['year' => null, 'source' => $report['meta']['source'], 'live' => false, 'status_years' => []];

        return $report;
    }

    /**
     * @param  list<int>  $codes
     * @return list<array<string, mixed>>
     */
    public function confirmIndicators(array $codes, bool $confirmed): array
    {
        return DB::transaction(function () use ($codes, $confirmed): array {
            $rows = DB::table('smart_city_indicator_catalog')->whereIn('code', $codes)->orderBy('code');
            (clone $rows)->whereNotNull('domain')->where('domain_confirmed', ! $confirmed)
                ->update(['domain_confirmed' => $confirmed, 'updated_at' => now()]);

            return $rows->get()->map(fn (object $row): array => $this->indicator($row))->all();
        });
    }

    /** @return array<string, mixed> */
    public function indicator(object $row): array
    {
        $indicator = (array) $row;
        foreach (['initiative_codes', 'unresolved_codes', 'links'] as $field) {
            $indicator[$field] = json_decode($indicator[$field], true, 32, JSON_THROW_ON_ERROR);
        }
        $indicator['code'] = (int) $indicator['code'];
        $indicator['domain_confirmed'] = (bool) $indicator['domain_confirmed'];
        unset($indicator['source_links'], $indicator['source_row']);

        return $indicator;
    }

    /**
     * @param  array<string, mixed>  $values
     * @return array<string, mixed>
     */
    public function saveIndicator(int $code, array $values): array
    {
        return DB::transaction(function () use ($code, $values): array {
            $current = $this->indicator(DB::table('smart_city_indicator_catalog')->where('code', $code)->lockForUpdate()->first());
            $mappingChanged = $values['domain'] !== $current['domain'] || $values['initiative_codes'] !== $current['initiative_codes'];
            if ($mappingChanged && (! array_key_exists('domain_mapping_note', $values) || $values['domain_mapping_note'] === $current['domain_mapping_note'])) {
                $values['domain_mapping_note'] = null;
            }
            $values['domain_confirmed'] = filled($values['domain']) && $values['domain_confirmed'];
            foreach (['initiative_codes', 'unresolved_codes', 'links'] as $field) {
                $values[$field] = json_encode($values[$field], JSON_THROW_ON_ERROR);
            }
            $values['updated_at'] = now();
            DB::table('smart_city_indicator_catalog')->where('code', $code)->update($values);

            $selected = json_decode($values['initiative_codes'], true, 32, JSON_THROW_ON_ERROR);
            $knownCodes = DB::table('smart_city_initiative_catalog')->pluck('code')->all();
            foreach (DB::table('smart_city_initiatives')->whereIn('code', $knownCodes)->lockForUpdate()->get() as $row) {
                $codes = json_decode($row->indicator_codes, true, 4, JSON_THROW_ON_ERROR);
                $updated = array_values(array_filter($codes, static fn (int $value): bool => $value !== $code));
                if (in_array($row->code, $selected, true)) {
                    $updated[] = $code;
                }
                sort($updated);
                sort($codes);
                if ($updated !== $codes) {
                    DB::table('smart_city_initiatives')->where('id', $row->id)->update([
                        'indicator_codes' => json_encode($updated, JSON_THROW_ON_ERROR), 'updated_at' => now(),
                    ]);
                }
            }

            return $this->indicator(DB::table('smart_city_indicator_catalog')->where('code', $code)->first());
        });
    }

    /** @param array<string, mixed> $record */
    public function syncInitiative(array $record): void
    {
        $initiative = DB::table('smart_city_initiative_catalog')->where('code', $record['code'])->first();
        if ($initiative === null) {
            return;
        }
        $domainChanged = $initiative->domain !== $record['domain'];
        DB::table('smart_city_initiative_catalog')->where('code', $record['code'])
            ->update(['name' => $record['name'], 'domain' => $record['domain']]);
        DB::table('smart_city_initiatives')->where('code', $record['code'])->update([
            'name' => $record['name'], 'domain' => $record['domain'],
            'indicator_codes' => json_encode(array_map('intval', $record['indicator_codes']), JSON_THROW_ON_ERROR),
        ]);

        foreach (DB::table('smart_city_indicator_catalog')->lockForUpdate()->get() as $row) {
            $indicator = $this->indicator($row);
            $selected = in_array((int) $row->code, $record['indicator_codes'], true);
            $existing = in_array($record['code'], $indicator['initiative_codes'], true);
            if ($selected === $existing) {
                if ($domainChanged && $existing) {
                    DB::table('smart_city_indicator_catalog')->where('code', $row->code)
                        ->update(['domain_mapping_note' => null, 'domain_confirmed' => false, 'updated_at' => now()]);
                }

                continue;
            }
            $codes = array_values(array_filter($indicator['initiative_codes'], static fn (string $code): bool => $code !== $record['code']));
            if ($selected) {
                $codes[] = $record['code'];
            }
            $links = array_map(static function (array $link) use ($selected, $record): array {
                if (! $selected && $link['initiative_code'] === $record['code']) {
                    $link['initiative_code'] = null;
                }

                return $link;
            }, $indicator['links']);
            DB::table('smart_city_indicator_catalog')->where('code', $row->code)->update([
                'initiative_codes' => json_encode($codes, JSON_THROW_ON_ERROR),
                'domain_mapping_note' => null,
                'domain_confirmed' => false,
                'links' => json_encode($links, JSON_THROW_ON_ERROR), 'updated_at' => now(),
            ]);
        }
    }
}
