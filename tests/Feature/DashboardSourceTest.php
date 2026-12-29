<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class DashboardSourceTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function signIn(): void
    {
        $user = User::factory()->create(['role' => 'enforcement']);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);
    }

    public function test_guest_cannot_call_dashboard_sources(): void
    {
        Http::fake();

        foreach (['weather', 'traffic', 'gis', 'gis-features/signals', 'gis-features/cctv', 'gis-facilities/hospital', 'gis-zoning', 'gis-zoning/14/12808/8053', 'gis-lots', 'gis-lots/14/12808/8053', 'flood-cameras', 'air-quality'] as $source) {
            $this->getJson('/api/v1/dashboard/'.$source)->assertUnauthorized();
        }

        Http::assertNothingSent();
    }

    public function test_guests_can_read_only_the_three_public_monitoring_sources_and_reuse_cache(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            'https://mbdk.ppktechnology.org/Home/GetAreas' => Http::response([]),
            'https://infobanjirjps.selangor.gov.my/JPSAPI/api/CCTVS/GetCCTVsByDistrict/6' => Http::response([]),
            'https://eqms.doe.gov.my/api3/publicportalapims/mapcaqm' => Http::response(['data' => []]),
        ]);

        foreach (['traffic', 'flood-cameras', 'air-quality'] as $source) {
            $this->getJson('/api/v1/public/monitoring/'.$source)->assertOk()
                ->assertHeaderMissing('Set-Cookie')
                ->assertJsonPath('data', [])->assertJsonStructure(['meta' => ['source', 'receivedAt']]);
            $this->getJson('/api/v1/public/monitoring/'.$source)->assertOk();
        }
        foreach (['weather', 'gis', 'gis-features/signals', 'cctv', 'finance'] as $source) {
            $this->getJson('/api/v1/public/monitoring/'.$source)->assertNotFound();
        }
        $this->postJson('/api/v1/public/monitoring/traffic')->assertStatus(405);
        Http::assertSentCount(3);
    }

    public function test_public_monitoring_is_rate_limited(): void
    {
        Http::preventStrayRequests();
        Http::fake(['https://mbdk.ppktechnology.org/Home/GetAreas' => Http::response([])]);

        for ($request = 0; $request < 30; $request++) {
            $this->getJson('/api/v1/public/monitoring/traffic')->assertOk();
        }
        $this->getJson('/api/v1/public/monitoring/traffic')->assertTooManyRequests();
        Http::assertSentCount(1);
    }

    public function test_weather_only_includes_current_klang_district_forecasts_in_date_order_and_reuses_cache(): void
    {
        $this->travelTo(today('Asia/Kuala_Lumpur')->setDate(2026, 11, 30)->setTime(8, 0));
        $this->signIn();
        $forecast = [
            'location' => ['location_id' => 'Ds054'],
            'summary_forecast' => 'Hujan',
            'min_temp' => 24,
            'max_temp' => 32,
        ];
        Http::preventStrayRequests();
        Http::fake(['https://api.data.gov.my/weather/forecast/?*' => Http::response([
            [...$forecast, 'date' => '2026-12-01'],
            [...$forecast, 'date' => '2026-11-29'],
            [...$forecast, 'date' => '2026-12-07'],
            [...$forecast, 'date' => '2026-11-30', 'location' => ['location_id' => 'Tn181']],
            [...$forecast, 'date' => '2026-11-30'],
        ])]);

        $this->getJson('/api/v1/dashboard/weather')->assertOk()
            ->assertJsonPath('data', [
                ['date' => '2026-11-30', 'summary' => 'Hujan', 'minTemp' => 24, 'maxTemp' => 32],
                ['date' => '2026-12-01', 'summary' => 'Hujan', 'minTemp' => 24, 'maxTemp' => 32],
            ])->assertJsonPath('meta.source', 'MET Malaysia / data.gov.my')
            ->assertHeader('Cache-Control', 'no-store, private');
        $this->getJson('/api/v1/dashboard/weather')->assertOk();
        Http::assertSentCount(1);
        Http::assertSent(function ($request): bool {
            parse_str(parse_url($request->url(), PHP_URL_QUERY), $query);

            return $query === ['filter' => 'Ds054@location__location_id', 'sort' => 'date', 'limit' => '7'];
        });
    }

    public function test_gis_only_returns_selected_layers_without_provider_details(): void
    {
        $this->signIn();
        Http::preventStrayRequests();
        Http::fake(['https://gesweb.mpklang.gov.my/portal/sharing/rest/content/items/03b4fafac39247be9a52cbdfb45d3359/data?*' => Http::response([
            'operationalLayers' => [
                ['title' => 'HOTSPOT BANJIR', 'url' => 'https://example.test/layer'],
                ['title' => 'Lapisan lain'],
                ['title' => 'SEMPADAN MBDK'],
            ],
        ])]);

        $this->getJson('/api/v1/dashboard/gis')->assertOk()
            ->assertJsonPath('data', ['SEMPADAN MBDK', 'HOTSPOT BANJIR'])
            ->assertJsonPath('meta.source', 'ArcGIS MBDK');
    }

    public function test_gis_features_are_complete_cached_and_restricted_to_supported_layers(): void
    {
        $this->signIn();
        Http::preventStrayRequests();
        $feature = ['type' => 'Feature', 'properties' => ['LOKASI' => 'Simpang A'], 'geometry' => ['type' => 'Point', 'coordinates' => [101.4, 3.0]]];
        Http::fake(['https://gis.mpklang.gov.my/server/rest/services/Jabatan_Kejuruteraan/JABATAN_KEJURUTERAAN_ver_2/FeatureServer/3/query*' => Http::sequence()
            ->push(['objectIds' => [1]])
            ->push(['type' => 'FeatureCollection', 'features' => [$feature]])]);

        $this->getJson('/api/v1/dashboard/gis-features/signals')->assertOk()
            ->assertJsonPath('data.0.properties.LOKASI', 'Simpang A')
            ->assertJsonPath('data.0.geometry.coordinates.0', 101.4);
        $this->getJson('/api/v1/dashboard/gis-features/signals')->assertOk();
        $this->getJson('/api/v1/dashboard/gis-features/other')->assertNotFound();
        Http::assertSentCount(2);
    }

    public function test_incomplete_gis_response_is_not_cached(): void
    {
        $this->signIn();
        Http::preventStrayRequests();
        Http::fake(['https://gis.mpklang.gov.my/server/rest/services/Hosted/SEMPADAN_MPK_region/FeatureServer/0/query*' => Http::sequence()
            ->push(['objectIds' => [1]])
            ->push(['type' => 'FeatureCollection', 'features' => []])
            ->push(['objectIds' => []])]);

        $this->getJson('/api/v1/dashboard/gis-features/council')->assertStatus(502);
        $this->getJson('/api/v1/dashboard/gis-features/council')->assertOk()->assertJsonPath('data', []);
        Http::assertSentCount(3);
    }

    public function test_traffic_returns_normalized_ppk_status(): void
    {
        $this->signIn();
        Http::preventStrayRequests();
        Http::fake(['https://mbdk.ppktechnology.org/Home/GetAreas' => Http::response([
            ['areaId' => 104000, 'areaName' => 'Persimpangan contoh', 'status' => 'Non Active', 'juncAlive' => '0', 'latitude' => '3.01', 'longitude' => '101.43'],
            ['areaId' => 104001, 'areaName' => 'Persimpangan baru', 'status' => 'Maintenance'],
        ]), 'https://mbdk.ppktechnology.org/Home/GetAlarmStatus*' => Http::response(['alarmStatus' => 'No Recent Alarm', 'alarmDate' => '-'])]);

        $this->getJson('/api/v1/dashboard/traffic')->assertOk()
            ->assertJsonPath('data.0.latitude', 3.01)
            ->assertJsonPath('data.0.longitude', 101.43)
            ->assertJsonPath('data.0.alarmStatus', 'No Recent Alarm')
            ->assertJsonPath('data.0.status', 'inactive')
            ->assertJsonPath('data.1.latitude', null)
            ->assertJsonPath('data.1.status', 'unknown');
    }

    public function test_flood_cameras_return_only_enabled_klang_cameras_and_their_availability(): void
    {
        $this->signIn();
        Http::preventStrayRequests();
        Http::fake(['https://infobanjirjps.selangor.gov.my/JPSAPI/api/CCTVS/GetCCTVsByDistrict/6' => Http::response([
            ['id' => 1, 'districtId' => 6, 'cameraName' => 'Kamera Klang', 'imageUrl' => 'https://example.test/image.jpg', 'isEnabled' => true, 'isOnline' => false, 'latitude' => '3.04816', 'longitude' => '101.445012'],
            ['id' => 2, 'districtId' => 6, 'cameraName' => 'Kamera tidak tersedia', 'isEnabled' => false, 'isOnline' => true],
            ['id' => 3, 'districtId' => 3, 'cameraName' => 'Kamera Hulu Langat', 'isEnabled' => true, 'isOnline' => true],
        ])]);

        $this->getJson('/api/v1/dashboard/flood-cameras')->assertOk()
            ->assertJsonPath('data', [['id' => '1', 'name' => 'Kamera Klang', 'online' => false, 'river' => null, 'updatedAt' => null, 'imageUrl' => null, 'latitude' => 3.04816, 'longitude' => 101.445012]]);
    }

    public function test_flood_camera_images_are_withheld_until_jps_authorizes_them(): void
    {
        Http::preventStrayRequests();
        $image = '://infobanjirjps.selangor.gov.my/InfoBanjir.WebAdmin/CCTV_Image/';
        $camera = ['districtId' => 6, 'isEnabled' => true, 'isOnline' => true, 'cameraName' => 'Pekan Meru', 'mainRiverBasin' => 'Sungai Kapar Besar ', 'lastUpdate' => '2026-12-24T18:09:38'];
        Http::fake(['https://infobanjirjps.selangor.gov.my/JPSAPI/api/CCTVS/GetCCTVsByDistrict/6' => Http::response([
            [...$camera, 'id' => 233, 'imageUrl' => 'http'.$image.'233.jpg'],
            [...$camera, 'id' => 17, 'imageUrl' => 'http'.$image.'18.jpg', 'lastUpdate' => '2026-02-31T18:09:38'],
            [...$camera, 'id' => 18, 'imageUrl' => 'https://example.test/18.jpg'],
        ])]);

        $this->getJson('/api/v1/public/monitoring/flood-cameras')->assertOk()
            ->assertJsonPath('data.0.river', 'Sungai Kapar Besar')
            ->assertJsonPath('data.0.updatedAt', '2026-12-24T18:09:38+08:00')
            ->assertJsonPath('data.0.imageUrl', null)
            ->assertJsonPath('data.1.updatedAt', null);

        config(['services.jps.camera_images' => true]);

        $this->getJson('/api/v1/public/monitoring/flood-cameras')->assertOk()
            ->assertJsonPath('data.0.imageUrl', 'https'.$image.'233.jpg')
            ->assertJsonPath('data.1.imageUrl', null)
            ->assertJsonPath('data.2.imageUrl', null);
    }

    public function test_public_flood_cameras_keep_records_without_valid_coordinates_in_the_list(): void
    {
        Http::preventStrayRequests();
        $camera = ['districtId' => 6, 'isEnabled' => true, 'isOnline' => null];
        Http::fake(['https://infobanjirjps.selangor.gov.my/JPSAPI/api/CCTVS/GetCCTVsByDistrict/6' => Http::response([
            [...$camera, 'id' => 1, 'cameraName' => 'Tiada koordinat'],
            [...$camera, 'id' => 2, 'cameraName' => 'Koordinat tidak sah', 'latitude' => 'abc', 'longitude' => 181],
            [...$camera, 'id' => 3, 'cameraName' => 'Koordinat boolean', 'latitude' => true, 'longitude' => false],
            [...$camera, 'id' => 4, 'cameraName' => 'Koordinat separa', 'latitude' => '3.02'],
        ])]);

        $this->getJson('/api/v1/public/monitoring/flood-cameras')->assertOk()->assertJsonCount(4, 'data')
            ->assertJsonPath('data.0.latitude', null)->assertJsonPath('data.0.longitude', null)
            ->assertJsonPath('data.1.latitude', null)->assertJsonPath('data.1.longitude', null)
            ->assertJsonPath('data.2.latitude', null)->assertJsonPath('data.2.longitude', null)
            ->assertJsonPath('data.3.latitude', 3.02)->assertJsonPath('data.3.longitude', null);
        Http::assertSentCount(1);
    }

    public function test_apims_returns_the_official_klang_station_reading_and_observation_time(): void
    {
        $this->signIn();
        Http::preventStrayRequests();
        Http::fake(['https://eqms.doe.gov.my/api3/publicportalapims/mapcaqm' => Http::response(['data' => [
            ['STATION_ID' => 'CA18B', 'STATE_ID' => 10, 'STATION_STATUS' => 1, 'API' => 28, 'CLASS' => 'Good', 'RECORD_DT' => '2026-11-30T11:00:00'],
            ['STATION_ID' => 'CA21B', 'STATE_ID' => 10, 'STATION_STATUS' => 1, 'API' => 51, 'CLASS' => 'Moderate', 'RECORD_DT' => '2026-11-30T11:00:00', 'LATITUDE' => 3.014899, 'LONGITUDE' => 101.413136],
        ]])]);

        $this->getJson('/api/v1/dashboard/air-quality')->assertOk()->assertJsonPath('data', [
            ['station' => 'Klang', 'latitude' => 3.014899, 'longitude' => 101.413136, 'index' => 51, 'category' => 'Sederhana', 'observedAt' => '2026-11-30T11:00:00+08:00'],
        ]);
    }

    public function test_apims_does_not_report_a_reading_for_an_inactive_station(): void
    {
        $this->signIn();
        Http::preventStrayRequests();
        Http::fake(['https://eqms.doe.gov.my/api3/publicportalapims/mapcaqm' => Http::response(['data' => [
            ['STATION_ID' => 'CA21B', 'STATE_ID' => 10, 'STATION_STATUS' => 0, 'API' => 0, 'RECORD_DT' => '2026-11-30T11:00:00'],
        ]])]);

        $this->getJson('/api/v1/dashboard/air-quality')->assertOk()->assertJsonPath('data', []);
    }

    public function test_provider_failure_returns_502_and_is_not_cached(): void
    {
        $this->signIn();
        Http::preventStrayRequests();
        Http::fake(['https://mbdk.ppktechnology.org/Home/GetAreas' => Http::sequence()
            ->push('private service error', 500)
            ->push([])]);

        $this->getJson('/api/v1/dashboard/traffic')->assertStatus(502)->assertDontSee('private service error');
        $this->getJson('/api/v1/dashboard/traffic')->assertOk()->assertJsonPath('data', []);
        Http::assertSentCount(2);
    }
}
