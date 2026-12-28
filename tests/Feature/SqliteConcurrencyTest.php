<?php

namespace Tests\Feature;

use Illuminate\Database\QueryException;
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
            // A plain read transaction; the ones Laravel starts take the write lock.
            $reader->getPdo()->exec('BEGIN');
            $this->assertSame(1, $reader->table('cache')->where('key', 'attempts')->value('value'));

            $writer->table('cache')->where('key', 'attempts')->update(['value' => 2]);

            $this->assertSame(1, $reader->table('cache')->where('key', 'attempts')->value('value'));
            $reader->getPdo()->exec('COMMIT');
            $this->assertSame(2, $reader->table('cache')->where('key', 'attempts')->value('value'));
        } finally {
            DB::purge('snapshot_reader');
            DB::purge('cache_writer');
            foreach ([$databasePath, $databasePath.'-wal', $databasePath.'-shm'] as $path) {
                if (is_file($path)) {
                    unlink($path);
                }
            }
        }
    }

    public function test_a_transaction_that_reads_first_can_still_write_while_another_request_writes(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'mbdk-sqlite-');
        $connection = ['url' => null, 'database' => $path] + config('database.connections.sqlite');
        config([
            'database.connections.first' => $connection,
            'database.connections.second' => ['busy_timeout' => 0] + $connection,
        ]);

        try {
            DB::connection('first')->statement('create table counters (hits integer)');
            DB::connection('first')->table('counters')->insert(['hits' => 1]);

            DB::connection('first')->transaction(function (): void {
                $hits = DB::connection('first')->table('counters')->value('hits');
                try {
                    DB::connection('second')->table('counters')->update(['hits' => 10]);
                    $this->fail('The second request must wait for the first one.');
                } catch (QueryException $exception) {
                    $this->assertStringContainsString('database is locked', $exception->getMessage());
                }
                DB::connection('first')->table('counters')->update(['hits' => $hits + 1]);
            });

            $this->assertSame(2, DB::connection('second')->table('counters')->value('hits'));
        } finally {
            DB::purge('first');
            DB::purge('second');
            foreach (['', '-wal', '-shm'] as $suffix) {
                if (is_file($path.$suffix)) {
                    unlink($path.$suffix);
                }
            }
        }
    }
}
