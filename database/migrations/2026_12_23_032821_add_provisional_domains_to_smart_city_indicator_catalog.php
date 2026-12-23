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
            $table->text('domain_mapping_note')->nullable();
        });

        $snapshot = File::json(database_path('seeders/smart-city-provisional-domains.json'), flags: JSON_THROW_ON_ERROR);
        DB::transaction(function () use ($snapshot): void {
            foreach ($snapshot['mappings'] as $mapping) {
                DB::table('smart_city_indicator_catalog')->where('code', $mapping['code'])
                    ->whereNull('domain')->whereNull('updated_at')->where('domain_confirmed', false)
                    ->update([
                        'domain' => $mapping['domain'], 'domain_confirmed' => false,
                        'domain_mapping_note' => $mapping['domain_mapping_note'],
                    ]);
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        $snapshot = File::json(database_path('seeders/smart-city-provisional-domains.json'), flags: JSON_THROW_ON_ERROR);
        foreach ($snapshot['mappings'] as $mapping) {
            DB::table('smart_city_indicator_catalog')->where('code', $mapping['code'])
                ->where('domain', $mapping['domain'])->where('domain_mapping_note', $mapping['domain_mapping_note'])
                ->whereNull('updated_at')->where('domain_confirmed', false)
                ->update(['domain' => null]);
        }
        Schema::table('smart_city_indicator_catalog', function (Blueprint $table): void {
            $table->dropColumn('domain_mapping_note');
        });
    }
};
