<?php

namespace Tests\Feature;

use App\Support\SupabaseJwt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * Isolation multi-église sur le schéma Supabase existant (reproduit en SQLite
 * pour les tests : mêmes noms de tables/colonnes que supabase/migrations).
 */
class TenantIsolationTest extends TestCase
{
    private const SECRET = 'test-secret-test-secret-test-secret';

    private const A = '11111111-1111-4111-8111-111111111111';

    private const B = '22222222-2222-4222-8222-222222222222';

    private const ADMIN_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

    private const MEMBER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-bbbbbbbbbbbb';

    private const ADMIN_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

    private const SUPER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

    protected function setUp(): void
    {
        parent::setUp();
        config(['supabase.jwt_secret' => self::SECRET]);

        Schema::create('churches', function ($t) {
            $t->string('id')->primary();
            $t->string('name');
            $t->boolean('is_active')->default(true);
        });
        Schema::create('church_members', function ($t) {
            $t->string('id')->primary();
            $t->string('church_id');
            $t->string('user_id');
            $t->string('role');
            $t->string('status')->default('active');
            $t->timestamp('created_at')->nullable();
        });
        Schema::create('saas_super_admins', function ($t) {
            $t->string('id')->primary();
            $t->string('user_id');
            $t->boolean('is_active')->default(true);
        });
        Schema::create('announcements', function ($t) {
            $t->string('id')->primary();
            $t->string('church_id');
            $t->string('title');
            $t->text('body');
            $t->boolean('is_pinned')->default(false);
            $t->string('audience')->default('church');
            $t->timestamp('published_at')->nullable();
        });
        Schema::create('attendance_records', function ($t) {
            $t->string('id')->primary();
            $t->string('church_id');
            $t->string('campaign_id');
            $t->string('user_id');
            $t->string('status')->default('present');
            $t->timestamp('recorded_at')->nullable();
        });
        Schema::create('person_messages', function ($t) {
            $t->string('id')->primary();
            $t->string('church_id');
            $t->string('direction')->default('person');
            $t->string('title');
            $t->text('body');
            $t->timestamp('created_at')->nullable();
        });
        Schema::create('audit_logs', function ($t) {
            $t->string('id')->primary();
            $t->string('church_id');
            $t->string('action');
            $t->timestamp('created_at')->nullable();
        });

        DB::table('churches')->insert([
            ['id' => self::A, 'name' => 'Église A', 'is_active' => true],
            ['id' => self::B, 'name' => 'Église B', 'is_active' => true],
        ]);
        DB::table('church_members')->insert([
            ['id' => '1', 'church_id' => self::A, 'user_id' => self::ADMIN_A, 'role' => 'admin', 'status' => 'active'],
            ['id' => '2', 'church_id' => self::A, 'user_id' => self::MEMBER_A, 'role' => 'member', 'status' => 'active'],
            ['id' => '3', 'church_id' => self::B, 'user_id' => self::ADMIN_B, 'role' => 'admin', 'status' => 'active'],
        ]);
        DB::table('saas_super_admins')->insert(['id' => 's', 'user_id' => self::SUPER, 'is_active' => true]);

        DB::table('announcements')->insert([
            ['id' => 'ann-a', 'church_id' => self::A, 'title' => 'Annonce Église A', 'body' => 'Corps A', 'is_pinned' => true, 'audience' => 'church', 'published_at' => now()],
            ['id' => 'ann-b', 'church_id' => self::B, 'title' => 'Annonce Église B', 'body' => 'Corps B', 'is_pinned' => false, 'audience' => 'church', 'published_at' => now()],
        ]);

        DB::table('attendance_records')->insert([
            ['id' => 'att-a', 'church_id' => self::A, 'campaign_id' => 'cmp-1', 'user_id' => self::MEMBER_A, 'status' => 'present', 'recorded_at' => now()],
            ['id' => 'att-b', 'church_id' => self::B, 'campaign_id' => 'cmp-2', 'user_id' => self::ADMIN_B, 'status' => 'present', 'recorded_at' => now()],
        ]);
    }

    private function token(string $sub, array $override = []): string
    {
        return SupabaseJwt::encode(array_merge([
            'sub' => $sub, 'aud' => 'authenticated', 'exp' => time() + 600, 'email' => "$sub@test.dev",
        ], $override), self::SECRET);
    }

