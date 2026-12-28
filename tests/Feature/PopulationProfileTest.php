<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class PopulationProfileTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_the_seeded_population_profile_is_available_for_the_report(): void
    {
        $this->getJson('/api/v1/population-profiles')->assertOk()
            ->assertJsonPath('data.0.year', 2020)
            ->assertJsonPath('data.0.residents', 1021300)
            ->assertJsonPath('data.0.women', 477969)
            ->assertJsonPath('data.0.men', 543331);
    }

    public function test_verified_staff_can_key_in_and_update_a_population_year(): void
    {
        $user = User::factory()->create(['role' => 'management']);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);
        $record = [
            'year' => 2025, 'residents' => 1000, 'women' => 480, 'men' => 520,
            'labour_participation' => 75.5, 'employed' => 500, 'unemployed' => 25,
            'area_km2' => 574, 'density' => 2, 'mukim_one' => 'Kapar', 'mukim_two' => 'Klang', 'settlements' => 'Kapar | Klang',
            'source' => 'Laporan ujian', 'source_url' => 'https://example.test/laporan',
        ];

        $this->putJson('/api/v1/population-profiles', $record)->assertOk()->assertJsonPath('data.residents', 1000);
        $this->putJson('/api/v1/population-profiles', [...$record, 'residents' => 1001])->assertOk()->assertJsonPath('data.residents', 1001);
        $this->assertDatabaseHas('population_profiles', ['year' => 2025, 'residents' => 1001]);
        $this->assertDatabaseCount('population_profiles', 2);
    }

    public function test_population_key_in_requires_a_verified_staff_session(): void
    {
        $this->putJson('/api/v1/population-profiles', [])->assertUnauthorized();
    }

    public function test_population_key_in_rejects_incomplete_records(): void
    {
        $user = User::factory()->create(['role' => 'it']);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);

        $this->putJson('/api/v1/population-profiles', ['year' => 2025])->assertUnprocessable()
            ->assertJsonValidationErrors(['residents', 'women', 'men', 'source']);
        $this->assertDatabaseCount('population_profiles', 1);
    }

    public function test_district_years_are_separate_from_the_council_profile_and_can_be_updated(): void
    {
        $this->getJson('/api/v1/district-population-years')->assertOk()
            ->assertJsonPath('data.0.year', 2024)
            ->assertJsonPath('data.0.residents', 1174900)
            ->assertJsonPath('data.0.women', null)
            ->assertJsonPath('data.0.men', null)
            ->assertJsonPath('data.0.ethnic_malay', 554600)
            ->assertJsonPath('data.0.non_citizen', 154100)
            ->assertJsonPath('data.0.ethnicity_source_url', 'https://open.dosm.gov.my/data-catalogue/population_district')
            ->assertJsonPath('data.0.poverty_source_url', 'https://open.dosm.gov.my/data-catalogue/hies_district')
            ->assertJsonCount(1, 'data');

        $user = User::factory()->create(['role' => 'management']);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);
        $record = [
            'year' => 2024, 'residents' => 1175000, 'women' => 550000, 'men' => 625000, 'density' => 1852,
            'median_household_income' => 8837, 'mean_household_income' => 10912,
            'age_0_14' => 240900, 'age_15_64' => 838900, 'age_65_plus' => 95200,
            'ethnic_malay' => 554700, 'ethnic_other_bumiputera' => 16000, 'ethnic_chinese' => 251200,
            'ethnic_indian' => 190700, 'ethnic_other_citizen' => 8000, 'non_citizen' => 154400,
            'ethnicity_source_url' => 'https://example.test/etnik',
            'poverty_rate' => 1.25, 'poverty_source_url' => 'https://example.test/kemiskinan',
            'source_url' => 'https://dashboard.mbdk.gov.my/penduduk',
        ];

        $this->putJson('/api/v1/district-population-years', $record)->assertOk()
            ->assertJsonPath('data.residents', 1175000)
            ->assertJsonPath('data.women', 550000)
            ->assertJsonPath('data.men', 625000);
        $this->assertDatabaseHas('district_population_years', ['year' => 2024, 'residents' => 1175000, 'women' => 550000, 'men' => 625000]);
        $this->assertDatabaseHas('district_population_years', [
            'year' => 2024, 'ethnic_malay' => 554700, 'ethnic_other_bumiputera' => 16000, 'ethnic_chinese' => 251200,
            'ethnic_indian' => 190700, 'ethnic_other_citizen' => 8000, 'non_citizen' => 154400,
            'ethnicity_source_url' => 'https://example.test/etnik', 'poverty_rate' => 1.25,
            'poverty_source_url' => 'https://example.test/kemiskinan',
        ]);
        $this->assertDatabaseCount('district_population_years', 1);
        $this->assertDatabaseHas('population_profiles', ['year' => 2020, 'residents' => 1021300]);
    }

    public function test_district_key_in_rejects_unverified_and_incomplete_requests(): void
    {
        $this->putJson('/api/v1/district-population-years', [])->assertUnauthorized();

        $user = User::factory()->create(['role' => 'it']);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);
        $this->putJson('/api/v1/district-population-years', ['year' => 2025, 'women' => -1, 'ethnic_malay' => -1, 'poverty_rate' => 101, 'ethnicity_source_url' => 'javascript:alert(1)'])->assertUnprocessable()
            ->assertJsonValidationErrors(['residents', 'women', 'density', 'source_url', 'ethnic_malay', 'poverty_rate', 'ethnicity_source_url']);
    }
}
