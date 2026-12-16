<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('smart_city_initiatives', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->unsignedSmallInteger('year');
            $table->string('code', 30);
            $table->string('name');
            $table->string('domain', 40);
            $table->string('status', 20);
            $table->string('agency', 120)->nullable();
            $table->json('indicator_codes');
            $table->string('source', 240)->nullable();
            $table->timestamps();
            $table->unique(['year', 'code']);
        });

        Schema::create('safe_city_crime_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->unsignedSmallInteger('year');
            $table->string('area', 40);
            $table->string('category', 40);
            $table->unsignedInteger('cases');
            $table->string('source', 240)->nullable();
            $table->timestamps();
            $table->unique(['year', 'area', 'category']);
        });

        Schema::create('low_carbon_city_measurements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->unsignedSmallInteger('year');
            $table->string('zone', 120);
            $table->string('zone_key', 180);
            $table->string('sector', 20);
            $table->string('method', 20);
            $table->decimal('activity_value', 16, 3)->nullable();
            $table->decimal('carbon_tonnes', 16, 3)->nullable();
            $table->string('source', 240)->nullable();
            $table->timestamps();
            $table->unique(['year', 'zone_key', 'sector'], 'low_carbon_year_zone_sector_unique');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('low_carbon_city_measurements');
        Schema::dropIfExists('safe_city_crime_records');
        Schema::dropIfExists('smart_city_initiatives');
    }
};
