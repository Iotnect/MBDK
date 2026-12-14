<?php

namespace App\Services;

use Closure;
use Illuminate\Cache\DatabaseStore;
use Illuminate\Database\QueryException;
use Throwable;

class RetryingDatabaseCacheStore extends DatabaseStore
{
    protected function incrementOrDecrement($key, $value, Closure $callback): int|false
    {
        if ($this->connection->getDriverName() !== 'sqlite' || $this->connection->transactionLevel() > 0) {
            return parent::incrementOrDecrement($key, $value, $callback);
        }

        return retry(
            [25, 75, 200],
            fn (): int|false => parent::incrementOrDecrement($key, $value, $callback),
            // Retry SQLITE_BUSY, including extended codes, after Laravel rolls back the counter update.
            fn (Throwable $exception): bool => $exception instanceof QueryException
                && ((int) ($exception->errorInfo[1] ?? 0) & 0xFF) === 5,
        );
    }
}
