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

    private const LOTS = self::SERVER.'Jabatan_Perancang_Bandar/JPB_LOT_JUPEM_2024/MapServer/0';

    private const TILE_METRES = 611.4962262814;

    private const WORLD = 20037508.342789244;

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

    /**
     * A square inside tile 51233/32214, given in fractions of the tile.
     *
     * @return list<array{float, float}>
     */
    private function square(float $from, float $to): array
    {
        $left = 51233 * self::TILE_METRES - self::WORLD;
        $top = self::WORLD - 32214 * self::TILE_METRES;

        return array_map(
            fn (array $corner): array => [$left + $corner[0] * self::TILE_METRES, $top - $corner[1] * self::TILE_METRES],
            [[$from, $from], [$to, $from], [$to, $to], [$from, $to], [$from, $from]],
        );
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

    public function test_lot_tiles_clip_wide_parcels_and_read_every_page(): void
    {
        $this->signIn();
        Http::fake([self::LOTS.'/query*' => Http::sequence()
            ->push(['exceededTransferLimit' => true, 'features' => [[
                'attributes' => ['OBJECTID' => 1, 'LOT' => '12', 'PA' => ' ', 'KELUASAN' => 1.5],
                'geometry' => ['rings' => [$this->square(-20, 20), $this->square(0.25, 0.75)]],
            ]]])
            ->push(['features' => [
                ['attributes' => ['OBJECTID' => 2], 'geometry' => ['rings' => [$this->square(0.5, 0.75)]]],
                ['attributes' => ['OBJECTID' => 3], 'geometry' => ['rings' => [$this->square(3, 4)]]],
            ]])]);

        $response = $this->getJson('/api/v1/dashboard/gis-tiles/lots/51233/32214')->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.lot', '12')
            ->assertJsonPath('data.0.plan', null)
            ->assertJsonPath('data.0.area', 1.5)
            ->assertJsonPath('data.1.id', 2);
        $this->assertEqualsCanonicalizing([[-64, -64], [4160, -64], [4160, 4160], [-64, 4160]], array_values(array_unique($response->json('data.0.rings.0'), SORT_REGULAR)));
        $this->assertEqualsCanonicalizing([[1024, 1024], [3072, 1024], [3072, 3072], [1024, 3072]], array_values(array_unique($response->json('data.0.rings.1'), SORT_REGULAR)));
        Http::assertSent(fn (Request $request): bool => (int) $request['resultOffset'] === 1000);

        $this->getJson('/api/v1/dashboard/gis-tiles/lots/51233/32214')->assertOk();
        Http::assertSentCount(2);
    }

    public function test_lot_tiles_never_request_or_return_owner_details(): void
    {
        $this->signIn();
        Http::fake([self::LOTS.'/query*' => Http::response(['features' => [
            ['attributes' => ['OBJECTID' => 1, 'LOT' => '28681', 'PA' => 'PA73062', 'UPI' => '10017100428681', 'KELUASAN' => 148.621, 'KOD_UNITLU' => 'M', 'TARIKH_KEM' => 1528761600000, 'NAMAPEMILI' => 'PEMILIK RAHSIA'], 'geometry' => ['rings' => [$this->square(0, 0.5)]]],
            ['attributes' => ['OBJECTID' => 2, 'LOT' => '7', 'KELUASAN' => 5, 'KOD_UNITLU' => ' '], 'geometry' => ['rings' => [$this->square(0.5, 1)]]],
        ]])]);

        $this->getJson('/api/v1/dashboard/gis-tiles/lots/51233/32214')->assertOk()
            ->assertJsonPath('data.0.lot', '28681')
            ->assertJsonPath('data.0.area', 148.621)
            ->assertJsonPath('data.0.unit', 'm²')
            ->assertJsonPath('data.0.updated', '2018-06-12')
            ->assertJsonPath('data.1.unit', null)
            ->assertDontSee('PEMILIK RAHSIA');
        Http::assertSent(fn (Request $request): bool => $request['outFields'] === 'OBJECTID,LOT,PA,UPI,KELUASAN,KOD_UNITLU,TARIKH_KEM');
    }

    #[TestWith(['51100/32214'])]
    #[TestWith(['51233/40000'])]
    public function test_lot_tiles_outside_klang_are_not_requested(string $tile): void
    {
        $this->signIn();
        Http::fake([self::LOTS.'/query*' => Http::response([])]);

        $this->getJson('/api/v1/dashboard/gis-tiles/lots/'.$tile)->assertNotFound();
        Http::assertNothingSent();
    }

    public function test_failed_lot_tiles_are_reported_and_not_cached(): void
    {
        $this->signIn();
        Http::fake([self::LOTS.'/query*' => Http::sequence()
            ->push(['error' => ['code' => 500]])
            ->push(['features' => []])]);

        $this->getJson('/api/v1/dashboard/gis-tiles/lots/51233/32214')->assertStatus(502);
        $this->getJson('/api/v1/dashboard/gis-tiles/lots/51233/32214')->assertOk()->assertJsonPath('data', []);
    }
}
