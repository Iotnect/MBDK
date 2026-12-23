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
        Schema::create('smart_city_initiative_catalog', function (Blueprint $table): void {
            $table->string('code', 30)->primary();
            $table->string('source_code', 30);
            $table->text('name');
            $table->string('domain', 40);
            $table->unsignedSmallInteger('source_row');
        });

        Schema::create('smart_city_indicator_catalog', function (Blueprint $table): void {
            $table->unsignedSmallInteger('code')->primary();
            $table->string('name');
            $table->text('description');
            $table->string('domain', 40)->nullable();
            $table->boolean('domain_confirmed')->default(false);
            $table->json('initiative_codes');
            $table->json('unresolved_codes');
            $table->json('links');
            $table->text('link_notes')->nullable();
            $table->text('source_links')->nullable();
            $table->unsignedSmallInteger('source_row');
            $table->timestamp('updated_at')->nullable();
        });

        $snapshot = File::json(database_path('seeders/smart-city-workbook.json'), flags: JSON_THROW_ON_ERROR);
        DB::transaction(function () use ($snapshot): void {
            foreach (array_chunk($snapshot['initiatives'], 80) as $batch) {
                DB::table('smart_city_initiative_catalog')->insert($batch);
            }
            $indicators = array_map(static function (array $row): array {
                foreach (['initiative_codes', 'unresolved_codes', 'links'] as $field) {
                    $row[$field] = json_encode($row[$field], JSON_THROW_ON_ERROR);
                }

                return $row;
            }, $snapshot['indicators']);
            foreach (array_chunk($indicators, 40) as $batch) {
                DB::table('smart_city_indicator_catalog')->insert($batch);
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('smart_city_indicator_catalog');
        Schema::dropIfExists('smart_city_initiative_catalog');
    }
};
