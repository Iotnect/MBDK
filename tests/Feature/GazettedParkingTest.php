<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class GazettedParkingTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_staff_can_read_the_imported_register_with_all_gazette_dates(): void
    {
        $this->signIn();

        $response = $this->getJson(route('dashboard.parking-warta.index'));

        $response->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonCount(576, 'data')
            ->assertJsonPath('meta', ['total' => 576, 'sourceUpdatedOn' => '2025-12-31'])
            ->assertJsonFragment([
                'location' => 'Jalan Rantau Panjang KU4 /Susur Jalan Rantau Panjang',
                'gazetteDates' => ['2014-04-10', '2015-06-18'],
            ]);
        $locations = collect($response->json('data'));
        $this->assertSame([
            'Klang Utara' => 260,
            'Klang Selatan' => 224,
            'Pelabuhan Klang' => 92,
        ], $locations->countBy('region')->all());
        $this->assertSame([
            ['Klang Utara', 17, ['2014-04-10']],
            ['Klang Selatan', 6, ['2007-07-19']],
        ], $locations->where('location', 'Jalan Padang')->map(static fn (array $row): array => [
            $row['region'], $row['areaCode'], $row['gazetteDates'],
        ])->values()->all());
    }

    public function test_dashboard_summary_counts_locations_instead_of_individual_gazette_dates(): void
    {
        $this->signIn();

        $this->getJson(route('dashboard.parking-warta.summary'))
            ->assertOk()->assertExactJson([
                'data' => ['total' => 576, 'sourceUpdatedOn' => '2025-12-31'],
            ]);
    }

    public function test_register_and_summary_return_401_without_a_staff_session(): void
    {
        $this->getJson(route('dashboard.parking-warta.index'))->assertUnauthorized();
        $this->getJson(route('dashboard.parking-warta.summary'))->assertUnauthorized();
    }

    public function test_register_returns_403_for_a_signed_in_non_staff_user(): void
    {
        $this->signIn('public');

        $this->getJson(route('dashboard.parking-warta.index'))->assertForbidden();
    }

    private function signIn(string $role = 'enforcement'): void
    {
        $user = User::factory()->create(['role' => $role]);
        $this->actingAs($user)->withSession([
            'staff.verified_user' => $user->id,
            'staff.last_activity' => now()->timestamp,
        ]);
    }
}
