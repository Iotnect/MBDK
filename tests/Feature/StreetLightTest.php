<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use OpenSSLAsymmetricKey;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class StreetLightTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const HOST = 'https://lighting.example.test';

    private const ENDPOINT = '/api/v1/dashboard/street-lights';

    private OpenSSLAsymmetricKey $vendorKey;

    private function signIn(): void
    {
        $user = User::factory()->create(['role' => 'enforcement']);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);
    }

    private function configureVendor(): void
    {
        $configuration = tempnam(sys_get_temp_dir(), 'ssl');
        file_put_contents($configuration, "[req]\ndistinguished_name=dn\n[dn]\n");
        $key = openssl_pkey_new(['private_key_bits' => 2048, 'config' => $configuration]);
        unlink($configuration);
        $this->assertInstanceOf(OpenSSLAsymmetricKey::class, $key);
        $this->vendorKey = $key;
        config(['services.sb_lighting' => [
            'base_url' => self::HOST,
            'username' => 'mbdk-reader',
            'password' => 'vendor-password',
            'project_id' => 'project-1',
            'public_key' => preg_replace('/-----[^-]+-----|\s+/', '', openssl_pkey_get_details($key)['key']),
        ]]);
    }

    /** @return array<string, mixed> */
    private function ok(mixed $data): array
    {
        return ['code' => 200, 'type' => true, 'message' => 'ok', 'data' => $data];
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function fakeVendor(array $overrides = []): void
    {
        Http::preventStrayRequests();
        Http::fake([
            self::HOST.'/api/login' => Http::response($this->ok('vendor-token')),
            self::HOST.'/api/v1.0/device/countTheDeviceNumberOfStates/project-1' => Http::response($this->ok([
                'dcLcu' => ['lcuTotal' => 7, 'lcuEnableTotal' => 6, 'lcuOnlineTotal' => 2, 'lcuOfflineTotal' => 5],
                'lamp' => ['lampTotal' => 3, 'lightingTotal' => 2],
            ])),
            self::HOST.'/api/v1.0/lcuActor/mapPageList' => fn (Request $request) => Http::response($this->ok(match ($request['current']) {
                1 => ['total' => 8, 'records' => [
                    ['deviceId' => 'a', 'num' => 1, 'deviceStatus' => 1, 'networkStatus' => 1, 'ls' => 1],
                    ['Device Id' => 'b', 'Num' => 1, 'Device Status' => '1', 'Network Status' => '1', 'ls' => 1],
                    ['deviceId' => 'b', 'num' => 2, 'deviceStatus' => 1, 'networkStatus' => 1, 'ls' => 2],
                    ['deviceId' => 'c', 'num' => 1, 'deviceStatus' => 1, 'networkStatus' => 0, 'ls' => 2],
                ]],
                default => ['total' => 8, 'records' => [
                    ['deviceId' => 'd', 'num' => 1, 'deviceStatus' => 1, 'networkStatus' => 0, 'ls' => 2],
                    ['deviceId' => 'e', 'num' => 1, 'deviceStatus' => 1, 'networkStatus' => 0, 'ls' => 4],
                    ['deviceId' => 'f', 'num' => 1, 'deviceStatus' => 1, 'networkStatus' => 0, 'ls' => 3],
                    ['deviceId' => 'g', 'num' => 1, 'deviceStatus' => 5, 'networkStatus' => 0, 'ls' => 2],
                ]],
            })),
            ...$overrides,
        ]);
    }

    public function test_guest_cannot_read_street_lights(): void
    {
        $this->configureVendor();
        $this->fakeVendor();

        $this->getJson(self::ENDPOINT)->assertUnauthorized();

        Http::assertNothingSent();
    }

    public function test_unconfigured_vendor_is_reported_without_an_outbound_request(): void
    {
        $this->signIn();
        $this->configureVendor();
        config(['services.sb_lighting.base_url' => null]);
        $this->fakeVendor();

        $this->getJson(self::ENDPOINT)->assertServiceUnavailable()->assertJsonPath('code', 'not_configured');

        Http::assertNothingSent();
    }

    public function test_overview_combines_every_page_and_reuses_cache(): void
    {
        $this->signIn();
        $this->configureVendor();
        $this->fakeVendor();

        $this->getJson(self::ENDPOINT)->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertDontSee('vendor-token')
            ->assertJsonPath('data', [
                'total' => 7, 'enabled' => 6, 'inactive' => 1, 'online' => 2, 'offline' => 4, 'onlineRate' => 33.3,
                'lighting' => ['total' => 3, 'lit' => 2, 'rate' => 66.7],
                'onlineControllers' => ['single' => 1, 'dual' => 1],
                'offlineControllers' => ['off' => 2, 'unknown' => 1, 'other' => 1],
            ]);
        $this->getJson(self::ENDPOINT)->assertOk();

        Http::assertSentCount(4);
        Http::assertSent(function (Request $request): bool {
            return $request->url() === self::HOST.'/api/login'
                && openssl_private_decrypt(base64_decode($request['password']), $password, $this->vendorKey)
                && $password === 'vendor-password';
        });
        Http::assertSent(fn (Request $request): bool => str_ends_with($request->url(), 'mapPageList')
            && $request->hasHeader('authorization', 'vendor-token') && $request->hasHeader('projectId', 'project-1'));
        Http::assertNotSent(fn (Request $request): bool => str_contains(strtolower($request->url()), 'control'));
    }

    public function test_token_is_read_from_the_response_header_when_the_body_has_none(): void
    {
        $this->signIn();
        $this->configureVendor();
        $this->fakeVendor([self::HOST.'/api/login' => Http::response($this->ok(null), 200, ['authorization' => 'header-token'])]);

        $this->getJson(self::ENDPOINT)->assertOk();

        Http::assertSent(fn (Request $request): bool => $request->hasHeader('authorization', 'header-token'));
    }

    public function test_breakdowns_are_null_when_a_page_fails(): void
    {
        $this->signIn();
        $this->configureVendor();
        $this->fakeVendor([
            self::HOST.'/api/v1.0/lcuActor/mapPageList' => fn (Request $request) => $request['current'] === 1
                ? Http::response($this->ok(['total' => 2, 'records' => [['deviceId' => 'a', 'ls' => 1]]]))
                : Http::response('private service error', 500),
        ]);

        $this->getJson(self::ENDPOINT)->assertOk()
            ->assertJsonPath('data.onlineControllers', null)
            ->assertJsonPath('data.offlineControllers', null)
            ->assertJsonPath('data.online', 2);
    }

    /** @param  array<string, mixed>  $state */
    #[TestWith([['deviceStatus' => 1]])]
    #[TestWith([['deviceStatus' => 1, 'networkStatus' => null]])]
    #[TestWith([['deviceStatus' => 1, 'networkStatus' => 7]])]
    #[TestWith([['networkStatus' => 0]])]
    #[TestWith([['deviceStatus' => 'aktif', 'networkStatus' => 0]])]
    #[TestWith([['deviceStatus' => 1, 'networkStatus' => 1]])]
    public function test_breakdowns_are_null_when_controller_states_are_unusable_or_disagree_with_the_totals(array $state): void
    {
        $this->signIn();
        $this->configureVendor();
        $this->fakeVendor([
            ...$this->controllerCounts(online: 0),
            self::HOST.'/api/v1.0/lcuActor/mapPageList' => Http::response($this->ok(['total' => 1, 'records' => [['deviceId' => 'a', 'ls' => 2, ...$state]]])),
        ]);

        $this->getJson(self::ENDPOINT)->assertOk()
            ->assertJsonPath('data.offline', 1)
            ->assertJsonPath('data.onlineControllers', null)
            ->assertJsonPath('data.offlineControllers', null);
    }

    public function test_a_repeated_row_is_not_counted_as_a_second_lamp(): void
    {
        $this->signIn();
        $this->configureVendor();
        $lamp = ['deviceId' => 'a', 'num' => 1, 'deviceStatus' => 1, 'networkStatus' => 1, 'ls' => 1];
        $this->fakeVendor([
            ...$this->controllerCounts(online: 1),
            self::HOST.'/api/v1.0/lcuActor/mapPageList' => Http::response($this->ok(['total' => 1, 'records' => [$lamp, $lamp]])),
        ]);

        $this->getJson(self::ENDPOINT)->assertOk()
            ->assertJsonPath('data.onlineControllers', ['single' => 1, 'dual' => 0]);
    }

    /** @return array<string, mixed> */
    private function controllerCounts(int $online): array
    {
        return [self::HOST.'/api/v1.0/device/countTheDeviceNumberOfStates/project-1' => Http::response($this->ok([
            'dcLcu' => ['lcuTotal' => 1, 'lcuEnableTotal' => 1, 'lcuOnlineTotal' => $online],
            'lamp' => ['lampTotal' => $online, 'lightingTotal' => 0],
        ]))];
    }

    public function test_missing_counts_are_reported_as_a_source_failure(): void
    {
        $this->signIn();
        $this->configureVendor();
        $this->fakeVendor([self::HOST.'/api/v1.0/device/countTheDeviceNumberOfStates/project-1' => Http::response($this->ok(['lamp' => ['lampTotal' => 3]]))]);

        $this->getJson(self::ENDPOINT)->assertStatus(502);
    }

    public function test_breakdowns_are_null_when_the_total_changes_between_pages(): void
    {
        $this->signIn();
        $this->configureVendor();
        $this->fakeVendor([
            self::HOST.'/api/v1.0/lcuActor/mapPageList' => fn (Request $request) => Http::response($this->ok($request['current'] === 1
                ? ['total' => 2, 'records' => [['deviceId' => 'a', 'ls' => 1]]]
                : ['total' => 3, 'records' => [['deviceId' => 'b', 'ls' => 1]]])),
        ]);

        $this->getJson(self::ENDPOINT)->assertOk()
            ->assertJsonPath('data.offlineControllers', null)
            ->assertJsonPath('data.total', 7);
    }

    public function test_rejected_login_is_not_retried_until_the_cooldown_ends(): void
    {
        $this->freezeTime();
        $this->signIn();
        $this->configureVendor();
        $this->fakeVendor([self::HOST.'/api/login' => Http::response(['type' => false, 'message' => 'private vendor message', 'data' => null])]);

        $this->getJson(self::ENDPOINT)->assertStatus(502)->assertDontSee('private vendor message');
        $this->getJson(self::ENDPOINT)->assertStatus(502);
        Http::assertSentCount(1);

        $this->travel(61)->seconds();
        $this->getJson(self::ENDPOINT)->assertStatus(502);
        Http::assertSentCount(2);
    }
}
