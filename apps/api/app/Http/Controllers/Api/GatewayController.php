<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Support\CurrentChurch;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class GatewayController extends Controller
{
    public function health(): JsonResponse
    {
        return response()->json(['status' => 'ok', 'service' => 'evangile-connect-gateway']);
    }

    /** Identité issue du JWT Supabase + adhésions de l'utilisateur. */
    public function me(Request $request): JsonResponse
    {
        $userId = (string) $request->attributes->get('supabase_user_id');
        $memberships = DB::table('church_members as m')
            ->join('churches as c', 'c.id', '=', 'm.church_id')
            ->where('m.user_id', $userId)
            ->get(['c.id as church_id', 'c.name', 'm.role', 'm.status']);

        return response()->json([
            'user_id' => $userId,
            'email' => $request->attributes->get('supabase_claims')['email'] ?? null,
            'memberships' => $memberships,
        ]);
    }

    /** Membres de l'église active (réservé aux administrateurs). Filtre `church_id` explicite. */
    public function members(): JsonResponse
    {
        $churchId = app(CurrentChurch::class)->id();
        $rows = DB::table('church_members')
            ->where('church_id', $churchId)
            ->orderBy('created_at')
            ->limit(500)
            ->get(['id', 'user_id', 'role', 'status', 'created_at']);

        return response()->json(['data' => $rows]);
    }

    /** Annonces officielles de l'église active. Filtre `church_id` obligatoire. */
    public function announcements(): JsonResponse
    {
        $churchId = app(CurrentChurch::class)->id();
        $rows = DB::table('announcements')
            ->where('church_id', $churchId)
            ->orderByDesc('is_pinned')
            ->orderByDesc('published_at')
            ->limit(100)
            ->get();

        return response()->json(['data' => $rows]);
    }

    /** Feuilles de présence pour les campagnes/cultes de l'église. */
    public function attendance(Request $request): JsonResponse
    {
        $churchId = app(CurrentChurch::class)->id();
        $query = DB::table('attendance_records')->where('church_id', $churchId);

        if ($campaignId = $request->query('campaign_id')) {
            $query->where('campaign_id', $campaignId);
        }

        $rows = $query->orderByDesc('recorded_at')->limit(200)->get();

        return response()->json(['data' => $rows]);
    }

    /** Requêtes pastorales & demandes de prière confidentielles. */
    public function pastoralRequests(): JsonResponse
    {
        $churchId = app(CurrentChurch::class)->id();
        $rows = DB::table('person_messages')
            ->where('church_id', $churchId)
            ->where('direction', 'person')
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return response()->json(['data' => $rows]);
    }

    /** Journal d'audit d'intégrité et de consentement (RGPD). */
    public function auditLogs(): JsonResponse
    {
        $churchId = app(CurrentChurch::class)->id();
        $rows = DB::table('audit_logs')
            ->where('church_id', $churchId)
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return response()->json(['data' => $rows]);
    }
}
