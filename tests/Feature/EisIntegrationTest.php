<?php

namespace Tests\Feature;

use App\Mail\EisLoginCode;
use App\Models\User;
use App\Services\EisClient;
use App\Services\EisSnapshot;
use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Sleep;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;

class EisIntegrationTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.eis.enabled' => true, 'services.eis.secret_key' => 'test-secret', 'mail.default' => 'smtp']);
    }

    public function test_sync_validates_and_encrypts_a_complete_snapshot(): void
    {
        $this->travelTo(now()->setDate(2026, 2, 15));
        Http::preventStrayRequests();
        Http::fake([
            EisClient::ENDPOINT.'/GetCompYearly' => Http::response([['JENISKMP' => 'TRAFIK', 'JABATAN' => 'Jabatan Ujian', 'BULAN' => '2', 'TAHUN' => '2026', 'JUMKMP' => 7, 'SECRET_EXTRA' => 'do-not-import']]),
            EisClient::ENDPOINT.'/GetPaidCompYearly' => fn (Request $request) => Http::response([['JENISKMP' => 'TRAFIK', 'JABATAN' => 'Jabatan Ujian', 'BULAN' => $request['searchvalue2'], 'TAHUN' => '2026', 'JUMBYRKMP' => 2, 'AMNBYRKMP' => 12.50]]),
        ]);

        $this->artisan('eis:sync 2026')->assertSuccessful();
        $snapshot = app(EisSnapshot::class)->read(2026);
        $this->assertSame(7, $snapshot['issued'][0]['count']);
        $this->assertSame('12.50', $snapshot['paid'][0]['amount']);
        $this->assertSame(2, $snapshot['paymentMonthsThrough']);
        $this->assertArrayNotHasKey('SECRET_EXTRA', $snapshot['issued'][0]);
        $this->assertStringNotContainsString('Jabatan Ujian', DB::table('eis_snapshots')->value('encrypted_payload'));
        Http::assertSentCount(3);
        Http::assertSent(fn (Request $request): bool => $request->method() === 'POST'
            && $request['councilid'] === 'MPK' && ! isset($request['majlisid'])
            && $request['secretkey'] === 'test-secret' && $request['searchtype'] === 'YEAR');
    }

    public function test_failed_refresh_preserves_the_previous_snapshot(): void
    {
        $this->travelTo(now()->setDate(2026, 1, 15));
        Sleep::fake();
        Http::preventStrayRequests();
        Http::fakeSequence(EisClient::ENDPOINT.'/*')->push([])->push([])->push([['errorstr' => 'INVALID SECRETKEY test-secret']]);
        $snapshots = app(EisSnapshot::class);
        $previous = $snapshots->sync(2026);

        $this->artisan('eis:sync 2026')->expectsOutputToContain('Previous snapshot retained')->assertFailed();
        $this->assertSame($previous, $snapshots->read(2026));
        Http::assertSentCount(3);
    }

    #[DataProvider('invalidResponses')]
    public function test_rejects_bad_upstream_responses_without_exposing_the_body(string $body): void
    {
        Http::preventStrayRequests();
        Http::fake([EisClient::ENDPOINT.'/GetCompYearly' => Http::response($body)]);
        $this->expectException(RuntimeException::class);
        app(EisClient::class)->fetch(2026);
    }

    public static function invalidResponses(): array
    {
        return [['<html>test-secret</html>'], ['{"unexpected":"test-secret"}'], ['[{"errorstr":"INVALID SECRETKEY test-secret"}]'], ['[{"JENISKMP":"TRAFIK","JABATAN":"Test","JUMKMP":-1,"BULAN":"13","TAHUN":"2026"}]']];
    }

    public function test_connection_failures_are_sanitized_and_retried(): void
    {
        Sleep::fake();
        Http::preventStrayRequests();
        Http::fake([EisClient::ENDPOINT.'/GetCompYearly' => Http::failedConnection()]);
        $this->expectExceptionMessage('EIS connection failed.');
        app(EisClient::class)->fetch(2026);
    }

    public function test_disabled_integration_does_not_send_credentials(): void
    {
        config(['services.eis.enabled' => false]);
        Http::preventStrayRequests();
        try {
            app(EisClient::class)->fetch(2026);
            $this->fail('Disabled integration sent a request.');
        } catch (RuntimeException $exception) {
            $this->assertSame('EIS integration is not configured.', $exception->getMessage());
        }
        Http::assertNothingSent();
    }

    public function test_overlapping_sync_is_refused(): void
    {
        Http::preventStrayRequests();
        $lock = Cache::lock('eis-sync-2026', 1800);
        $lock->get();
        try {
            $this->artisan('eis:sync 2026')->assertFailed();
            Http::assertNothingSent();
        } finally {
            $lock->release();
        }
    }

    public function test_an_interrupted_sync_blocks_the_next_ones_for_ten_minutes_at_most(): void
    {
        Http::preventStrayRequests();
        $free = [];
        Http::fake([EisClient::ENDPOINT.'/*' => function () use (&$free) {
            if ($free === []) {
                foreach ([9, 11] as $minutes) {
                    $this->travel($minutes)->minutes();
                    $lock = Cache::lock('eis-sync-2026', 60);
                    $free[$minutes] = $lock->get();
                    $lock->release();
                    $this->travelBack();
                }
            }

            return Http::response([]);
        }]);

        $this->artisan('eis:sync 2026');

        $this->assertSame([9 => false, 11 => true], $free);
        $event = collect(app(Schedule::class)->events())->first(fn (Event $event): bool => str_contains((string) $event->command, 'eis:sync'));
        $this->assertTrue($event->withoutOverlapping);
        $this->assertSame(10, $event->expiresAt);
    }

    public function test_guest_cannot_read_snapshots_even_with_a_demo_role(): void
    {
        $this->withHeaders(['X-Role' => 'enforcement'])->getJson('/api/v1/eis/dashboard')->assertUnauthorized();
    }

    public function test_management_and_enforcement_have_the_compound_permission(): void
    {
        foreach (['public', 'management', 'it', 'enforcement'] as $role) {
            $user = User::factory()->make(['role' => $role]);
            $this->assertSame(in_array($role, ['management', 'enforcement'], true), Gate::forUser($user)->allows('view-eis'));
        }
    }

    public function test_authenticated_non_enforcement_user_is_forbidden(): void
    {
        $user = User::factory()->create(['role' => 'it']);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp])
            ->getJson('/api/v1/eis/dashboard')->assertForbidden();
    }

    public function test_password_alone_cannot_read_the_snapshot(): void
    {
        $user = User::factory()->create(['role' => 'enforcement']);
        $this->actingAs($user)->getJson('/api/v1/eis/dashboard')->assertUnauthorized();
    }

    public function test_snapshot_reads_do_not_contact_the_provider_and_mark_old_data(): void
    {
        $this->travelTo(now()->setDate(2026, 1, 15));
        Http::preventStrayRequests();
        Http::fake([EisClient::ENDPOINT.'/*' => Http::response([])]);
        app(EisSnapshot::class)->sync(2026);
        $user = User::factory()->create(['role' => 'enforcement']);
        $this->travel(3)->hours();

        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp])
            ->getJson('/api/v1/eis/dashboard?year=2026')->assertOk()
            ->assertJsonPath('meta.freshness', 'stale')->assertJsonPath('meta.degraded', true)
            ->assertHeader('Cache-Control', 'no-store, private');
        Http::assertSentCount(2);
    }

    public function test_complete_mfa_flow_records_audit_and_logout_revokes_access(): void
    {
        Mail::fake();
        $user = User::factory()->create(['role' => 'enforcement']);
        $this->postJson('/api/v1/auth/session', ['email' => $user->email, 'password' => 'password'])
            ->assertOk()->assertJsonPath('data.mfaRequired', true);
        $this->assertGuest();
        $code = '';
        Mail::assertSent(EisLoginCode::class, function (EisLoginCode $mail) use (&$code, $user): bool {
            $code = $mail->code;

            return $mail->hasTo($user->email);
        });

        $this->postJson('/api/v1/auth/verify', ['code' => $code])->assertOk()->assertJsonPath('data.authorized', true);
        $this->assertAuthenticatedAs($user);
        $this->assertDatabaseHas('eis_auth_events', ['event' => 'login_success', 'user_id' => $user->id]);
        $this->postJson('/api/v1/auth/verify', ['code' => $code])->assertUnauthorized();
        $this->deleteJson('/api/v1/auth/session')->assertOk()->assertJsonPath('data.authorized', false);
        $this->getJson('/api/v1/eis/dashboard')->assertUnauthorized();
    }

    public function test_three_failed_attempts_lock_the_account_for_thirty_minutes(): void
    {
        $this->freezeTime();
        $user = User::factory()->create(['role' => 'enforcement']);
        $payload = ['email' => $user->email, 'password' => 'incorrect'];
        $this->postJson('/api/v1/auth/session', $payload)->assertUnprocessable();
        $this->postJson('/api/v1/auth/session', $payload)->assertUnprocessable();
        $this->postJson('/api/v1/auth/session', $payload)->assertTooManyRequests();
        $this->travel(29)->minutes();
        $this->postJson('/api/v1/auth/session', $payload)->assertTooManyRequests();
        $this->travel(2)->minutes();
        $this->postJson('/api/v1/auth/session', $payload)->assertUnprocessable();
        $this->assertDatabaseCount('eis_auth_events', 5);
    }

    public function test_fifteen_minutes_without_activity_expires_the_session(): void
    {
        $this->freezeTime();
        $user = User::factory()->create(['role' => 'enforcement']);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp - 900])
            ->getJson('/api/v1/eis/dashboard')->assertUnauthorized();
        $this->assertGuest();
    }

    public function test_inactive_accounts_cannot_request_an_otp(): void
    {
        Mail::fake();
        $user = User::factory()->create(['role' => 'enforcement', 'created_at' => now()->subMonths(7)]);
        $this->postJson('/api/v1/auth/session', ['email' => $user->email, 'password' => 'password'])->assertForbidden();
        Mail::assertNothingSent();
    }

    public function test_log_mailer_cannot_be_used_to_bypass_real_mfa(): void
    {
        Mail::fake();
        config(['mail.default' => 'log']);
        $user = User::factory()->create(['role' => 'enforcement']);
        $this->postJson('/api/v1/auth/session', ['email' => $user->email, 'password' => 'password'])->assertServiceUnavailable();
        $this->assertGuest();
        Mail::assertNothingSent();
    }

    public function test_role_is_not_mass_assignable(): void
    {
        $user = new User;
        $user->fill(['name' => 'Test', 'role' => 'enforcement']);
        $this->assertNull($user->role);
    }

    public function test_outbound_redirect_does_not_forward_the_secret(): void
    {
        Http::preventStrayRequests();
        Http::fake([EisClient::ENDPOINT.'/GetCompYearly' => Http::response('', 307, ['Location' => 'https://example.com/leak'])]);
        $this->expectExceptionMessage('EIS returned an unsuccessful response.');
        app(EisClient::class)->fetch(2026);
    }

    public function test_year_input_is_validated_before_reading_storage(): void
    {
        $user = User::factory()->create(['role' => 'enforcement']);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp])
            ->getJson('/api/v1/eis/dashboard?year=../../.env')->assertUnprocessable()->assertInvalid('year');
    }

    public function test_all_four_operations_use_the_live_contract_and_preserve_unknown_departments(): void
    {
        Http::preventStrayRequests();
        Http::fake([EisClient::ENDPOINT.'/*' => function (Request $request) {
            $paid = str_contains($request->url(), 'Paid');
            $row = ['JENISKMP' => 'TRAFIK', 'JABATAN' => null, 'BULAN' => '2', 'TAHUN' => '2026', $paid ? 'JUMBYRKMP' : 'JUMKMP' => 5];
            if ($paid) {
                $row['AMNBYRKMP'] = '125.50';
            }
            if (str_contains($request->url(), 'Detail')) {
                $row += ['AKTA' => 'ACT', 'PRGNAKTA' => 'Akta Ujian', 'KODSALAH' => 'A1'];
            }

            return Http::response([$row]);
        }]);
        $client = app(EisClient::class);
        foreach ([false, true] as $paid) {
            foreach ([false, true] as $details) {
                $result = $client->fetch(2026, paid: $paid, details: $details, month: $paid ? 2 : null);
                $this->assertSame('Tidak dinyatakan', $result[0]['department']);
                $this->assertSame($details, isset($result[0]['offence']));
            }
        }
        Http::assertSentCount(4);
        Http::assertSent(fn (Request $request): bool => str_ends_with($request->url(), '/GetPaidCompDetailYearly')
            && $request['searchtype2'] === 'MONTH' && $request['searchvalue2'] === '2');
    }

    public function test_expired_mfa_codes_cannot_authenticate(): void
    {
        $this->freezeTime();
        Mail::fake();
        $user = User::factory()->create(['role' => 'enforcement']);
        $this->postJson('/api/v1/auth/session', ['email' => $user->email, 'password' => 'password'])->assertOk();
        $code = '';
        Mail::assertSent(EisLoginCode::class, function (EisLoginCode $mail) use (&$code): bool {
            $code = $mail->code;

            return true;
        });
        $this->travel(5)->minutes();
        $this->postJson('/api/v1/auth/verify', ['code' => $code])->assertUnprocessable();
        $this->assertGuest();
    }

    public function test_missing_snapshot_returns_unavailable_without_a_provider_request(): void
    {
        Http::preventStrayRequests();
        $user = User::factory()->create(['role' => 'enforcement']);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp])
            ->getJson('/api/v1/eis/dashboard')->assertServiceUnavailable();
        Http::assertNothingSent();
    }

    public function test_main_staff_login_uses_the_database_role_and_unlocks_eis_without_another_login(): void
    {
        Mail::fake();
        Http::preventStrayRequests();
        Http::fake([EisClient::ENDPOINT.'/*' => Http::response([])]);
        app(EisSnapshot::class)->sync(2026);
        $user = User::factory()->create(['role' => 'enforcement']);
        $this->postJson('/api/v1/auth/session', ['email' => $user->email, 'password' => 'password', 'role' => 'it'])->assertOk();
        $code = '';
        Mail::assertSent(EisLoginCode::class, function (EisLoginCode $mail) use (&$code): bool {
            $code = $mail->code;

            return true;
        });
        $this->postJson('/api/v1/auth/verify', ['code' => $code])->assertOk()
            ->assertJsonPath('data.user.id', $user->id)->assertJsonPath('data.user.role', 'enforcement')
            ->assertJsonPath('data.permissions', ['view-eis']);
        $this->getJson('/api/v1/eis/dashboard')->assertOk();
        $this->getJson('/api/v1/eis/session')->assertNotFound();
    }

    public function test_other_staff_can_login_but_cannot_gain_eis_access_by_sending_a_role(): void
    {
        Mail::fake();
        $user = User::factory()->create(['role' => 'it']);
        $this->postJson('/api/v1/auth/session', ['email' => $user->email, 'password' => 'password', 'role' => 'enforcement'])->assertOk();
        $code = '';
        Mail::assertSent(EisLoginCode::class, function (EisLoginCode $mail) use (&$code): bool {
            $code = $mail->code;

            return true;
        });
        $this->postJson('/api/v1/auth/verify', ['code' => $code, 'role' => 'enforcement'])->assertOk()
            ->assertJsonPath('data.user.role', 'it')->assertJsonPath('data.permissions', ['view-skb']);
        $this->getJson('/api/v1/eis/dashboard')->assertForbidden();
        $user->forceFill(['role' => 'enforcement'])->save();
        Auth::forgetGuards();
        $this->getJson('/api/v1/auth/session')->assertJsonPath('data.user.role', 'enforcement')->assertJsonPath('data.permissions', ['view-eis']);
    }

    public function test_role_revocation_takes_effect_on_the_next_backend_request(): void
    {
        $user = User::factory()->create(['role' => 'enforcement']);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);
        $user->forceFill(['role' => 'it'])->save();
        $this->getJson('/api/v1/eis/dashboard')->assertForbidden();
        $this->getJson('/api/v1/auth/session')->assertJsonPath('data.permissions', ['view-skb']);
    }

    public function test_session_reads_do_not_consume_the_login_or_mfa_rate_limit(): void
    {
        Mail::fake();
        $user = User::factory()->create(['role' => 'management']);
        for ($attempt = 0; $attempt < 6; $attempt++) {
            $this->getJson('/api/v1/auth/session')->assertOk();
        }
        $this->postJson('/api/v1/auth/session', ['email' => $user->email, 'password' => 'password'])->assertOk();
        $code = '';
        Mail::assertSent(EisLoginCode::class, function (EisLoginCode $mail) use (&$code): bool {
            $code = $mail->code;

            return true;
        });
        $this->postJson('/api/v1/auth/verify', ['code' => $code])->assertOk()->assertJsonPath('data.authorized', true);
    }
}
