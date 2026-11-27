<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Route;
use RuntimeException;
use Tests\TestCase;

class ApiSecurityTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function staff(): void
    {
        $user = User::factory()->create(['role' => 'management']);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);
    }

    public function test_passive_polling_cannot_keep_an_idle_staff_session_alive(): void
    {
        $this->freezeTime();
        $this->staff();
        config(['skb.enabled' => false]);
        $this->travel(14)->minutes();
        $this->getJson('/api/v1/skb/summary')->assertStatus(503);
        $this->travel(2)->minutes();
        $this->getJson('/api/v1/skb/summary')->assertUnauthorized();
        $this->assertGuest();
    }

    public function test_explicit_user_activity_renews_the_staff_idle_window(): void
    {
        $this->freezeTime();
        $this->staff();
        $this->travel(14)->minutes();
        $this->getJson('/api/v1/auth/session')->assertOk()->assertJsonPath('data.authorized', true);
        $this->travel(2)->minutes();
        $this->getJson('/api/v1/finance/entries?dateto=2025-12-29')->assertOk();
    }

    public function test_json_api_success_and_errors_have_no_store_and_browser_security_headers(): void
    {
        foreach (['/api/v1/auth/session', '/api/v1/eis/dashboard'] as $path) {
            $response = $this->getJson($path);
            $response->assertHeader('X-Content-Type-Options', 'nosniff')
                ->assertHeader('X-Frame-Options', 'DENY')->assertHeader('Referrer-Policy', 'no-referrer')
                ->assertHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
                ->assertHeader('Cache-Control', 'no-store, private');
        }
    }

    public function test_debug_exceptions_never_expose_stack_trace_or_private_messages_in_api_responses(): void
    {
        config(['app.debug' => true]);
        Route::get('/api/v1/security-test-error', function (): never {
            throw new RuntimeException('private-test-marker');
        });
        $this->getJson('/api/v1/security-test-error')->assertStatus(500)
            ->assertExactJson(['message' => 'Ralat dalaman. Hubungi pentadbir.'])
            ->assertDontSee('private-test-marker')->assertJsonMissingPath('trace')->assertJsonMissingPath('file');
        $this->getJson('/api/v1/not-a-route')->assertNotFound()->assertJsonMissingPath('trace');
    }

    public function test_real_csrf_validation_rejects_missing_or_wrong_tokens_before_any_login_attempt(): void
    {
        $this->app->instance('env', 'local');
        Mail::fake();
        $this->withSession(['_token' => 'known-csrf-token']);
        $this->postJson('/api/v1/auth/session', ['email' => 'test@example.test', 'password' => 'anything'])->assertStatus(419);
        $this->withHeader('X-CSRF-TOKEN', 'wrong-token')->postJson('/api/v1/auth/session', [])->assertStatus(419);
        $this->withHeader('X-CSRF-TOKEN', 'known-csrf-token')->postJson('/api/v1/auth/session', [])->assertUnprocessable();
        Mail::assertNothingSent();
    }

    public function test_arbitrary_dataset_and_url_parameters_cannot_redirect_skb_requests(): void
    {
        $this->staff();
        Http::preventStrayRequests();
        Http::fake(['skb.mpklang.gov.my/*' => Http::response([])]);
        $this->getJson('/api/v1/skb/unknown?url=http://127.0.0.1:8025')->assertNotFound();
        Http::assertNothingSent();
        $this->getJson('/api/v1/skb/summary?datefiscal=2025-12-31&dateto=2025-12-29&url=http://127.0.0.1:8025')->assertOk();
        Http::assertSent(fn ($request): bool => str_starts_with($request->url(), 'https://skb.mpklang.gov.my/') && ! isset($request['url']));
    }

    public function test_sql_payload_in_date_is_rejected_and_financial_tables_remain_intact(): void
    {
        $this->staff();
        $this->getJson('/api/v1/finance/entries?dateto='.urlencode("2025-12-29'; DROP TABLE users; --"))->assertUnprocessable();
        $this->assertDatabaseCount('users', 1);
        $this->assertDatabaseCount('financial_entries', 0);
    }
}
