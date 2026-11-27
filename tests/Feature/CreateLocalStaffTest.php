<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class CreateLocalStaffTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_local_command_creates_a_management_account_and_never_replaces_an_existing_account(): void
    {
        $this->app->instance('env', 'local');
        $this->artisan('staff:create-local', ['email' => 'management@mbdk.test'])->assertSuccessful();
        $user = User::where('email', 'management@mbdk.test')->firstOrFail();
        $this->assertSame('management', $user->role);
        $this->assertStringStartsWith('$2y$', $user->getRawOriginal('password'));
        $password = $user->getRawOriginal('password');
        $this->artisan('staff:create-local', ['email' => $user->email])->assertFailed();
        $this->assertSame($password, $user->fresh()->getRawOriginal('password'));
    }

    public function test_command_refuses_production_and_non_test_addresses(): void
    {
        $this->app->instance('env', 'production');
        $this->artisan('staff:create-local', ['email' => 'management@mbdk.test'])->assertFailed();
        $this->app->instance('env', 'local');
        $this->artisan('staff:create-local', ['email' => 'person@example.com'])->assertFailed();
        $this->assertDatabaseCount('users', 0);
    }
}
