<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\EisClient;
use App\Services\EisSnapshot;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use Tests\TestCase;

class EisRefreshTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function signIn(string $role = 'management'): void
    {
        $user = User::factory()->create(['role' => $role]);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);
    }

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.eis.enabled' => true, 'services.eis.secret_key' => 'test-secret']);
        $this->travelTo(now()->setDate(2026, 1, 15));
    }

    public function test_refresh_pulls_and_persists_source_data_then_reuses_a_recent_snapshot(): void
    {
        $this->signIn();
        Http::preventStrayRequests();
        Http::fake([EisClient::ENDPOINT.'/*' => Http::response([])]);
        $this->postJson('/api/v1/eis/refresh', ['year' => 2026])->assertOk()
            ->assertJsonPath('meta.syncPerformed', true)->assertJsonPath('meta.syncFailed', false);
        $this->assertNotNull(app(EisSnapshot::class)->read(2026));
        $this->postJson('/api/v1/eis/refresh', ['year' => 2026])->assertOk()->assertJsonPath('meta.syncPerformed', false);
        Http::assertSentCount(2);
        $this->postJson('/api/v1/eis/refresh', ['year' => 2026])->assertTooManyRequests();
        Http::assertSentCount(2);
    }

    public function test_failed_refresh_retains_previous_data_and_reports_degraded_status(): void
    {
        Http::preventStrayRequests();
        Http::fakeSequence(EisClient::ENDPOINT.'/*')->push([])->push([])
            ->push('upstream-private-test-secret', 500)->push('upstream-private-test-secret', 500);
        $previous = app(EisSnapshot::class)->sync(2026);
        $this->travel(3)->hours();
        $this->signIn();
        Sleep::fake();
        $this->postJson('/api/v1/eis/refresh', ['year' => 2026])->assertOk()
            ->assertJsonPath('data.receivedAt', $previous['receivedAt'])
            ->assertJsonPath('meta.syncFailed', true)->assertJsonPath('meta.degraded', true)
            ->assertDontSee('upstream-private-test-secret');
        $this->assertSame($previous, app(EisSnapshot::class)->read(2026));
        Http::assertSentCount(4);
    }

    public function test_refresh_preserves_existing_detail_coverage(): void
    {
        Http::preventStrayRequests();
        Http::fake([EisClient::ENDPOINT.'/*' => Http::response([])]);
        app(EisSnapshot::class)->sync(2026, details: true);
        $this->travel(2)->minutes();
        $this->signIn();
        Http::fake([EisClient::ENDPOINT.'/*' => Http::response([])]);
        $this->postJson('/api/v1/eis/refresh', ['year' => 2026])->assertOk()->assertJsonPath('data.hasDetails', true);
        Http::assertSentCount(4);
    }

    public function test_failed_initial_refresh_returns_unavailable_without_inventing_a_snapshot(): void
    {
        $this->signIn();
        Http::preventStrayRequests();
        Http::fake([EisClient::ENDPOINT.'/*' => Http::response('invalid-json')]);
        $this->postJson('/api/v1/eis/refresh', ['year' => 2026])->assertStatus(503)->assertDontSee('invalid-json');
        $this->assertNull(app(EisSnapshot::class)->read(2026));
        Http::assertSentCount(1);
    }

    public function test_refresh_requires_staff_mfa_permission_valid_year_and_enabled_integration(): void
    {
        Http::fake();
        $this->postJson('/api/v1/eis/refresh', ['year' => 2026])->assertUnauthorized();
        $this->actingAs(User::factory()->create(['role' => 'management']));
        $this->postJson('/api/v1/eis/refresh', ['year' => 2026])->assertUnauthorized();
        $this->signIn('it');
        $this->postJson('/api/v1/eis/refresh', ['year' => 2026])->assertForbidden();
        $this->signIn();
        $this->postJson('/api/v1/eis/refresh', ['year' => 2999])->assertUnprocessable();
        config(['services.eis.enabled' => false]);
        $this->postJson('/api/v1/eis/refresh', ['year' => 2026])->assertStatus(503);
        Http::assertNothingSent();
    }
}
