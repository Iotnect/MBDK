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
        Schema::table('population_profiles', function (Blueprint $table) {
            $table->string('settlements', 500)->nullable();
        });
        DB::table('population_profiles')->where('year', 2020)->update([
            'settlements' => 'Bandar Klang | Pelabuhan Klang | Pulau Indah | Kapar | Meru | Rantau Panjang | Bandar Botanik | Bukit Tinggi | Johan Setia',
        ]);

        Schema::create('district_population_years', function (Blueprint $table) {
            $table->unsignedSmallInteger('year')->primary();
            $table->unsignedInteger('residents');
            $table->unsignedInteger('density');
            $table->decimal('median_household_income', 10, 2);
            $table->decimal('mean_household_income', 10, 2);
            $table->unsignedInteger('age_0_14')->nullable();
            $table->unsignedInteger('age_15_64')->nullable();
            $table->unsignedInteger('age_65_plus')->nullable();
            $table->string('source_url', 500);
            $table->timestamps();
        });

        $source = 'https://dashboard.mbdk.gov.my/penduduk';
        DB::table('district_population_years')->insert([
            ['year' => 2024, 'residents' => 1174900, 'density' => 1852, 'median_household_income' => 8837, 'mean_household_income' => 10912, 'age_0_14' => 240900, 'age_15_64' => 838900, 'age_65_plus' => 95200, 'source_url' => $source, 'created_at' => now(), 'updated_at' => now()],
        ]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('district_population_years');
        Schema::table('population_profiles', function (Blueprint $table) {
            $table->dropColumn('settlements');
        });
    }
};
