<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\SmartCityCatalog;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class SmartCityCatalogTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const string CATALOG = '/api/v1/smart-city/catalog';

    private const string UPDATE = '/api/v1/smart-city/indicators/';

    public function test_public_catalog_imports_all_indicators_with_editable_unconfirmed_provisional_domains(): void
    {
        $response = $this->getJson(self::CATALOG.'?year=2025')->assertOk()
            ->assertJsonCount(7, 'data.domains')->assertJsonCount(85, 'data.indicators')
            ->assertJsonCount(144, 'data.initiatives')->assertJsonPath('meta.live', true)
            ->assertJsonPath('data.indicators.0.initiative_codes', ['1', '2', '5', '11', '37'])
            ->assertJsonPath('data.initiatives.36.domain', 'community')
            ->assertJsonMissingPath('data.initiatives.0.user_id')
            ->assertJsonMissingPath('data.indicators.0.source_links');

        foreach ($response->json('data.indicators') as $indicator) {
            $this->assertArrayHasKey($indicator['domain'], config('executive_indicators.smart-city.domains'));
            $this->assertFalse($indicator['domain_confirmed']);
            $this->assertNotEmpty($indicator['domain_mapping_note']);
        }
        $this->assertSame([
            'governance' => 9, 'economy' => 4, 'community' => 8, 'living' => 13,
            'mobility' => 16, 'environment' => 30, 'digital-infrastructure' => 5,
        ], array_replace(array_fill_keys(array_keys(config('executive_indicators.smart-city.domains')), 0), array_count_values(array_column($response->json('data.indicators'), 'domain'))));
        $this->assertDatabaseCount('smart_city_initiatives', 0);
    }

    public function test_ties_and_indicators_without_linked_initiatives_explain_their_provisional_domain(): void
    {
        $response = $this->getJson(self::CATALOG)->assertOk()
            ->assertJsonPath('data.indicators.1.domain', 'governance')
            ->assertJsonPath('data.indicators.4.domain', 'living')
            ->assertJsonPath('data.indicators.18.domain', 'digital-infrastructure')
            ->assertJsonPath('data.indicators.44.domain', 'digital-infrastructure');
        $this->assertStringContainsString('seri', $response->json('data.indicators.1.domain_mapping_note'));
        foreach ([69, 72, 80, 81, 82] as $code) {
            $response->assertJsonPath('data.indicators.'.($code - 1).'.domain', 'environment')
                ->assertJsonPath('data.indicators.'.($code - 1).'.initiative_codes', []);
            $this->assertStringContainsString('Tiada inisiatif dirujuk', $response->json('data.indicators.'.($code - 1).'.domain_mapping_note'));
        }
    }

    public function test_provisional_migration_preserves_confirmed_manual_and_explicitly_cleared_domains(): void
    {
        $migration = require database_path('migrations/2026_12_23_032821_add_provisional_domains_to_smart_city_indicator_catalog.php');
        $migration->down();
        DB::table('smart_city_indicator_catalog')->where('code', 1)->update(['domain' => 'community', 'domain_confirmed' => true]);
        DB::table('smart_city_indicator_catalog')->where('code', 2)->update(['domain' => null, 'updated_at' => now()]);
        DB::table('smart_city_indicator_catalog')->where('code', 3)->update(['domain' => 'living', 'updated_at' => now()]);
        $migration->up();

        $this->assertDatabaseHas('smart_city_indicator_catalog', ['code' => 1, 'domain' => 'community', 'domain_confirmed' => true]);
        $this->assertDatabaseHas('smart_city_indicator_catalog', ['code' => 2, 'domain' => null, 'domain_mapping_note' => null]);
        $this->assertDatabaseHas('smart_city_indicator_catalog', ['code' => 3, 'domain' => 'living', 'domain_confirmed' => false]);
        $this->assertDatabaseHas('smart_city_indicator_catalog', ['code' => 4, 'domain' => 'governance', 'domain_confirmed' => false]);
    }

    public function test_staff_can_replace_the_provisional_domain_and_note_or_clear_the_mapping(): void
    {
        $this->signIn();
        $this->putJson(self::UPDATE.'1', array_replace($this->mapping(), [
            'domain' => 'community', 'domain_mapping_note' => 'Semakan dalaman; menunggu JPB.',
        ]))->assertOk()->assertJsonPath('data.domain', 'community')
            ->assertJsonPath('data.domain_confirmed', false)
            ->assertJsonPath('data.domain_mapping_note', 'Semakan dalaman; menunggu JPB.');
        $this->assertDatabaseHas('smart_city_indicator_catalog', ['code' => 1, 'domain' => 'community']);

        $this->putJson(self::UPDATE.'1', array_replace($this->mapping(), ['domain' => null]))->assertOk()
            ->assertJsonPath('data.domain', null)->assertJsonPath('data.domain_mapping_note', null);
    }

    public function test_import_preserves_unresolved_references_notes_and_url_ownership(): void
    {
        $response = $this->getJson(self::CATALOG)->assertOk()
            ->assertJsonPath('data.indicators.37.unresolved_codes', ['433'])
            ->assertJsonPath('data.indicators.7.link_notes', 'Smart parking MBDK')
            ->assertJsonPath('data.indicators.1.links.0.url', 'https://osc3plus.kpkt.gov.my/staff/login')
            ->assertJsonPath('data.indicators.1.links.0.initiative_code', '4')
            ->assertJsonPath('data.indicators.1.links.0.staff_only', true)
            ->assertJsonPath('data.indicators.2.links.0.initiative_code', null)
            ->assertJsonPath('data.indicators.37.links.0.url', 'https://maps.google.com/maps');

        $this->assertContains('SM9', $response->json('data.indicators.7.initiative_codes'));
        $this->assertContains('SM9', $response->json('data.indicators.40.initiative_codes'));
        $this->assertSame(49, array_sum(array_map(static fn (array $indicator): int => count($indicator['links']), $response->json('data.indicators'))));
    }

    public function test_staff_can_save_a_provisional_domain_cross_domain_initiatives_and_a_link_owner(): void
    {
        $this->signIn();
        $payload = $this->mapping();
        $this->putJson(self::UPDATE.'1', $payload)->assertOk()
            ->assertJsonPath('data.domain', 'governance')->assertJsonPath('data.domain_confirmed', false)
            ->assertJsonPath('data.links.0.initiative_code', '37');

        $this->assertDatabaseHas('smart_city_indicator_catalog', ['code' => 1, 'domain' => 'governance', 'domain_confirmed' => false]);
        $this->getJson(self::CATALOG)->assertOk()->assertJsonPath('data.indicators.0.initiative_codes', ['1', '37'])
            ->assertJsonPath('data.initiatives.36.domain', 'community');
        $this->putJson(self::UPDATE.'1', array_replace($payload, ['domain_confirmed' => true]))->assertOk()
            ->assertJsonPath('data.domain_confirmed', true);
        $this->putJson(self::UPDATE.'1', array_replace($payload, ['domain' => null, 'domain_confirmed' => true]))->assertOk()
            ->assertJsonPath('data.domain', null)->assertJsonPath('data.domain_confirmed', false);
    }

    public function test_mapping_edits_do_not_replace_source_text_or_unrelated_indicators(): void
    {
        $this->signIn();
        $source = DB::table('smart_city_indicator_catalog')->where('code', 2)->value('source_links');
        $unrelated = (array) DB::table('smart_city_indicator_catalog')->where('code', 3)->first();
        $this->putJson(self::UPDATE.'2', $this->mapping() + ['source_links' => 'overwrite', 'name' => 'overwrite'])->assertOk();
        $this->assertSame($source, DB::table('smart_city_indicator_catalog')->where('code', 2)->value('source_links'));
        $this->assertSame($unrelated, (array) DB::table('smart_city_indicator_catalog')->where('code', 3)->first());
    }

    public function test_annual_key_in_updates_public_status_for_the_selected_year_and_shared_mapping(): void
    {
        $this->signIn();
        $this->putJson('/api/v1/executive-indicators/smart-city', [
            'year' => 2025, 'code' => '1', 'name' => 'Perkhidmatan digital E2E', 'domain' => 'governance',
            'status' => 'completed', 'agency' => 'JTM', 'indicator_codes' => [1],
        ])->assertOk();

        $this->getJson(self::CATALOG.'?year=2025')->assertOk()
            ->assertJsonPath('data.initiatives.0.status', 'completed')
            ->assertJsonPath('data.initiatives.0.agency', 'JTM')
            ->assertJsonPath('data.initiatives.0.indicator_codes', [1]);
        $this->getJson(self::CATALOG.'?year=2024')->assertOk()->assertJsonPath('data.initiatives.0.status', null);

        $this->putJson(self::UPDATE.'2', array_replace($this->mapping(), ['initiative_codes' => ['1'], 'links' => []]))->assertOk();
        $this->getJson('/api/v1/executive-indicators/smart-city?year=2025')->assertOk()
            ->assertJsonPath('data.0.indicator_codes', [1, 2]);
    }

    public function test_removing_an_initiative_from_an_indicator_keeps_its_url_as_an_unassigned_reference(): void
    {
        $this->signIn();
        $this->putJson(self::UPDATE.'1', $this->mapping())->assertOk();
        $this->putJson('/api/v1/executive-indicators/smart-city', [
            'year' => 2025, 'code' => '37', 'name' => 'Platform interaksi digital', 'domain' => 'community',
            'status' => 'planned', 'indicator_codes' => [],
        ])->assertOk();
        $this->getJson(self::CATALOG)->assertOk()
            ->assertJsonPath('data.indicators.0.initiative_codes', ['1'])
            ->assertJsonPath('data.indicators.0.links.0.initiative_code', null);
    }

    public function test_catalog_writes_require_an_authorized_verified_staff_session(): void
    {
        $this->putJson(self::UPDATE.'1', $this->mapping())->assertUnauthorized();
        $this->actingAs(User::factory()->create(['role' => 'it']));
        $this->putJson(self::UPDATE.'1', $this->mapping())->assertUnauthorized();
        $this->signIn('public');
        $this->putJson(self::UPDATE.'1', $this->mapping())->assertForbidden();
        $this->assertDatabaseHas('smart_city_indicator_catalog', ['code' => 1, 'domain' => 'governance']);
    }

    public function test_public_details_give_every_indicator_a_summary_and_flag_source_conflicts(): void
    {
        $response = $this->getJson(self::CATALOG)->assertOk()
            ->assertJsonPath('data.indicators.10.name', 'Open Data City Service')
            ->assertJsonPath('data.initiatives.1.name', 'Membangunkan perkhidmatan digital PBT');
        $indicators = $response->json('data.indicators');
        $this->assertCount(85, array_filter(array_column($indicators, 'summary')));
        $this->assertCount(85, array_unique(array_column($indicators, 'name')));
        $this->assertSame([18, 19, 38, 51, 62, 76], array_column(array_filter($indicators, static fn (array $indicator): bool => $indicator['review_note'] !== null), 'code'));
        $this->assertSame(['55', '71', '99', 'SG6', 'SL19', 'SM9'], array_column(array_filter($response->json('data.initiatives'), static fn (array $initiative): bool => $initiative['review_note'] !== null), 'code'));
        foreach ($indicators as $indicator) {
            foreach ($indicator['links'] as $link) {
                $this->assertStringNotContainsString('utm_source', $link['url']);
                $this->assertContains($link['initiative_code'], [null, ...$indicator['initiative_codes']]);
            }
        }
    }

    public function test_public_details_migration_keeps_links_and_names_edited_by_staff(): void
    {
        $migration = require database_path('migrations/2026_12_24_025736_add_public_details_to_smart_city_catalog.php');
        $migration->down();
        $links = json_encode([['label' => 'Pilihan staf', 'url' => 'https://example.test/', 'initiative_code' => null]]);
        DB::table('smart_city_indicator_catalog')->where('code', 2)->update(['links' => $links, 'updated_at' => now()]);
        DB::table('smart_city_initiative_catalog')->where('code', '2')->update(['name' => 'Nama staf']);
        $this->assertDatabaseHas('smart_city_indicator_catalog', ['code' => 14, 'name' => 'Smart Energy Meter']);
        $migration->up();

        $this->getJson(self::CATALOG)->assertOk()
            ->assertJsonPath('data.indicators.1.links.0.label', 'Pilihan staf')
            ->assertJsonPath('data.indicators.2.links.0.label', 'iPay MBDK')
            ->assertJsonPath('data.initiatives.1.name', 'Nama staf');
    }

    public function test_published_snapshot_matches_the_imported_catalog(): void
    {
        $this->assertSame(
            json_decode(json_encode(app(SmartCityCatalog::class)->snapshot()), true),
            json_decode(file_get_contents(base_path('frontend/public/smart-city-catalog.json')), true),
            'Run php artisan smart-city:export-snapshot against a freshly migrated catalog.',
        );
    }

    public function test_staff_can_confirm_and_reopen_several_indicators_without_changing_their_mapping(): void
    {
        $this->signIn();
        $before = $this->getJson(self::CATALOG)->json('data.indicators.0');
        $this->patchJson(self::UPDATE.'confirmation', ['codes' => [1, 4], 'confirmed' => true])->assertOk()
            ->assertJsonCount(2, 'data')->assertJsonPath('data.0.domain_confirmed', true)
            ->assertJsonPath('data.0.initiative_codes', $before['initiative_codes'])
            ->assertJsonPath('data.0.domain_mapping_note', $before['domain_mapping_note']);
        $this->assertSame(2, DB::table('smart_city_indicator_catalog')->where('domain_confirmed', true)->count());
        $this->patchJson(self::UPDATE.'confirmation', ['codes' => [1], 'confirmed' => false])->assertOk()
            ->assertJsonPath('data.0.domain_confirmed', false);
        $this->assertDatabaseHas('smart_city_indicator_catalog', ['code' => 4, 'domain_confirmed' => true]);
    }

    public function test_confirmation_rejects_unmapped_unknown_or_unauthorized_requests(): void
    {
        $path = self::UPDATE.'confirmation';
        $this->patchJson($path, ['codes' => [1], 'confirmed' => true])->assertUnauthorized();
        $this->signIn('public');
        $this->patchJson($path, ['codes' => [1], 'confirmed' => true])->assertForbidden();
        $this->signIn();
        DB::table('smart_city_indicator_catalog')->where('code', 2)->update(['domain' => null]);
        $this->patchJson($path, ['codes' => [1, 2], 'confirmed' => true])->assertUnprocessable()->assertJsonValidationErrors('codes.1');
        $this->patchJson($path, ['codes' => [86], 'confirmed' => true])->assertUnprocessable()->assertJsonValidationErrors('codes.0');
        $this->patchJson($path, ['codes' => [], 'confirmed' => true])->assertUnprocessable()->assertJsonValidationErrors('codes');
        $this->assertSame(0, DB::table('smart_city_indicator_catalog')->where('domain_confirmed', true)->count());
    }

    public function test_changing_an_initiative_relationship_reopens_the_jpb_confirmation(): void
    {
        $this->signIn();
        $this->patchJson(self::UPDATE.'confirmation', ['codes' => [1, 4], 'confirmed' => true])->assertOk();
        $this->putJson('/api/v1/executive-indicators/smart-city', [
            'year' => 2025, 'code' => '37', 'name' => 'Platform interaksi digital', 'domain' => 'community',
            'status' => 'planned', 'indicator_codes' => [],
        ])->assertOk();
        $this->assertDatabaseHas('smart_city_indicator_catalog', ['code' => 1, 'domain_confirmed' => false]);
        $this->assertDatabaseHas('smart_city_indicator_catalog', ['code' => 4, 'domain_confirmed' => true]);
        $this->getJson(self::CATALOG)->assertOk()->assertJsonPath('meta.status_years', [2025]);
    }

    #[DataProvider('invalidMappings')]
    public function test_invalid_catalog_changes_are_rejected(array $changes, string $field): void
    {
        $this->signIn();
        $this->putJson(self::UPDATE.'1', array_replace($this->mapping(), $changes))
            ->assertUnprocessable()->assertJsonValidationErrors($field);
        $this->assertDatabaseHas('smart_city_indicator_catalog', ['code' => 1, 'domain' => 'governance']);
    }

    public static function invalidMappings(): array
    {
        return [
            'unknown domain' => [['domain' => 'invented'], 'domain'],
            'unknown initiative' => [['initiative_codes' => ['433']], 'initiative_codes.0'],
            'duplicate initiative' => [['initiative_codes' => ['1', '1']], 'initiative_codes.1'],
            'script link' => [['links' => [['label' => 'Bad', 'url' => 'javascript:alert(1)', 'initiative_code' => null]]], 'links.0.url'],
            'data link' => [['links' => [['label' => 'Bad', 'url' => 'data:text/html,test', 'initiative_code' => null]]], 'links.0.url'],
            'unrelated link owner' => [['links' => [['label' => 'Portal', 'url' => 'https://example.test/', 'initiative_code' => '2']]], 'links.0.initiative_code'],
            'non boolean confirmation' => [['domain_confirmed' => 'yes'], 'domain_confirmed'],
        ];
    }

    public function test_nonexistent_indicators_and_invalid_years_are_rejected(): void
    {
        $this->getJson(self::CATALOG.'?year=1999')->assertUnprocessable()->assertJsonValidationErrors('year');
        $this->getJson(self::CATALOG.'?year=9999')->assertUnprocessable()->assertJsonValidationErrors('year');
        $this->signIn();
        $this->putJson(self::UPDATE.'86', $this->mapping())->assertNotFound();
    }

    /** @return array<string, mixed> */
    private function mapping(): array
    {
        return [
            'domain' => 'governance', 'domain_confirmed' => false, 'initiative_codes' => ['1', '37'],
            'unresolved_codes' => [], 'link_notes' => null,
            'links' => [['label' => 'Portal MBDK', 'url' => 'https://www.mbdk.gov.my/', 'initiative_code' => '37']],
        ];
    }

    private function signIn(string $role = 'management'): void
    {
        $user = User::factory()->create(['role' => $role]);
        $this->actingAs($user)->withSession(['staff.verified_user' => $user->id, 'staff.last_activity' => now()->timestamp]);
    }
}
