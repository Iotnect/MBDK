<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class GisLayerTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const SERVER = 'https://gis.mpklang.gov.my/server/rest/services/';

    private const CCTV = self::SERVER.'Jabatan_Teknologi_Maklumat/CCTV_MBDK/FeatureServer/0/query*';

    private const FACILITIES = self::SERVER.'Jabatan_Perancang_Bandar/JPB_DATA_KEMUDAHAN_AWAM/MapServer/';

    private function signIn(string $role = 'it'): void
    {
        $user = User::factory()->create(['role' => $role]);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);
        Http::preventStrayRequests();
    }

    /**
     * @param  array<string, mixed>  $properties
     * @param  array<string, mixed>|null  $geometry
     * @return array<string, mixed>
     */
    private function feature(array $properties, ?array $geometry): array
    {
        return ['type' => 'Feature', 'properties' => $properties, 'geometry' => $geometry];
    }

    public function test_cctv_locations_leave_out_contract_details_and_unusable_positions(): void
    {
        $this->signIn();
        Http::fake([self::CCTV => Http::sequence()
            ->push(['objectIds' => [1, 2, 3]])
            ->push(['type' => 'FeatureCollection', 'features' => [
                $this->feature(['NO_CCTV' => 'ISO-1', 'ALAMAT_LOKASI' => ' JALAN STESEN ', 'JENIS_CCTV' => '-', 'NAMA_VENDOR' => 'VENDOR RAHSIA'], ['type' => 'Point', 'coordinates' => [101.45, 3.04]]),
                $this->feature(['NO_CCTV' => 'ISO-2'], ['type' => 'Point', 'coordinates' => [3.0986, 3.0986]]),
                $this->feature(['NO_CCTV' => 'ISO-3'], null),
            ]])]);

        $this->getJson('/api/v1/dashboard/gis-features/cctv')->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('data.0.properties', [
                'name' => 'JALAN STESEN', 'number' => 'ISO-1', 'owner' => null, 'district' => null, 'purpose' => null, 'type' => null,
            ])
            ->assertJsonPath('data.0.geometry.coordinates', [101.45, 3.04])
            ->assertJsonPath('data.1.geometry', null)
            ->assertJsonPath('data.2.geometry', null)
            ->assertDontSee('VENDOR RAHSIA');
        Http::assertSent(fn (Request $request): bool => ($request['where'] ?? null) === "SEMPADAN_IPD = 'KLANG SELATAN'");
        Http::assertNotSent(fn (Request $request): bool => str_contains($request['outFields'] ?? '', 'VENDOR'));
    }

    public function test_cctv_locations_need_cctv_access(): void
    {
        $this->signIn('management');
        Http::fake([self::CCTV => Http::response([])]);

        $this->getJson('/api/v1/dashboard/gis-features/cctv')->assertForbidden();
        Http::assertNothingSent();
    }

    public function test_facilities_use_the_same_detail_names_for_every_category(): void
    {
        $this->signIn('management');
        Http::fake([
            self::FACILITIES.'21?*' => Http::response(['name' => 'MASJID ']),
            self::FACILITIES.'21/query*' => Http::sequence()
                ->push(['objectIds' => [4]])
                ->push(['type' => 'FeatureCollection', 'features' => [$this->feature(
                    ['NAMA' => 'Masjid Ujian', 'TUJUAN' => 'Masjid', 'KOSONG' => 'Rezab', 'LOKASI' => ' ', 'LOT' => '101', 'NO_WARTA' => '-', 'JAB_DATA' => null, 'UPDATED' => 1683504000000],
                    ['type' => 'Polygon', 'coordinates' => [[[101.4, 3.0], [101.41, 3.0], [101.41, 3.01], [101.4, 3.0]]]],
                )]]),
        ]);

        $this->getJson('/api/v1/dashboard/gis-facilities/masjid')->assertOk()
            ->assertJsonPath('data.0.properties', [
                'name' => 'Masjid Ujian', 'type' => 'Masjid', 'status' => 'Rezab', 'location' => null,
                'lot' => '101', 'gazette' => null, 'agency' => null, 'updated' => '2023-05-08',
            ]);
        $this->getJson('/api/v1/dashboard/gis-facilities/masjid')->assertOk();
        Http::assertSentCount(3);
    }

    public function test_facilities_stop_when_the_source_renumbers_its_sublayers(): void
    {
        $this->signIn();
        Http::fake([self::FACILITIES.'7?*' => Http::response(['name' => 'SEKOLAH'])]);

        $this->getJson('/api/v1/dashboard/gis-facilities/hospital')->assertStatus(502);
        $this->getJson('/api/v1/dashboard/gis-facilities/other')->assertNotFound();
        Http::assertSentCount(1);
    }

    public function test_zoning_is_served_from_the_prepared_file(): void
    {
        $this->signIn();
        Http::fake();

        $legend = $this->getJson('/api/v1/dashboard/gis-zoning')->assertOk()
            ->assertJsonPath('data.0', ['category' => 'Perumahan', 'color' => '#ffa17a', 'total' => 157207]);
        $this->assertSame(200959, array_sum(array_column($legend->json('data'), 'total')));
        $this->assertNotFalse(strtotime($legend->json('meta.receivedAt')));

        $version = '?v='.urlencode($legend->json('meta.receivedAt'));
        $this->assertStringContainsString('no-store', $legend->headers->get('Cache-Control'));

        foreach (['10/800/503' => 'Perumahan', '14/12808/8053' => 'Sedia Ada'] as $tile => $expected) {
            $response = $this->get('/api/v1/dashboard/gis-zoning/'.$tile.$version)->assertOk()
                ->assertHeader('Content-Encoding', 'gzip')
                ->assertHeader('Content-Type', 'application/x-protobuf');
            $this->assertStringContainsString($expected, gzdecode($response->getContent()));
            $this->assertSame('max-age=604800, private', $response->headers->get('Cache-Control'));
        }
        $this->get('/api/v1/dashboard/gis-zoning/14/1/1'.$version)->assertNoContent();
        Http::assertNothingSent();
    }

    #[TestWith([''])]
    #[TestWith(['?v=2020-01-01T00:00:00%2B00:00'])]
    public function test_zoning_tiles_of_another_version_are_refused_and_not_kept(string $version): void
    {
        $this->signIn();

        $response = $this->get('/api/v1/dashboard/gis-zoning/10/800/503'.$version)->assertConflict();
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
    }

    public function test_lots_are_served_from_the_prepared_file_without_their_owners(): void
    {
        $this->signIn();
        Http::fake();

        $legend = $this->getJson('/api/v1/dashboard/gis-lots')->assertOk()->assertExactJsonStructure(['data' => [['total']], 'meta' => ['source', 'receivedAt']]);
        $this->assertSame(246971, $legend->json('data.0.total'));

        $tile = $this->get('/api/v1/dashboard/gis-lots/14/12808/8053?v='.urlencode($legend->json('meta.receivedAt')))->assertOk();
        $this->assertSame('max-age=604800, private', $tile->headers->get('Cache-Control'));
        $this->assertEqualsCanonicalizing(['lot', 'plan', 'upi', 'area', 'unit', 'updated'], $this->detailNames(gzdecode($tile->getContent())));
        $this->get('/api/v1/dashboard/gis-lots/14/12808/8053')->assertConflict();
        Http::assertNothingSent();
    }

    /**
     * The names of all details in a vector tile with one layer.
     *
     * @return list<string>
     */
    private function detailNames(string $tile): array
    {
        $position = 0;
        $number = function () use ($tile, &$position): int {
            for ($value = 0, $shift = 0; ; $shift += 7) {
                $byte = ord($tile[$position++]);
                $value |= ($byte & 127) << $shift;
                if ($byte < 128) {
                    return $value;
                }
            }
        };
        $names = [];
        $number();
        $number();
        while ($position < strlen($tile)) {
            $field = $number();
            $value = $number();
            if (($field & 7) === 2) {
                if ($field >> 3 === 3) {
                    $names[] = substr($tile, $position, $value);
                }
                $position += $value;
            }
        }

        return $names;
    }
}
