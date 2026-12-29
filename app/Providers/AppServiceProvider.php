<?php

namespace App\Providers;

use App\Models\User;
use App\Services\RetryingDatabaseCacheStore;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Cache\Repository;
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->booting(function (): void {
            Cache::extend('retrying-database', function (Application $app, array $config): Repository {
                $connection = $app['db']->connection($config['connection'] ?? null);
                $store = new RetryingDatabaseCacheStore(
                    $connection,
                    $config['table'],
                    $config['prefix'] ?? $app['config']->get('cache.prefix'),
                    $config['lock_table'] ?? 'cache_locks',
                    $config['lock_lottery'] ?? [2, 100],
                    $config['lock_timeout'] ?? 86400,
                    $app['config']->get('cache.serializable_classes'),
                );
                $store->setLockConnection($app['db']->connection($config['lock_connection'] ?? $config['connection'] ?? null));

                return Cache::repository($store, $config);
            });
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::before(function (User $user, string $ability): ?bool {
            if ($user->role !== 'superadmin') {
                return null;
            }

            return $user->isDemoSuperadmin()
                && in_array($ability, [
                    'access-staff', 'view-eis', 'view-skb', 'write-finance', 'view-cctv', 'record-executive-indicators', 'record-disaster-complaints',
                ], true);
        });

        foreach (['staff-session-read' => 60, 'staff-login' => 5, 'staff-verify' => 5, 'staff-logout' => 20, 'eis-read' => 60, 'skb-read' => 20, 'finance-read' => 60, 'finance-write' => 20, 'dashboard-source-read' => 30, 'gis-layer-read' => 600, 'executive-indicators-read' => 60, 'executive-indicators-write' => 30, 'disaster-complaints-read' => 60, 'disaster-complaints-write' => 20] as $name => $attempts) {
            RateLimiter::for($name, fn (Request $request): Limit => Limit::perMinute($attempts)->by((string) ($request->user()?->getAuthIdentifier() ?? $request->ip())));
        }
        Gate::define('access-staff', fn (User $user): bool => in_array($user->role, ['management', 'enforcement', 'it'], true));
        Gate::define('record-executive-indicators', fn (User $user): bool => in_array($user->role, ['management', 'enforcement', 'it'], true));
        Gate::define('record-disaster-complaints', fn (User $user): bool => in_array($user->role, ['enforcement', 'it'], true));
        Gate::define('view-cctv', fn (User $user): bool => in_array($user->role, ['enforcement', 'it'], true));
        RateLimiter::for('eis-refresh', fn (Request $request): Limit => Limit::perMinute(2)->by((string) $request->user()->getAuthIdentifier()));
        Gate::define('view-eis', fn (User $user): bool => in_array($user->role, ['management', 'enforcement'], true));
        Gate::define('view-skb', fn (User $user): bool => in_array($user->role, ['management', 'it'], true)
            || ($user->role === 'enforcement' && $user->can_access_finance));
        Gate::define('write-finance', fn (User $user): bool => $user->role === 'management'
            || ($user->role === 'enforcement' && $user->can_access_finance));
    }
}
