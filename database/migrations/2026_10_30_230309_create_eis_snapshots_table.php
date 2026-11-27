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
        Schema::create('eis_snapshots', function (Blueprint $table) {
            $table->string('council_id', 4);
            $table->string('ref_source', 2);
            $table->unsignedSmallInteger('year');
            $table->longText('encrypted_payload');
            $table->timestamp('updated_at');
            $table->primary(['council_id', 'ref_source', 'year']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('eis_snapshots');
    }
};
