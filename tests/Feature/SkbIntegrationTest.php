<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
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

    public function test_summary_returns_the_selected_period_after_a_temporary_provider_error(): void
    {
        $this->signIn();
        Sleep::fake();
        Http::preventStrayRequests();
        Http::fake([
            'skb.mpklang.gov.my/data-api/api/dataset/*' => Http::sequence()
                ->pushStatus(502)
                ->push([['anggaranJumlahHasil' => [['json' => [['total' => 123.45]]]]]]),
        ]);

        $this->getJson('/api/v1/skb/summary?datefiscal=2024-12-31&dateto=2024-12-29')
            ->assertOk()
            ->assertJsonPath('data.0.anggaranJumlahHasil.0.json.0.total', 123.45)
            ->assertJsonPath('meta.dateto', '2024-12-29');

        Http::assertSentCount(2);
    }

    public function test_summary_recovers_from_a_temporary_connection_failure(): void
    {
        $this->signIn();
        Sleep::fake();
        Http::preventStrayRequests();
        Http::fake([
            'skb.mpklang.gov.my/data-api/api/dataset/*' => Http::sequence()
                ->pushFailedConnection()
                ->push([]),
        ]);

        $this->getJson('/api/v1/skb/summary?datefiscal=2024-12-31&dateto=2024-12-29')
            ->assertOk()->assertJsonPath('data', []);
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

    public function test_persistent_provider_failure_returns_502_without_its_response_body(): void
    {
        $this->signIn();
        Sleep::fake();
        Http::fake(['skb.mpklang.gov.my/data-api/api/dataset/*' => Http::response('private provider error', 500)]);
        $this->getJson('/api/v1/skb/tax?datefiscal=2024-12-31&dateto=2024-12-29')
            ->assertStatus(502)->assertDontSee('private provider error');
        Http::assertSentCount(2);
    }

    public function test_provider_refusal_returns_502_after_one_request(): void
    {
        $this->signIn();
        Http::fake(['skb.mpklang.gov.my/data-api/api/dataset/*' => Http::response(status: 403)]);

        $this->getJson('/api/v1/skb/summary?datefiscal=2024-12-31&dateto=2024-12-29')
            ->assertStatus(502);

        Http::assertSentCount(1);
    }

    public function test_confirmed_expenditure_dataset_can_be_configured(): void
    {
        $this->signIn();
        $datasetId = '1da35028-84b1-11ef-868f-b883034ed765';
        config(['skb.datasets.expenditure.id' => $datasetId]);
        Http::preventStrayRequests();
        Http::fake(['https://skb.mpklang.gov.my/data-api/api/dataset/'.$datasetId.'/data?*' => Http::response([])]);

        $this->getJson('/api/v1/skb/expenditure?datefiscal=2024-12-31&dateto=2024-12-29')
            ->assertOk()->assertJsonPath('meta.notice', null);
        Http::assertSentCount(1);
    }

    public function test_expenditure_rejects_the_non_revenue_dataset_id(): void
    {
        $this->signIn();
        config(['skb.datasets.expenditure.id' => config('skb.datasets.other.id')]);
        Http::fake();

        $this->getJson('/api/v1/skb/expenditure?datefiscal=2024-12-31&dateto=2024-12-29')->assertStatus(503);
        Http::assertNothingSent();
    }

    public function test_guest_cannot_retrieve_financial_data(): void
    {
        $this->getJson('/api/v1/skb/summary')->assertUnauthorized();
    }
}
