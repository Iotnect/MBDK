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
        Schema::create('gazetted_parking_locations', function (Blueprint $table) {
            $table->id();
            $table->string('region', 40);
            $table->unsignedSmallInteger('zone');
            $table->unsignedSmallInteger('area_code');
            $table->string('area');
            $table->string('location');
            $table->json('gazette_dates');
            $table->date('source_updated_on');
            $table->unsignedSmallInteger('source_row');
            $table->unique(['source_updated_on', 'region', 'source_row'], 'gazetted_parking_source_row_unique');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('gazetted_parking_locations');
    }
};
