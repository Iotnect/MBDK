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
        Schema::create('population_profiles', function (Blueprint $table) {
            $table->unsignedSmallInteger('year')->primary();
            $table->unsignedInteger('residents');
            $table->unsignedInteger('women');
            $table->unsignedInteger('men');
            $table->decimal('labour_participation', 5, 2);
            $table->unsignedInteger('employed');
            $table->unsignedInteger('unemployed');
            $table->decimal('area_km2', 8, 2);
            $table->unsignedInteger('density');
            $table->string('mukim_one', 80);
            $table->string('mukim_two', 80);
            $table->string('source', 240);
            $table->string('source_url', 500);
            $table->timestamps();
        });

        DB::table('population_profiles')->insert([
            'year' => 2020,
            'residents' => 1021300,
            'women' => 477969,
            'men' => 543331,
            'labour_participation' => 76.4,
            'employed' => 549700,
            'unemployed' => 20900,
            'area_km2' => 574,
            'density' => 1617,
            'mukim_one' => 'Kapar',
            'mukim_two' => 'Klang',
            'source' => 'Pelan Tindakan Bandar Pintar Klang 2030, Profil Daerah Klang (data My Local Stats Klang 2020)',
            'source_url' => 'https://www.muo.gov.my/data/dokumen/permohonan/pelan_tindakan_dokumen/29/V4___27_Mei_2023_PTBP_MP_Klang.pdf',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('population_profiles');
    }
};
