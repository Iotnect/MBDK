<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('district_population_years', function (Blueprint $table) {
            $table->unsignedInteger('ethnic_malay')->nullable();
            $table->unsignedInteger('ethnic_other_bumiputera')->nullable();
            $table->unsignedInteger('ethnic_chinese')->nullable();
            $table->unsignedInteger('ethnic_indian')->nullable();
            $table->unsignedInteger('ethnic_other_citizen')->nullable();
            $table->unsignedInteger('non_citizen')->nullable();
            $table->string('ethnicity_source_url', 500)->nullable();
            $table->decimal('poverty_rate', 5, 2)->nullable();
            $table->string('poverty_source_url', 500)->nullable();
        });

        DB::table('district_population_years')->where('year', 2024)->update([
            'ethnic_malay' => 554600,
            'ethnic_other_bumiputera' => 16000,
            'ethnic_chinese' => 251200,
            'ethnic_indian' => 190700,
            'ethnic_other_citizen' => 8000,
            'non_citizen' => 154100,
            'ethnicity_source_url' => 'https://open.dosm.gov.my/data-catalogue/population_district',
            'poverty_rate' => 1.0,
            'poverty_source_url' => 'https://open.dosm.gov.my/data-catalogue/hies_district',
        ]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('district_population_years', function (Blueprint $table) {
            $table->dropColumn([
                'ethnic_malay', 'ethnic_other_bumiputera', 'ethnic_chinese', 'ethnic_indian',
                'ethnic_other_citizen', 'non_citizen', 'ethnicity_source_url',
                'poverty_rate', 'poverty_source_url',
            ]);
        });
    }
};
