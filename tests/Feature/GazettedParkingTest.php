<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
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
                'data' => [
                    'total' => 576, 'sourceUpdatedOn' => '2025-12-31', 'areaCount' => 47,
                    'regions' => [
                        ['name' => 'Klang Selatan', 'total' => 224, 'areaCount' => 19],
                        ['name' => 'Klang Utara', 'total' => 260, 'areaCount' => 21],
                        ['name' => 'Pelabuhan Klang', 'total' => 92, 'areaCount' => 7],
                    ],
                    'zones' => [
                        ['number' => 1, 'total' => 29], ['number' => 2, 'total' => 238],
                        ['number' => 3, 'total' => 72], ['number' => 4, 'total' => 76],
                        ['number' => 5, 'total' => 141], ['number' => 6, 'total' => 20],
                    ],
                ],
            ]);
    }

    public function test_register_and_summary_read_the_configured_parking_database(): void
    {
        $this->signIn();
        config([
            'database.parking_connection' => 'parking',
            'database.connections.parking' => ['driver' => 'sqlite', 'database' => ':memory:', 'prefix' => ''],
        ]);
        Schema::connection('parking')->create('gazetted_parking_locations', function (Blueprint $table): void {
            $table->id();
            $table->string('region');
            $table->unsignedSmallInteger('zone');
            $table->unsignedSmallInteger('area_code');
            $table->string('area');
            $table->string('location');
            $table->json('gazette_dates');
            $table->date('source_updated_on');
        });
        DB::connection('parking')->table('gazetted_parking_locations')->insert([
            'region' => 'Klang Utara', 'zone' => 1, 'area_code' => 17, 'area' => 'Pekan Kapar',
            'location' => 'Jalan Ujian', 'gazette_dates' => '["2015-06-18"]', 'source_updated_on' => '2026-01-31',
        ]);

        $this->getJson(route('dashboard.parking-warta.index'))->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.location', 'Jalan Ujian');
        $this->getJson(route('dashboard.parking-warta.summary'))->assertOk()
            ->assertExactJson(['data' => [
                'total' => 1, 'sourceUpdatedOn' => '2026-01-31', 'areaCount' => 1,
                'regions' => [['name' => 'Klang Utara', 'total' => 1, 'areaCount' => 1]],
                'zones' => [['number' => 1, 'total' => 1]],
            ]]);
    }

    public function test_summary_returns_zero_counts_when_the_register_is_empty(): void
    {
        $this->signIn();
        DB::connection(config('database.parking_connection'))->table('gazetted_parking_locations')->delete();

        $this->getJson(route('dashboard.parking-warta.summary'))->assertOk()->assertExactJson([
            'data' => ['total' => 0, 'sourceUpdatedOn' => null, 'areaCount' => 0, 'regions' => [], 'zones' => []],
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
