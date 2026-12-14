<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $snapshot = File::json(database_path('seeders/gazetted-parking-2025-12-31.json'), flags: JSON_THROW_ON_ERROR);
        $rows = array_map(static fn (array $row): array => [
            ...$row,
            'gazette_dates' => json_encode($row['gazette_dates'], JSON_THROW_ON_ERROR),
        ], $snapshot);

        DB::transaction(function () use ($rows): void {
            foreach (array_chunk($rows, 100) as $batch) {
                DB::table('gazetted_parking_locations')->upsert(
                    $batch,
                    ['source_updated_on', 'region', 'source_row'],
                    ['zone', 'area_code', 'area', 'location', 'gazette_dates'],
                );
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::table('gazetted_parking_locations')->where('source_updated_on', '2025-12-31')->delete();
    }
};
