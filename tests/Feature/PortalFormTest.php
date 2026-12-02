<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class PortalFormTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_only_verified_staff_can_read_workbook_links(): void
    {
        config(['services.smart_city' => ['workbook' => 'https://example.test/file', 'folder' => 'https://example.test/folder']]);
        config(['services.portal_forms.smart-city' => 'https://example.test/form']);
        $url = '/api/v1/portal-forms/smart-city';
        $this->getJson($url)->assertUnauthorized();
        $user = User::factory()->create(['role' => 'management']);
        $this->actingAs($user)->getJson($url)->assertUnauthorized();
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);
        $this->getJson($url)->assertOk()->assertJsonPath('data.workbook', true);
        $this->getJson($url)->assertJsonPath('data.form', 'https://example.test/form');
        $this->getJson('/api/v1/portal-forms/parking-warta')->assertOk()->assertJsonPath('data.form', null)->assertJsonMissingPath('data.workbook');
    }

    public function test_opening_smart_city_requires_reauthentication_for_every_request(): void
    {
        config(['services.smart_city.workbook' => 'https://example.test/file']);
        $user = User::factory()->create(['role' => 'management', 'password' => bcrypt('correct-password')]);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);
        $url = '/api/v1/portal-forms/smart-city/open';
        $this->postJson($url, ['email' => $user->email, 'password' => 'incorrect', 'portal' => 'workbook'])->assertUnprocessable();
        $this->postJson($url, ['email' => 'other@example.test', 'password' => 'correct-password', 'portal' => 'workbook'])->assertUnprocessable();
        $this->postJson($url, ['email' => $user->email, 'password' => 'correct-password', 'portal' => 'workbook'])->assertOk()->assertJsonPath('url', 'https://example.test/file');
        $this->postJson($url, ['email' => $user->email, 'password' => 'incorrect', 'portal' => 'workbook'])->assertUnprocessable();
    }
}
