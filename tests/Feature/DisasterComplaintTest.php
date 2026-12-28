<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class DisasterComplaintTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function signIn(string $role = 'enforcement'): User
    {
        $user = User::factory()->create(['role' => $role]);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);

        return $user;
    }

    /** @return array<string, mixed> */
    private function complaint(array $overrides = []): array
    {
        return [
            'category' => 'flood', 'occurred_at' => '2026-12-01T07:30',
            'location' => 'Taman Sri Muda', 'description' => 'Air naik ke paras lutut.', ...$overrides,
        ];
    }

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow(Carbon::parse('2026-12-28 10:00', 'Asia/Kuala_Lumpur'));
    }

    #[DataProvider('permittedRoles')]
    public function test_a_complaint_is_encrypted_and_attributed_to_the_signed_in_officer(string $role): void
    {
        $user = $this->signIn($role);

        $response = $this->postJson('/api/v1/disaster-complaints', $this->complaint([
            'severity' => 'high', 'victims' => 12, 'complainant_name' => 'Pengadu Ujian', 'complainant_phone' => '012-345 6789', 'user_id' => 999,
        ]))->assertCreated();

        $row = DB::table('disaster_complaints')->sole();
        $response->assertJsonPath('data.reference', sprintf('BCN-%06d', $row->id));
        $this->assertSame($user->id, $row->user_id);
        $this->assertSame('high', $row->severity);
        $this->assertStringStartsWith('2026-11-30 23:30:00', $row->occurred_at);
        $payload = json_decode(Crypt::decryptString($row->encrypted_payload), true);
        $this->assertSame('Pengadu Ujian', $payload['complainant_name']);
        $this->assertSame('Taman Sri Muda', $payload['location']);
        $this->assertArrayNotHasKey('user_id', $payload);
    }

    public static function permittedRoles(): array
    {
        return [['enforcement'], ['it']];
    }

    public function test_optional_details_can_be_left_blank(): void
    {
        $this->signIn();
        $this->postJson('/api/v1/disaster-complaints', $this->complaint([
            'severity' => '', 'victims' => '', 'assistance' => '', 'complainant_name' => '', 'complainant_phone' => '', 'notes' => '',
        ]))->assertCreated();
        $this->assertDatabaseHas('disaster_complaints', ['category' => 'flood', 'severity' => null]);
    }

    public function test_saved_complaints_are_listed_newest_first_in_pages(): void
    {
        $user = $this->signIn();
        foreach (range(1, 11) as $number) {
            $this->postJson('/api/v1/disaster-complaints', $this->complaint(['location' => "Lokasi {$number}"]))->assertCreated();
        }

        $this->getJson('/api/v1/disaster-complaints')->assertOk()->assertJsonCount(10, 'data')
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('data.0.location', 'Lokasi 11')->assertJsonPath('data.0.author', $user->name)
            ->assertJsonPath('data.0.occurred_at', '2026-11-30T23:30:00Z')->assertJsonPath('data.0.created_at', '2026-12-28T02:00:00Z')
            ->assertJsonPath('meta.hasMore', true)->assertJsonMissingPath('data.0.encrypted_payload');
        $this->getJson('/api/v1/disaster-complaints?page=2')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.location', 'Lokasi 1')->assertJsonPath('meta.hasMore', false);
    }

    #[DataProvider('invalidComplaints')]
    public function test_invalid_complaints_are_rejected(string $field, mixed $value): void
    {
        $this->signIn();
        $this->postJson('/api/v1/disaster-complaints', $this->complaint([$field => $value]))
            ->assertUnprocessable()->assertJsonValidationErrors($field);
        $this->assertDatabaseCount('disaster_complaints', 0);
    }

    public static function invalidComplaints(): array
    {
        return [
            ['category', 'unknown'], ['severity', 'unknown'], ['occurred_at', '2026-12-28T10:01'], ['occurred_at', ''],
            ['location', ''], ['description', ''], ['victims', -1], ['complainant_phone', 'bukan nombor'],
        ];
    }

    public function test_other_roles_and_unverified_sessions_cannot_read_or_submit(): void
    {
        $this->getJson('/api/v1/disaster-complaints')->assertUnauthorized();
        $this->postJson('/api/v1/disaster-complaints', $this->complaint())->assertUnauthorized();
        $this->signIn('management');
        $this->getJson('/api/v1/disaster-complaints')->assertForbidden();
        $this->postJson('/api/v1/disaster-complaints', $this->complaint())->assertForbidden();
        $this->flushSession();
        $this->actingAs(User::factory()->create(['role' => 'enforcement']));
        $this->getJson('/api/v1/disaster-complaints')->assertUnauthorized();
        $this->postJson('/api/v1/disaster-complaints', $this->complaint())->assertUnauthorized();
        $this->assertDatabaseCount('disaster_complaints', 0);
    }
}