    private function as(string $sub): static
    {
        return $this->withHeader('Authorization', 'Bearer '.$this->token($sub));
    }

    public function test_health_is_public(): void
    {
        $this->getJson('/api/v1/health')->assertOk()->assertJson(['status' => 'ok']);
    }

    public function test_requires_valid_jwt(): void
    {
        $this->getJson('/api/v1/me')->assertStatus(401);
        $this->withHeader('Authorization', 'Bearer garbage')->getJson('/api/v1/me')->assertStatus(401);
        $this->withHeader('Authorization', 'Bearer '.$this->token(self::ADMIN_A, ['exp' => time() - 3600]))
            ->getJson('/api/v1/me')->assertStatus(401);
        $forged = SupabaseJwt::encode(['sub' => self::ADMIN_A, 'aud' => 'authenticated', 'exp' => time() + 600], 'wrong-secret');
        $this->withHeader('Authorization', "Bearer $forged")->getJson('/api/v1/me')->assertStatus(401);
    }

    public function test_alg_none_is_rejected(): void
    {
        $b = fn ($v) => rtrim(strtr(base64_encode($v), '+/', '-_'), '=');
        $t = $b('{"alg":"none"}').'.'.$b(json_encode(['sub' => self::ADMIN_A, 'aud' => 'authenticated', 'exp' => time() + 600])).'.';
        $this->withHeader('Authorization', "Bearer $t")->getJson('/api/v1/me')->assertStatus(401);
    }

    public function test_admin_lists_only_own_church_members(): void
    {
        $res = $this->as(self::ADMIN_A)->getJson('/api/v1/churches/'.self::A.'/members')->assertOk();
        $ids = collect($res->json('data'))->pluck('user_id')->all();
        $this->assertEqualsCanonicalizing([self::ADMIN_A, self::MEMBER_A], $ids);
    }

    public function test_admin_of_a_cannot_access_church_b(): void
    {
        $this->as(self::ADMIN_A)->getJson('/api/v1/churches/'.self::B.'/members')->assertNotFound();
    }

    public function test_member_cannot_list_members(): void
    {
        $this->as(self::MEMBER_A)->getJson('/api/v1/churches/'.self::A.'/members')->assertForbidden();
    }

    public function test_member_can_list_own_church_announcements_only(): void
    {
        $res = $this->as(self::MEMBER_A)->getJson('/api/v1/churches/'.self::A.'/announcements')->assertOk();
        $titles = collect($res->json('data'))->pluck('title')->all();
        $this->assertContains('Annonce Église A', $titles);
        $this->assertNotContains('Annonce Église B', $titles);

        // Tentative d'accès à l'église B = 404
        $this->as(self::MEMBER_A)->getJson('/api/v1/churches/'.self::B.'/announcements')->assertNotFound();
    }

    public function test_member_can_view_own_church_attendance(): void
    {
        $res = $this->as(self::MEMBER_A)->getJson('/api/v1/churches/'.self::A.'/attendance')->assertOk();
        $ids = collect($res->json('data'))->pluck('id')->all();
        $this->assertContains('att-a', $ids);
        $this->assertNotContains('att-b', $ids);
    }

    public function test_pending_or_suspended_member_gets_404(): void
    {
        DB::table('church_members')->where('user_id', self::ADMIN_A)->update(['status' => 'suspended']);
        $this->as(self::ADMIN_A)->getJson('/api/v1/churches/'.self::A.'/members')->assertNotFound();
    }

    public function test_inactive_church_is_hidden_from_members(): void
    {
        DB::table('churches')->where('id', self::A)->update(['is_active' => false]);
        $this->as(self::ADMIN_A)->getJson('/api/v1/churches/'.self::A.'/members')->assertNotFound();
    }

    public function test_super_admin_can_access_any_church(): void
    {
        $this->as(self::SUPER)->getJson('/api/v1/churches/'.self::B.'/members')->assertOk();
    }

    public function test_malformed_church_id_is_404(): void
    {
        $this->as(self::ADMIN_A)->getJson("/api/v1/churches/1' OR '1'='1/members")->assertNotFound();
    }

    public function test_me_returns_only_own_memberships(): void
    {
        $res = $this->as(self::ADMIN_B)->getJson('/api/v1/me')->assertOk();
        $this->assertSame([self::B], collect($res->json('memberships'))->pluck('church_id')->all());
    }
}
