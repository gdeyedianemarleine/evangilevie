<?php

namespace App\Http\Middleware;

use App\Support\CurrentChurch;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Restreint une route aux rôles d'église indiqués (super_admin toujours admis). */
class EnsureChurchRole
{
    public function __construct(private CurrentChurch $current) {}

    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $role = $this->current->role();
        if ($role !== 'super_admin' && ! in_array($role, $roles, true)) {
            abort(403, 'Action réservée aux responsables autorisés.');
        }

        return $next($request);
    }
}
