<?php

use App\Http\Controllers\Api\GatewayController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('health', [GatewayController::class, 'health']);

    Route::middleware(['supabase.auth', 'throttle:api'])->group(function () {
        Route::get('me', [GatewayController::class, 'me']);

        Route::prefix('churches/{church}')->middleware('church.tenant')->group(function () {
            // Accessible à tous les membres autorisés de l'église
            Route::get('announcements', [GatewayController::class, 'announcements']);
            Route::get('attendance', [GatewayController::class, 'attendance']);
            Route::get('pastoral-requests', [GatewayController::class, 'pastoralRequests']);

            // Réservé aux administrateurs de l'église
            Route::middleware('church.role:admin')->group(function () {
                Route::get('members', [GatewayController::class, 'members']);
                Route::get('audit-logs', [GatewayController::class, 'auditLogs']);
            });
        });
    });
});
