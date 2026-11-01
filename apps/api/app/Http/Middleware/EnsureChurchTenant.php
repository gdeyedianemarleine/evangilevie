<?php

namespace App\Http\Middleware;

use App\Support\CurrentChurch;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Résout le tenant depuis `/churches/{church}` à partir des tables Supabase
 * existantes (`church_members`, `churches`, `saas_super_admins`). Exige une
 * adhésion ACTIVE ; 404 (jamais 403) pour ne pas révéler une autre église.
 * Le tenant n'est jamais lu depuis le corps de la requête.
 */
class EnsureChurchTenant
{
    public function __construct(private CurrentChurch $current) {}

    public function handle(Request $request, Closure $next): Response
    {
        $userId = (string) $request->attributes->get('supabase_user_id');
        $churchId = (string) $request->route('church');

        if (! preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $churchId)) {
            abort(404);
        }

        $church = DB::table('churches')->where('id', $churchId)->first(['id', 'is_active']);
        if (! $church) {
            abort(404);
        }

        $isSuper = DB::table('saas_super_admins')
            ->where('user_id', $userId)->where('is_active', true)->exists();
        if ($isSuper) {
            $this->current->set($churchId, 'super_admin');

            return $next($request);
        }

        $member = DB::table('church_members')
            ->where('church_id', $churchId)->where('user_id', $userId)->where('status', 'active')
            ->first(['role']);

        if (! $member || ! $church->is_active) {
            abort(404);
        }

        $this->current->set($churchId, $member->role);

        return $next($request);
    }
}
