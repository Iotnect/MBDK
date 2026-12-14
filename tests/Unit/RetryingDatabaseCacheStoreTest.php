<?php

namespace Tests\Unit;

use App\Services\RetryingDatabaseCacheStore;
use Illuminate\Database\QueryException;
use Illuminate\Database\SQLiteConnection;
use PDO;
use PDOException;
use PHPUnit\Framework\TestCase;

class RetryingDatabaseCacheStoreTest extends TestCase
{
    public function test_a_locked_sqlite_counter_is_retried_without_counting_twice(): void
    {
        $connection = new SQLiteConnection(new PDO('sqlite::memory:'), config: ['driver' => 'sqlite']);
        $connection->statement('create table cache (key varchar primary key, value text, expiration integer)');
        $store = new RetryingDatabaseCacheStore($connection, 'cache');
        $store->put('attempts', 1, 60);

        $updates = 0;
        $connection->beforeExecuting(function (string $query, array $bindings) use (&$updates): void {
            if (str_starts_with($query, 'update "cache"') && ++$updates === 1) {
                $locked = new PDOException('database is locked');
                $locked->errorInfo = ['HY000', 5, 'database is locked'];

                throw new QueryException('sqlite', $query, $bindings, $locked);
            }
        });

        $this->assertSame(2, $store->increment('attempts'));
        $this->assertSame(2, $store->get('attempts'));
        $this->assertSame(2, $updates);
    }
}
