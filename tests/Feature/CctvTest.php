<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\DssSession;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class CctvTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const KEY = 'test-cctv-machine-key-at-least-32-characters';

    private const SOURCE = 'https://192.0.2.10:7096/live/cameraid/1000004%240/substream/2.m3u8?token=fixture-token';

    protected function setUp(): void
    {
        parent::setUp();
        config(['cctv.enabled' => true, 'cctv.api_key' => self::KEY, 'cctv.host' => '192.0.2.10', 'cctv.username' => null, 'cctv.password' => null]);
    }

    public function test_api_refuses_missing_and_wrong_machine_keys(): void
    {
        $this->getJson('/api/v1/cctv')->assertUnauthorized();
        $this->withToken('wrong')->postJson('/api/v1/cctv/cam1', ['url' => self::SOURCE])->assertUnauthorized();
        $this->assertFalse(Cache::has('cctv.connection.cam1'));
    }

    public function test_disabled_cctv_is_not_exposed_even_with_valid_credentials(): void
    {
        config(['cctv.enabled' => false]);

        $this->withToken(self::KEY)->getJson('/api/v1/cctv')->assertNotFound();
    }

    public function test_camera_list_works_in_production_without_a_staff_or_database_session(): void
    {
        $this->app->instance('env', 'production');

        $this->withToken(self::KEY)->getJson('/api/v1/cctv')->assertOk()
            ->assertJsonPath('data.0.channel', '1000004$1$0$0')->assertJsonPath('data.1.channel', '1000004$1$0$1')
            ->assertJsonPath('data.0.source', null)->assertJsonPath('automatic', false)
            ->assertJsonMissingPath('csrfToken');
    }

    public function test_camera_catalog_exposes_ten_distinct_channels_with_separate_media_routes(): void
    {
        $response = $this->withToken(self::KEY)->getJson('/api/v1/cctv')->assertOk()->assertJsonCount(10, 'data');
        $cameras = $response->json('data');
        $this->assertCount(10, array_unique(array_column($cameras, 'channel')));

        foreach (['cam3', 'cam4', 'cam5', 'cam6', 'cam7', 'cam8', 'cam9', 'cam10'] as $id) {
            $resource = rawurlencode(config('cctv.cameras.'.$id.'.resource'));
            $url = 'https://192.0.2.10:7096/live/cameraid/'.$resource.'/substream/1.m3u8?token=fixture-token';

            $this->postJson('/api/v1/cctv/'.$id, ['url' => $url])->assertOk()
                ->assertJsonPath('data.source', '/api/v1/cctv/'.$id.'/media')->assertDontSee('fixture-token');
        }

        $this->postJson('/api/v1/cctv/cam11', ['url' => self::SOURCE])->assertNotFound();
    }

    public function test_connect_encrypts_the_url_and_never_returns_the_dss_token(): void
    {
        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1', ['url' => self::SOURCE])
            ->assertOk()->assertJsonPath('data.source', '/api/v1/cctv/cam1/media')->assertDontSee('fixture-token');
        $connection = Cache::get('cctv.connection.cam1');
        $this->assertStringNotContainsString('fixture-token', $connection['url']);
        $this->assertSame(self::SOURCE, Crypt::decryptString($connection['url']));
        $this->getJson('/api/v1/cctv')->assertJsonPath('data.0.source', '/api/v1/cctv/cam1/media')->assertDontSee('fixture-token');
    }

    #[TestWith(['https://127.0.0.1:7096/live/cameraid/1000004%240/substream/2.m3u8?token=test'])]
    #[TestWith(['https://192.0.2.10:443/live/cameraid/1000004%240/substream/2.m3u8?token=test'])]
    #[TestWith(['https://192.0.2.10:7096/live/cameraid/1000004%241/substream/2.m3u8?token=test'])]
    #[TestWith(['https://192.0.2.10:7096/live/cameraid/1000004%240/substream/2.m3u8'])]
    #[TestWith(['http://192.0.2.10:7096/live/cameraid/1000004%240/substream/2.m3u8?token=test'])]
    #[TestWith(['https://user:pass@192.0.2.10:7096/live/cameraid/1000004%240/substream/2.m3u8?token=test'])]
    public function test_rejects_unapproved_stream_addresses_without_contacting_them(string $url): void
    {
        Http::preventStrayRequests();

        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1', ['url' => $url])->assertUnprocessable()->assertInvalid('url');
        $this->assertFalse(Cache::has('cctv.connection.cam1'));
        Http::assertNothingSent();
    }

    public function test_proxy_rewrites_segments_keys_and_nested_playlists_and_returns_binary_media(): void
    {
        Http::preventStrayRequests();
        $base = 'https://192.0.2.10:7096/live/cameraid/1000004%240/substream/';
        Http::fake([
            self::SOURCE => Http::response("#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI=\"key.bin?token=fixture-token\"\n#EXTINF:3,\nseg.ts?token=fixture-token\nchild.m3u8\n", 200),
            $base.'seg.ts?token=fixture-token' => Http::response('binary-video'),
            $base.'key.bin?token=fixture-token' => Http::response('key-bytes'),
            $base.'child.m3u8' => Http::response("#EXTM3U\n#EXTINF:3,\nseg.ts?token=fixture-token\n"),
        ]);
        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1', ['url' => self::SOURCE])->assertOk();

        $response = $this->get('/api/v1/cctv/cam1/media')->assertOk()
            ->assertHeader('Content-Type', 'application/vnd.apple.mpegurl')->assertDontSee('fixture-token');
        $lines = explode("\n", $response->getContent());
        preg_match('/URI="([^"]+)"/', $lines[1], $key);
        $this->get($key[1])->assertOk()->assertContent('key-bytes');
        $this->get($lines[3])->assertOk()->assertHeader('Content-Type', 'video/mp2t')->assertContent('binary-video');
        $this->get($lines[4])->assertOk()->assertSee('#EXTM3U')->assertDontSee('fixture-token');
        Http::assertSentCount(4);
    }

    public function test_proxy_cannot_be_redirected_or_send_the_machine_key_to_dss(): void
    {
        Http::preventStrayRequests();
        Http::fake([self::SOURCE => Http::response('', 302, ['Location' => 'http://127.0.0.1/private'])]);
        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1', ['url' => self::SOURCE]);

        $this->getJson('/api/v1/cctv/cam1/media')->assertStatus(502)->assertDontSee('fixture-token');
        Http::assertSentCount(1);
        Http::assertSent(fn ($request): bool => ! $request->hasHeader('Authorization'));
    }

    public function test_playlist_cannot_make_the_proxy_fetch_another_origin(): void
    {
        Http::preventStrayRequests();
        Http::fake([self::SOURCE => Http::response("#EXTM3U\nhttps://127.0.0.1/private.ts\n")]);
        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1', ['url' => self::SOURCE]);

        $this->getJson('/api/v1/cctv/cam1/media')->assertStatus(502);
        Http::assertSentCount(1);
    }

    public function test_old_or_other_camera_resource_tickets_stop_working_after_reconnect(): void
    {
        Http::preventStrayRequests();
        Http::fake([self::SOURCE => Http::response("#EXTM3U\nsegment.ts\n")]);
        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1', ['url' => self::SOURCE]);
        $body = $this->get('/api/v1/cctv/cam1/media')->getContent();
        $resource = explode("\n", $body)[1];
        $this->postJson('/api/v1/cctv/cam2', ['url' => str_replace('%240', '%241', self::SOURCE)])->assertOk();

        $this->getJson(str_replace('/cam1/', '/cam2/', $resource))->assertNotFound();
        $this->postJson('/api/v1/cctv/cam1', ['url' => self::SOURCE])->assertOk();
        $this->getJson($resource)->assertNotFound();
        $this->getJson('/api/v1/cctv/cam1/media?resource=invalid')->assertNotFound();
        Http::assertSentCount(1);
    }

    #[TestWith([401, 'DSS menolak akses stream'])]
    #[TestWith([404, 'Playlist atau video tidak tersedia'])]
    public function test_upstream_failure_has_actionable_error_without_exposing_tokens(int $status, string $message): void
    {
        Http::preventStrayRequests();
        Http::fake([self::SOURCE => Http::response('private upstream body', $status)]);
        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1', ['url' => self::SOURCE]);

        $this->getJson('/api/v1/cctv/cam1/media')->assertStatus(502)->assertSee($message)->assertDontSee('fixture-token')->assertDontSee('private upstream body');
        Http::assertSentCount(1);
    }

    public function test_timeout_is_reported_without_logging_or_exposing_the_stream_url(): void
    {
        Http::preventStrayRequests();
        Http::fake([self::SOURCE => Http::failedConnection()]);
        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1', ['url' => self::SOURCE]);

        $this->getJson('/api/v1/cctv/cam1/media')->assertStatus(502)->assertSee('Sambungan DSS gagal')->assertDontSee('fixture-token');
        Http::assertSentCount(1);
    }

    public function test_disconnect_removes_the_source_and_blocks_further_playback(): void
    {
        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1', ['url' => self::SOURCE]);

        $this->deleteJson('/api/v1/cctv/cam1')->assertNoContent();
        $this->assertFalse(Cache::has('cctv.connection.cam1'));
        $this->getJson('/api/v1/cctv/cam1/media')->assertNotFound();
        $this->getJson('/api/v1/cctv/unknown/media')->assertNotFound();
    }

    public function test_staff_cctv_requires_a_verified_session_and_camera_permission(): void
    {
        $this->withToken(self::KEY)->getJson('/api/v1/staff/cctv')->assertUnauthorized();
        $this->get('/api/v1/staff/cctv/cam1/media', ['Accept' => 'application/vnd.apple.mpegurl'])->assertUnauthorized();

        $viewer = User::factory()->create(['role' => 'enforcement']);
        $this->actingAs($viewer)->getJson('/api/v1/staff/cctv')->assertUnauthorized();

        $manager = User::factory()->create(['role' => 'management']);
        $this->actingAs($manager)->withSession(['staff.verified_user' => $manager->id, 'staff.last_activity' => now()->timestamp])
            ->getJson('/api/v1/staff/cctv')->assertForbidden();
    }

    public function test_verified_staff_can_view_a_playlist_and_its_proxied_segments(): void
    {
        $viewer = User::factory()->create(['role' => 'enforcement']);
        $this->actingAs($viewer)->withSession(['staff.verified_user' => $viewer->id, 'staff.last_activity' => now()->timestamp]);
        $this->mock(DssSession::class, function ($mock): void {
            $mock->shouldReceive('streamUrl')->with('cam1')->once()->andReturn(self::SOURCE);
            $mock->shouldReceive('token')->andReturn('server-session');
        });
        Http::preventStrayRequests();
        Http::fake([
            self::SOURCE => Http::response("#EXTM3U\n#EXTINF:3,\nseg.ts?token=fixture-token\n"),
            'https://192.0.2.10:7096/live/cameraid/1000004%240/substream/seg.ts?token=fixture-token' => Http::response('video-bytes'),
        ]);

        $media = '/api/v1/staff/cctv/cam1/media';
        $connect = $this->postJson('/api/v1/staff/cctv/cam1/connect')->assertOk()
            ->assertJsonPath('data.source', $media)->assertDontSee('fixture-token');
        $cookieName = config('session.cookie');
        $cookie = $connect->getCookie($cookieName);
        $this->assertNotNull($cookie);
        $this->withCookie($cookieName, $cookie->getValue());

        $playlist = $this->get($media)->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertSee($media.'?resource=')->assertDontSee('fixture-token')->getContent();
        $segment = collect(explode("\n", $playlist))->first(fn (string $line): bool => str_starts_with($line, $media));
        $this->assertIsString($segment);
        $this->get($segment)->assertOk()->assertContent('video-bytes');
        $this->deleteJson('/api/v1/staff/cctv/cam1')->assertNotFound();
    }
}
