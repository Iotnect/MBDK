<?php

namespace Tests\Feature;

use App\Mail\EisLoginCode;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class DemoSuperadminTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_demo_superadmin_receives_otp_and_can_read_and_write_finance(): void
    {
        $this->app->instance('env', 'demo');
        config(['demo.superadmin_email' => 'superadmin@example.test', 'mail.default' => 'smtp']);
        Mail::fake();

        $user = User::factory()->create(['email' => 'superadmin@example.test', 'role' => 'superadmin']);
        $this->postWithCsrf('/api/v1/auth/session', ['email' => $user->email, 'password' => 'password'])
            ->assertOk()->assertJsonPath('data.mfaRequired', true);
        $this->assertGuest();

        Mail::assertSent(EisLoginCode::class, fn (EisLoginCode $mail): bool => $mail->hasTo($user->email));
        $code = Mail::sent(EisLoginCode::class)->sole()->code;
        $this->postWithCsrf('/api/v1/auth/verify', ['code' => $code])->assertOk()
            ->assertJsonPath('data.user.role', 'superadmin')
            ->assertJsonPath('data.permissions', ['view-eis', 'view-skb', 'write-finance']);

        $this->postWithCsrf('/api/v1/finance/entries', [
            'report_date' => '2024-10-31',
            'category' => 'tax',
            'estimate' => '100.00',
            'actual' => '80.25',
            'source' => 'Ujian demo',
        ])->assertCreated();
        $this->getJson('/api/v1/finance/entries?dateto=2024-10-31')->assertOk()
            ->assertJsonPath('data.0.actual', '80.25');
    }

    public function test_superadmin_login_requires_the_demo_environment_and_configured_email(): void
    {
        Mail::fake();
        config(['demo.superadmin_email' => 'superadmin@example.test', 'mail.default' => 'smtp']);
        $user = User::factory()->create(['email' => 'superadmin@example.test', 'role' => 'superadmin']);
        $credentials = ['email' => $user->email, 'password' => 'password'];

        $this->postWithCsrf('/api/v1/auth/session', $credentials)->assertForbidden();

        $this->app->instance('env', 'demo');
        config(['demo.superadmin_email' => 'different@example.test']);
        $this->postWithCsrf('/api/v1/auth/session', $credentials)->assertForbidden();
        Mail::assertNothingSent();
    }

    public function test_provisioning_creates_only_the_configured_demo_account_and_preserves_its_password(): void
    {
        config(['demo.superadmin_email' => 'Superadmin@Example.Test']);
        $this->artisan('staff:create-demo-superadmin')->assertFailed();
        $this->assertDatabaseCount('users', 0);

        $this->app->instance('env', 'demo');
        $this->artisan('staff:create-demo-superadmin')->assertSuccessful();
        $user = User::where('email', 'superadmin@example.test')->sole();
        $this->assertSame('superadmin', $user->role);
        $passwordHash = $user->getRawOriginal('password');

        $this->artisan('staff:create-demo-superadmin')->assertFailed();
        $this->assertSame($passwordHash, $user->fresh()->getRawOriginal('password'));
    }

    /** @param array<string, string> $data */
    private function postWithCsrf(string $path, array $data): TestResponse
    {
        $token = $this->getJson('/api/v1/auth/session')->assertOk()->json('data.csrfToken');

        return $this->postJson($path, $data, ['X-CSRF-TOKEN' => $token]);
    }
}
