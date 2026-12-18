<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class DssSessionTest extends TestCase
{
    private const KEY = 'test-machine-key-with-at-least-32-characters';

    private const BASE = 'https://192.0.2.10';

    private const SOURCE = 'https://192.0.2.10:7096/live/cameraid/1000004%240/substream/2.m3u8?token=stream-fixture';

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'cctv.enabled' => true, 'cctv.api_key' => self::KEY, 'cctv.host' => '192.0.2.10',
            'cctv.base_url' => self::BASE, 'cctv.username' => 'fixture-user', 'cctv.password' => 'fixture-password',
        ]);
    }

    /** @return array{private: \OpenSSLAsymmetricKey, public: string} */
    private function keys(): array
    {
        $private = openssl_pkey_new([
            'config' => __DIR__.'/../Fixtures/dss-openssl.cnf',
            'private_key_type' => OPENSSL_KEYTYPE_RSA,
            'private_key_bits' => 2048,
        ]);
        $this->assertInstanceOf(\OpenSSLAsymmetricKey::class, $private);

        return ['private' => $private, 'public' => openssl_pkey_get_details($private)['key']];
    }

    public function test_automatic_connection_encrypts_keys_and_keeps_secrets_on_backend(): void
    {
        Http::preventStrayRequests();
        $keys = $this->keys();
        $signature = md5(md5('fixture-user:fixture-realm:'.md5(md5('fixture-user'.md5('fixture-password')))).':fixture-random');
        $auth = 0;
        Http::fake([
            self::BASE.'/brms/api/v1.0/accounts/authorize' => function ($request) use (&$auth, $keys, $signature) {
                $auth++;
                if ($auth === 1) {
                    return Http::response(['realm' => 'fixture-realm', 'randomKey' => 'fixture-random', 'publickey' => $keys['public']], 401);
                }
                $this->assertSame('fixture-user', $request['userName']);
                $this->assertSame($signature, $request['signature']);
                $this->assertTrue(openssl_private_decrypt(base64_decode($request['secretKey']), $key, $keys['private'], OPENSSL_PKCS1_PADDING));
                $this->assertTrue(openssl_private_decrypt(base64_decode($request['secretVector']), $vector, $keys['private'], OPENSSL_PKCS1_PADDING));
                $this->assertSame(32, strlen($key));
                $this->assertSame(16, strlen($vector));

                return Http::response(['token' => 'login-fixture', 'duration' => 30]);
            },
            self::BASE.'/brms/api/v1.1/video/live/channel/*' => Http::response(['code' => 1000, 'data' => ['streamUrl' => self::SOURCE]]),
        ]);

        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1/connect')->assertOk()
            ->assertJsonPath('data.source', '/api/v1/cctv/cam1/media')->assertDontSee('stream-fixture')->assertDontSee('login-fixture');
        $this->assertSame(2, $auth);
        Http::assertSent(fn ($request): bool => str_contains($request->url(), '/hls?') && $request->hasHeader('X-Subject-Token', 'login-fixture')
            && (string) $request['streamType'] === '3' && $request['protocol'] === 'https');
        Http::assertSentCount(3);
        $cached = Cache::get('dss.session.'.hash('sha256', self::BASE.'|fixture-user'));
        $this->assertStringNotContainsString('login-fixture', $cached['token']);
        $this->assertSame('login-fixture', Crypt::decryptString($cached['token']));
    }

    public function test_active_stream_requests_keep_the_session_alive_without_logging_in_again(): void
    {
        $this->freezeTime();
        $this->seedSession();
        Http::preventStrayRequests();
        Http::fake([
            self::BASE.'/brms/api/v1.0/accounts/keepalive' => Http::response(['code' => 1000]),
            self::SOURCE => fn () => Http::response("#EXTM3U\n#EXT-X-TARGETDURATION:3\n"),
        ]);
        $this->travel(21)->seconds();

        $this->withToken(self::KEY)->get('/api/v1/cctv/cam1/media')->assertOk();
        $this->get('/api/v1/cctv/cam1/media')->assertOk();
        Http::assertSentCount(3);
        Http::assertSent(fn ($request): bool => str_ends_with($request->url(), '/keepalive') && $request['token'] === 'login-fixture');
    }

    public function test_long_running_stream_refreshes_its_api_token(): void
    {
        $this->freezeTime();
        $this->seedSession();
        Http::preventStrayRequests();
        Http::fake([
            self::BASE.'/brms/api/v1.0/accounts/updateToken' => Http::response(['code' => 1000, 'data' => ['token' => 'updated-login']]),
            self::SOURCE => Http::response("#EXTM3U\n"),
        ]);
        $this->travel(1201)->seconds();

        $this->withToken(self::KEY)->get('/api/v1/cctv/cam1/media')->assertOk();
        $cached = Cache::get('dss.session.'.hash('sha256', self::BASE.'|fixture-user'));
        $this->assertSame('updated-login', Crypt::decryptString($cached['token']));
        Http::assertSentCount(2);
    }

    public function test_expired_session_reauthenticates_once_before_requesting_a_new_stream(): void
    {
        $this->freezeTime();
        $this->seedSession();
        $keys = $this->keys();
        Http::preventStrayRequests();
        Http::fake([
            self::BASE.'/brms/api/v1.0/accounts/keepalive' => Http::response(['code' => 7000]),
            self::BASE.'/brms/api/v1.0/accounts/authorize' => Http::sequence()
                ->push(['realm' => 'realm', 'randomKey' => 'random', 'publickey' => $keys['public']], 401)
                ->push(['code' => 1000, 'data' => ['token' => 'new-login']]),
            self::BASE.'/brms/api/v1.1/video/live/channel/*' => Http::response(['code' => 1000, 'data' => ['streamUrl' => self::SOURCE]]),
        ]);
        $this->travel(21)->seconds();

        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1/connect')->assertOk();
        Http::assertSentCount(4);
        Http::assertSent(fn ($request): bool => str_contains($request->url(), '/hls?') && $request->hasHeader('X-Subject-Token', 'new-login'));
    }

    public function test_channel_permission_failure_does_not_repeat_password_authentication(): void
    {
        $this->seedSession();
        Http::preventStrayRequests();
        Http::fake([self::BASE.'/brms/api/v1.1/video/live/channel/*' => Http::response(['code' => 1103])]);

        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1/connect')->assertStatus(502)->assertSee('Semak akses channel');
        Http::assertSentCount(1);
    }

    public function test_missing_credentials_and_incomplete_challenges_stop_before_credential_submission(): void
    {
        Http::preventStrayRequests();
        config(['cctv.username' => null]);
        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1/connect')->assertStatus(503);
        Http::assertNothingSent();
        config(['cctv.username' => 'fixture-user']);
        Http::fake([self::BASE.'/brms/api/v1.0/accounts/authorize' => Http::response(['realm' => 'missing-key'], 401)]);

        $this->postJson('/api/v1/cctv/cam1/connect')->assertStatus(502)->assertSee('Cabaran login DSS tidak lengkap');
        Http::assertSentCount(1);
    }

    public function test_connection_failure_reports_error_and_a_later_attempt_can_recover(): void
    {
        Http::preventStrayRequests();
        $keys = $this->keys();
        $attempts = 0;
        $failedConnection = Http::failedConnection();
        Http::fake([
            self::BASE.'/brms/api/v1.0/accounts/authorize' => function ($request) use (&$attempts, $failedConnection, $keys) {
                $attempts++;
                if ($attempts === 1) {
                    return $failedConnection($request);
                }

                return $attempts === 2
                    ? Http::response(['realm' => 'realm', 'randomKey' => 'random', 'publickey' => $keys['public']], 401)
                    : Http::response(['code' => 1000, 'data' => ['token' => 'recovered-login']]);
            },
            self::BASE.'/brms/api/v1.1/video/live/channel/*' => Http::response(['code' => 1000, 'data' => ['streamUrl' => self::SOURCE]]),
        ]);

        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1/connect')->assertStatus(502)
            ->assertJsonPath('message', 'Sambungan API DSS gagal. Semak rangkaian dan sijil HTTPS pada backend.');

        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1/connect')->assertOk()
            ->assertJsonPath('data.source', '/api/v1/cctv/cam1/media');
    }

    public function test_camera_specific_stream_selection_is_used_without_changing_other_cameras(): void
    {
        $this->seedSession();
        config(['cctv.cameras.cam1.stream_type' => 2]);
        Http::preventStrayRequests();
        Http::fake([self::BASE.'/brms/api/v1.1/video/live/channel/*' => fn ($request) => Http::response([
            'code' => 1000, 'data' => ['streamUrl' => str_contains($request->url(), '/1000004$1$0$1/')
                ? str_replace('%240/', '%241/', self::SOURCE) : self::SOURCE],
        ])]);

        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam1/connect')->assertOk();
        $this->withToken(self::KEY)->postJson('/api/v1/cctv/cam2/connect')->assertOk();

        Http::assertSent(fn ($request): bool => str_contains($request->url(), '/1000004$1$0$0/hls?') && (string) $request['streamType'] === '2');
        Http::assertSent(fn ($request): bool => str_contains($request->url(), '/1000004$1$0$1/hls?') && (string) $request['streamType'] === '3');
    }

    private function seedSession(): void
    {
        Cache::put('dss.session.'.hash('sha256', self::BASE.'|fixture-user'), [
            'token' => Crypt::encryptString('login-fixture'), 'touched' => now()->timestamp, 'refreshed' => now()->timestamp,
        ], 1800);
        Cache::put('cctv.connection.cam1', ['url' => Crypt::encryptString(self::SOURCE), 'nonce' => 'fixture-nonce', 'automatic' => true], 7200);

    }
}
