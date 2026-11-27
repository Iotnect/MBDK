<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class FinancialEntryTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function signIn(string $role = 'management', bool $authorized = false): User
    {
        $user = User::factory()->create(['role' => $role, 'can_access_finance' => $authorized]);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);

        return $user;
    }

    /** @return array<string, string> */
    private function entry(array $overrides = []): array
    {
        return array_merge(['report_date' => '2024-10-31', 'category' => 'tax', 'estimate' => '100.00', 'actual' => '80.25', 'source' => 'Laporan rasmi ujian'], $overrides);
    }

    public function test_manual_record_is_encrypted_at_rest_and_attributed_to_the_authenticated_officer(): void
    {
        $user = $this->signIn();
        $this->postJson('/api/v1/finance/entries', [...$this->entry(), 'user_id' => 999, 'can_access_finance' => true])->assertCreated();
        $row = DB::table('financial_entries')->first();
        $this->assertSame($user->id, $row->user_id);
        $this->assertStringNotContainsString('Laporan rasmi ujian', $row->encrypted_payload);
        $this->getJson('/api/v1/finance/entries?dateto=2024-10-31')->assertOk()
            ->assertJsonPath('data.0.actual', '80.25')->assertJsonPath('data.0.source', 'Laporan rasmi ujian')
            ->assertJsonPath('data.0.author', $user->name)->assertJsonCount(1, 'recent');
    }

    public function test_latest_revision_per_category_is_selected_without_summing_snapshots(): void
    {
        $this->signIn();
        $this->postJson('/api/v1/finance/entries', $this->entry())->assertCreated();
        $this->postJson('/api/v1/finance/entries', $this->entry(['actual' => '85.00']))->assertCreated();
        $this->postJson('/api/v1/finance/entries', $this->entry(['report_date' => '2024-11-30', 'actual' => '90.00']))->assertCreated();
        $this->postJson('/api/v1/finance/entries', $this->entry(['report_date' => '2023-10-31']))->assertCreated();
        $this->getJson('/api/v1/finance/entries?dateto=2024-10-31')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.actual', '85.00')->assertJsonCount(2, 'recent');
        $this->assertDatabaseCount('financial_entries', 4);
    }

    #[DataProvider('unauthorizedRoles')]
    public function test_unprivileged_roles_cannot_read_or_write(string $role): void
    {
        $this->signIn($role);
        $this->getJson('/api/v1/finance/entries?dateto=2024-10-31')->assertForbidden();
        $this->postJson('/api/v1/finance/entries', $this->entry())->assertForbidden();
        $this->assertDatabaseCount('financial_entries', 0);
    }

    public static function unauthorizedRoles(): array
    {
        return [['public'], ['enforcement']];
    }

    public function test_it_can_view_financial_reports_but_cannot_write_records(): void
    {
        $this->signIn('it');
        Http::preventStrayRequests();
        Http::fake(['skb.mpklang.gov.my/data-api/api/dataset/*' => Http::response([['anggaranJumlahHasil' => [['json' => [['total' => 123.45]]]]]])]);

        $this->getJson('/api/v1/auth/session')->assertJsonPath('data.permissions', ['view-skb']);
        $this->getJson('/api/v1/finance/entries?dateto=2024-10-31')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/skb/summary?datefiscal=2024-12-31&dateto=2024-10-31')
            ->assertOk()->assertJsonPath('data.0.anggaranJumlahHasil.0.json.0.total', 123.45);
        $this->postJson('/api/v1/finance/entries', $this->entry())->assertForbidden();
        $this->assertDatabaseCount('financial_entries', 0);
    }

    public function test_designated_enforcement_officer_can_key_in_and_permission_revocation_is_immediate(): void
    {
        $user = $this->signIn('enforcement', true);
        $this->postJson('/api/v1/finance/entries', $this->entry())->assertCreated();
        $this->getJson('/api/v1/auth/session')->assertJsonPath('data.permissions', ['view-eis', 'view-skb', 'write-finance']);
        $this->artisan('finance:authorize', ['user' => $user->id, '--revoke' => true])->assertSuccessful();
        $this->actingAs($user->fresh());
        $this->getJson('/api/v1/finance/entries?dateto=2024-10-31')->assertForbidden();
    }

    public function test_grant_command_only_accepts_existing_enforcement_officers(): void
    {
        $officer = User::factory()->create(['role' => 'enforcement']);
        $this->artisan('finance:authorize', ['user' => $officer->id])->assertSuccessful();
        $this->assertTrue($officer->fresh()->can_access_finance);
        $it = User::factory()->create(['role' => 'it']);
        $this->artisan('finance:authorize', ['user' => $it->id])->assertFailed();
        $this->assertFalse($it->fresh()->can_access_finance);
    }

    #[DataProvider('invalidRecords')]
    public function test_invalid_manual_records_are_rejected(array $values): void
    {
        $this->signIn();
        $this->postJson('/api/v1/finance/entries', $this->entry($values))->assertUnprocessable();
        $this->assertDatabaseCount('financial_entries', 0);
    }

    public static function invalidRecords(): array
    {
        return [[['actual' => '-1']], [['estimate' => '1.001']], [['source' => '']], [['category' => 'unknown']], [['report_date' => '2999-01-01']]];
    }

    public function test_manual_mode_works_when_skb_is_disabled_without_any_outbound_request(): void
    {
        $this->signIn();
        config(['skb.enabled' => false]);
        Http::preventStrayRequests();
        Http::fake();
        $this->postJson('/api/v1/finance/entries', $this->entry())->assertCreated();
        $this->getJson('/api/v1/finance/entries?dateto=2024-10-31')->assertOk()->assertJsonCount(1, 'data');
        Http::assertNothingSent();
    }

    public function test_password_only_and_guest_sessions_cannot_access_manual_data(): void
    {
        $this->getJson('/api/v1/finance/entries?dateto=2024-10-31')->assertUnauthorized();
        $this->actingAs(User::factory()->create(['role' => 'management']));
        $this->postJson('/api/v1/finance/entries', $this->entry())->assertUnauthorized();
    }
}
