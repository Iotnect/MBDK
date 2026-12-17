<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ExecutiveIndicatorTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const string ENDPOINT = '/api/v1/executive-indicators/';

    public function test_reports_start_empty_with_workbook_catalogs(): void
    {
        $this->signIn('it');

        $this->getJson(self::ENDPOINT.'smart-city?year=2025')->assertOk()
            ->assertJsonCount(0, 'data')->assertJsonCount(85, 'meta.catalog.indicators')->assertJsonPath('meta.canWrite', true);
        $this->getJson(self::ENDPOINT.'safe-city?year=2025')->assertOk()
            ->assertJsonCount(0, 'data')->assertJsonPath('meta.catalog.areas.kapar.district', 'Klang Utara');
        $this->getJson(self::ENDPOINT.'low-carbon-city?year=2025')->assertOk()
            ->assertJsonCount(0, 'data')->assertJsonPath('meta.catalog.sectors.energy.unit', 'kWh');
    }

    public function test_staff_can_record_an_initiative_and_indicators_for_a_reporting_year(): void
    {
        $user = $this->signIn('management');

        $this->putJson(self::ENDPOINT.'smart-city', [
            'year' => 2025, 'code' => 'sg 6', 'name' => 'Tempahan atas talian', 'domain' => 'governance',
            'status' => 'completed', 'agency' => 'JTM', 'indicator_codes' => [4, 53],
            'source' => 'Laporan ujian', 'user_id' => 999,
        ])->assertOk()->assertJsonPath('data.code', 'SG6')->assertJsonPath('data.indicator_codes', [4, 53])
            ->assertJsonMissingPath('data.user_id');

        $this->assertDatabaseHas('smart_city_initiatives', ['year' => 2025, 'code' => 'SG6', 'user_id' => $user->id]);
        $this->getJson(self::ENDPOINT.'smart-city?year=2025')->assertOk()->assertJsonPath('data.0.status', 'completed');
        $this->getJson(self::ENDPOINT.'smart-city?year=2024')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_revising_an_annual_crime_count_replaces_the_record_and_accepts_zero(): void
    {
        $this->signIn('enforcement');
        $payload = ['year' => 2025, 'area' => 'kapar', 'category' => 'theft'];
        $this->putJson(self::ENDPOINT.'safe-city', $payload + ['cases' => 7])->assertOk();

        $this->putJson(self::ENDPOINT.'safe-city', $payload + ['cases' => 0])->assertOk()->assertJsonPath('data.cases', 0);

        $this->assertDatabaseCount('safe_city_crime_records', 1);
        $this->getJson(self::ENDPOINT.'safe-city?year=2025')->assertOk()->assertJsonPath('data.0.cases', 0);
    }

    public function test_revising_a_carbon_measurement_replaces_the_method_for_the_same_zone(): void
    {
        $this->signIn('it');
        $payload = ['year' => 2025, 'sector' => 'waste'];
        $this->putJson(self::ENDPOINT.'low-carbon-city', $payload + [
            'zone' => ' Bandar  Klang ', 'method' => 'actual', 'activity_value' => '123.45', 'carbon_tonnes' => '20.15',
        ])->assertOk()->assertJsonPath('data.activity_value', 123.45);

        $this->putJson(self::ENDPOINT.'low-carbon-city', $payload + [
            'zone' => 'bandar klang', 'method' => 'estimate', 'carbon_tonnes' => '12.5',
        ])->assertOk()->assertJsonPath('data.carbon_tonnes', 12.5)->assertJsonPath('data.activity_value', null);

        $this->assertDatabaseCount('low_carbon_city_measurements', 1);
        $this->assertDatabaseHas('low_carbon_city_measurements', ['zone_key' => 'bandar klang', 'method' => 'estimate']);
    }

    public function test_crime_history_aggregates_earlier_years_separately_from_the_selected_year(): void
    {
        $this->signIn('enforcement');
        foreach ([[2024, 'kapar', 4], [2024, 'klang', 6], [2025, 'kapar', 9], [2020, 'klang', 8]] as [$year, $area, $cases]) {
            $this->putJson(self::ENDPOINT.'safe-city', compact('year', 'area', 'cases') + ['category' => 'theft'])->assertOk();
        }

        $this->getJson(self::ENDPOINT.'safe-city?year=2025')->assertOk()
            ->assertJsonPath('data.0.cases', 9)
            ->assertJsonPath('meta.history', [['year' => 2024, 'value' => 10]]);
    }

    public function test_carbon_history_keeps_zones_separate_and_excludes_sequestration_from_emissions(): void
    {
        $this->signIn('it');
        foreach ([['Kapar', 'energy', 12.5], ['Kapar', 'greenery', 3], ['Meru', 'water', 7]] as [$zone, $sector, $carbon]) {
            $this->putJson(self::ENDPOINT.'low-carbon-city', [
                'year' => 2024, 'zone' => $zone, 'sector' => $sector, 'method' => 'actual', 'carbon_tonnes' => (string) $carbon,
            ])->assertOk();
        }

        $this->getJson(self::ENDPOINT.'low-carbon-city?year=2025')->assertOk()
            ->assertJsonCount(0, 'data')
            ->assertJsonPath('meta.history', [
                ['year' => 2024, 'value' => 12.5, 'zone_key' => 'kapar', 'zone' => 'Kapar'],
                ['year' => 2024, 'value' => 7, 'zone_key' => 'meru', 'zone' => 'Meru'],
            ]);
    }

    public function test_public_and_unverified_sessions_cannot_access_the_reports(): void
    {
        $this->getJson(self::ENDPOINT.'safe-city?year=2025')->assertUnauthorized();
        $this->putJson(self::ENDPOINT.'safe-city', [])->assertUnauthorized();

        $this->actingAs(User::factory()->create(['role' => 'public']));
        $this->getJson(self::ENDPOINT.'safe-city?year=2025')->assertForbidden();
        $this->putJson(self::ENDPOINT.'safe-city', [])->assertForbidden();

        $this->actingAs(User::factory()->create(['role' => 'it']));
        $this->getJson(self::ENDPOINT.'safe-city?year=2025')->assertUnauthorized();
        $this->assertDatabaseCount('safe_city_crime_records', 0);
    }

    #[DataProvider('superadminRecords')]
    public function test_the_configured_demo_superadmin_can_enter_executive_records(string $program, string $table, array $payload): void
    {
        $this->app->instance('env', 'demo');
        config(['demo.superadmin_email' => 'demo@example.test']);
        $admin = $this->signIn('superadmin', 'demo@example.test');
        $this->withSession(['_token' => 'indicator-test-token']);

        $this->getJson(self::ENDPOINT.$program.'?year=2025')->assertOk()->assertJsonPath('meta.canWrite', true);
        $this->putJson(self::ENDPOINT.$program, $payload + ['year' => 2025], ['X-CSRF-TOKEN' => 'indicator-test-token'])->assertOk();
        $this->assertDatabaseHas($table, ['year' => 2025, 'user_id' => $admin->id]);
    }

    public static function superadminRecords(): array
    {
        return [
            'smart city' => ['smart-city', 'smart_city_initiatives', [
                'code' => 'SG6', 'name' => 'Tempahan', 'domain' => 'governance', 'status' => 'planned', 'indicator_codes' => [4],
            ]],
            'safe city' => ['safe-city', 'safe_city_crime_records', ['area' => 'kapar', 'category' => 'theft', 'cases' => 1]],
            'low carbon city' => ['low-carbon-city', 'low_carbon_city_measurements', [
                'zone' => 'Klang', 'sector' => 'energy', 'method' => 'actual', 'activity_value' => 125,
            ]],
        ];
    }

    public function test_a_superadmin_outside_the_configured_account_cannot_enter_records(): void
    {
        $this->app->instance('env', 'demo');
        config(['demo.superadmin_email' => 'demo@example.test']);
        $this->signIn('superadmin', 'other@example.test');
        $this->withSession(['_token' => 'indicator-test-token']);

        $this->putJson(self::ENDPOINT.'safe-city', [
            'year' => 2025, 'area' => 'kapar', 'category' => 'theft', 'cases' => 1,
        ], ['X-CSRF-TOKEN' => 'indicator-test-token'])->assertForbidden();
        $this->assertDatabaseCount('safe_city_crime_records', 0);
    }

    #[DataProvider('invalidRecords')]
    public function test_invalid_records_are_rejected(string $program, string $table, array $payload, string $field): void
    {
        $this->signIn('management');

        $this->putJson(self::ENDPOINT.$program, $payload + ['year' => 2025])->assertUnprocessable()->assertJsonValidationErrors($field);

        $this->assertDatabaseCount($table, 0);
    }

    public static function invalidRecords(): array
    {
        return [
            'unknown indicator' => ['smart-city', 'smart_city_initiatives', [
                'code' => 'SG6', 'name' => 'Tempahan', 'domain' => 'governance', 'status' => 'planned', 'indicator_codes' => [86],
            ], 'indicator_codes.0'],
            'negative crime count' => ['safe-city', 'safe_city_crime_records', ['area' => 'kapar', 'category' => 'theft', 'cases' => -1], 'cases'],
            'future year' => ['safe-city', 'safe_city_crime_records', ['year' => 2999, 'area' => 'kapar', 'category' => 'theft', 'cases' => 1], 'year'],
            'unsupported carbon method' => ['low-carbon-city', 'low_carbon_city_measurements', [
                'zone' => 'Klang', 'sector' => 'energy', 'method' => 'estimate', 'activity_value' => 125,
            ], 'method'],
            'no inventory figures' => ['low-carbon-city', 'low_carbon_city_measurements', [
                'zone' => 'Klang', 'sector' => 'energy', 'method' => 'actual',
            ], 'activity_value'],
        ];
    }

    private function signIn(string $role, string $email = 'pegawai@example.test'): User
    {
        $user = User::factory()->create(['role' => $role, 'email' => $email]);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);

        return $user;
    }
}
