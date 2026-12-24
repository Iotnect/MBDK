<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('smart_city_indicator_catalog', function (Blueprint $table): void {
            $table->text('summary')->nullable();
            $table->text('review_note')->nullable();
        });
        Schema::table('smart_city_initiative_catalog', function (Blueprint $table): void {
            $table->text('review_note')->nullable();
        });

        [$workbook, $details] = $this->snapshots();
        DB::transaction(function () use ($workbook, $details): void {
            foreach ($workbook['indicators'] as $indicator) {
                $code = $indicator['code'];
                $row = DB::table('smart_city_indicator_catalog')->where('code', $code);
                (clone $row)->update([
                    'summary' => $details['indicator_summaries'][$code],
                    'review_note' => $details['indicator_review_notes'][$code] ?? null,
                ]);
                (clone $row)->where('name', $indicator['name'])
                    ->update(['name' => $details['indicator_names'][$code] ?? $indicator['name']]);
                if (isset($details['indicator_links'][$code])) {
                    (clone $row)->whereNull('updated_at')
                        ->update(['links' => json_encode($details['indicator_links'][$code], JSON_THROW_ON_ERROR)]);
                }
            }
            foreach ($workbook['initiatives'] as $initiative) {
                $code = $initiative['code'];
                $row = DB::table('smart_city_initiative_catalog')->where('code', $code);
                (clone $row)->update(['review_note' => $details['initiative_review_notes'][$code] ?? null]);
                (clone $row)->where('name', $initiative['name'])
                    ->update(['name' => $details['initiative_names'][$code] ?? $initiative['name']]);
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        [$workbook, $details] = $this->snapshots();
        DB::transaction(function () use ($workbook, $details): void {
            foreach ($workbook['indicators'] as $indicator) {
                $row = DB::table('smart_city_indicator_catalog')->where('code', $indicator['code']);
                (clone $row)->where('name', $details['indicator_names'][$indicator['code']] ?? $indicator['name'])
                    ->update(['name' => $indicator['name']]);
                (clone $row)->whereNull('updated_at')
                    ->update(['links' => json_encode($indicator['links'], JSON_THROW_ON_ERROR)]);
            }
            foreach ($details['initiative_names'] as $code => $name) {
                DB::table('smart_city_initiative_catalog')->where('code', (string) $code)->where('name', $name)
                    ->update(['name' => array_column($workbook['initiatives'], 'name', 'code')[$code]]);
            }
        });

        Schema::table('smart_city_initiative_catalog', function (Blueprint $table): void {
            $table->dropColumn('review_note');
        });
        Schema::table('smart_city_indicator_catalog', function (Blueprint $table): void {
            $table->dropColumn(['summary', 'review_note']);
        });
    }

    /** @return array{array<string, mixed>, array<string, mixed>} */
    private function snapshots(): array
    {
        return [
            File::json(database_path('seeders/smart-city-workbook.json'), flags: JSON_THROW_ON_ERROR),
            File::json(database_path('seeders/smart-city-enrichment.json'), flags: JSON_THROW_ON_ERROR),
        ];
    }
};
