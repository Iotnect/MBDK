<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SkbIntegrationTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function signIn(string $role = 'management'): void
    {
        $user = User::factory()->create(['role' => $role]);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);
    }

    public function test_management_can_retrieve_a_dataset_with_the_selected_period(): void
    {
        $this->signIn();
        Http::preventStrayRequests();
        Http::fake(['skb.mpklang.gov.my/data-api/api/dataset/*' => Http::response([['anggaranJumlahHasil' => [['json' => [['total' => 123.45]]]]]])]);
        $this->getJson('/api/v1/skb/summary?datefiscal=2024-12-31&dateto=2024-12-29')
            ->assertOk()->assertJsonPath('data.0.anggaranJumlahHasil.0.json.0.total', 123.45)
            ->assertJsonPath('meta.dateto', '2024-12-29')->assertHeader('Cache-Control', 'no-store, private');
        Http::assertSent(fn ($request): bool => $request['datefiscal'] === '2024-12-31' && $request['dateto'] === '2024-12-29');
    }

    public function test_enforcement_cannot_retrieve_financial_data(): void
    {
        $this->signIn('enforcement');
        Http::fake();
        $this->getJson('/api/v1/skb/summary')->assertForbidden();
        Http::assertNothingSent();
    }

    public function test_invalid_period_and_unconfirmed_endpoint_do_not_call_provider(): void
    {
        $this->signIn();
        Http::fake();
        $this->getJson('/api/v1/skb/summary?datefiscal=2024-12-31&dateto=2023-12-29')->assertUnprocessable();
        $this->getJson('/api/v1/skb/expenditure')->assertStatus(503);
        $this->getJson('/api/v1/skb/unknown')->assertNotFound();
        Http::assertNothingSent();
    }

    public function test_provider_failure_does_not_return_its_response_body(): void
    {
        $this->signIn();
        Http::fake(['skb.mpklang.gov.my/data-api/api/dataset/*' => Http::response('private provider error', 500)]);
        $this->getJson('/api/v1/skb/tax?datefiscal=2024-12-31&dateto=2024-12-29')
            ->assertStatus(502)->assertDontSee('private provider error');
        Http::assertSentCount(1);
    }

    public function test_guest_cannot_retrieve_financial_data(): void
    {
        $this->getJson('/api/v1/skb/summary')->assertUnauthorized();
    }
}
