<?php

namespace App\Http\Middleware;

use App\Support\SupabaseJwt;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Authentifie via le JWT Supabase (Bearer) émis par Supabase Auth. */
class AuthenticateSupabase
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();
        $claims = $token ? SupabaseJwt::verify(
            $token,
            (string) config('supabase.jwt_secret'),
            (string) config('supabase.jwt_audience'),
            (int) config('supabase.jwt_leeway'),
        ) : null;

        if (! $claims) {
            return response()->json(['message' => 'Non authentifié.'], 401);
        }

        $request->attributes->set('supabase_user_id', $claims['sub']);
        $request->attributes->set('supabase_claims', $claims);

        return $next($request);
    }
}
