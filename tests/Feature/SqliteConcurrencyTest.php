<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class SqliteConcurrencyTest extends TestCase
{
    public function test_sqlite_readers_do_not_block_a_concurrent_cache_write(): void
    {
        $databasePath = tempnam(sys_get_temp_dir(), 'mbdk-sqlite-');
        $connection = [...config('database.connections.sqlite'), 'database' => $databasePath];
        config(['database.connections.snapshot_reader' => $connection, 'database.connections.cache_writer' => $connection]);
        $reader = DB::connection('snapshot_reader');
        $writer = DB::connection('cache_writer');

        try {
            $writer->statement('CREATE TABLE cache (key TEXT PRIMARY KEY, value INTEGER)');
            $writer->table('cache')->insert(['key' => 'attempts', 'value' => 1]);
            $reader->beginTransaction();
            $this->assertSame(1, $reader->table('cache')->where('key', 'attempts')->value('value'));

            $writer->table('cache')->where('key', 'attempts')->update(['value' => 2]);

            $this->assertSame(1, $reader->table('cache')->where('key', 'attempts')->value('value'));
            $reader->commit();
            $this->assertSame(2, $reader->table('cache')->where('key', 'attempts')->value('value'));
        } finally {
            if ($reader->transactionLevel() > 0) {
                $reader->rollBack();
            }
            DB::purge('snapshot_reader');
            DB::purge('cache_writer');
            foreach ([$databasePath, $databasePath.'-wal', $databasePath.'-shm'] as $path) {
                if (is_file($path)) {
                    unlink($path);
                }
            }
        }
    }
}
