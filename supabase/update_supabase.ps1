# ====================================================================
# ÉVANGILE CONNECT — MISE À JOUR AUTOMATIQUE DE LA BASE SUPABASE
# ====================================================================

param (
    [string]$DbUrl = "",
    [string]$Password = "Lebest2london2026@",
    [string]$ProjectRef = "olsickdlwlsnbvlysuan"
)

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  Évangile Connect — Synchronisation Supabase             " -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan

if ($DbUrl -ne "") {
    Write-Host "Exécution de la synchronisation via l'URI fournie..." -ForegroundColor Green
    node supabase/update_supabase.js $DbUrl
    exit $LASTEXITCODE
}

Write-Host "Tentative de connexion avec le mot de passe configuré..." -ForegroundColor Cyan
$env:SUPABASE_DB_PASSWORD = $Password
node supabase/update_supabase.js

if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "==========================================================" -ForegroundColor Yellow
    Write-Host "  MÉTHODE ULTRA-RAPIDE EN 1 CLIC VIA LE SQL EDITOR        " -ForegroundColor Yellow
    Write-Host "==========================================================" -ForegroundColor Yellow
    Write-Host "1. Ouvrez l'éditeur SQL de votre projet Supabase :" -ForegroundColor White
    Write-Host "   https://supabase.com/dashboard/project/$ProjectRef/sql/new" -ForegroundColor Cyan
    Write-Host "2. Ouvrez le fichier local :" -ForegroundColor White
    Write-Host "   supabase/activation_serveur.sql" -ForegroundColor Green
    Write-Host "3. Copiez tout son contenu (Ctrl+A puis Ctrl+C)." -ForegroundColor White
    Write-Host "4. Collez dans le SQL Editor et cliquez sur 'Run'." -ForegroundColor White
    Write-Host "✔ Toutes les tables, RLS et données seront synchronisées !" -ForegroundColor Green
}
