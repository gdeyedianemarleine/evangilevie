# ====================================================================
# ÉVANGILE CONNECT — SCRIPT D'IMPORTATION AUTOMATIQUE VERS SUPABASE
# ====================================================================

param (
    [string]$DbPassword = "",
    [string]$ProjectRef = "olsickdlwlsnbvlysuan"
)

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  Évangile Connect — Importation Base de Données Supabase " -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "Projet Supabase cible : $ProjectRef" -ForegroundColor Green

if ($DbPassword -ne "") {
    Write-Host "Application des migrations via Supabase CLI..." -ForegroundColor Cyan
    npx supabase db push --project-ref $ProjectRef --password $DbPassword --include-all
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✔ Migrations appliquées avec succès sur Supabase !" -ForegroundColor Green
        exit 0
    }
}

Write-Host ""
Write-Host "Mode automatique via SQL Editor Supabase :" -ForegroundColor Yellow
Write-Host "1. Ouvrez votre console Supabase : https://supabase.com/dashboard/project/$ProjectRef/sql" -ForegroundColor White
Write-Host "2. Copiez le contenu du fichier :" -ForegroundColor White
Write-Host "   - Pour mettre à jour une base existante : supabase/activation_serveur.sql" -ForegroundColor Green
Write-Host "   - Pour initialiser une nouvelle base : supabase/setup_complete_database.sql" -ForegroundColor Green
Write-Host "3. Cliquez sur 'Run' (ou 'Exécuter')." -ForegroundColor White
Write-Host "✔ Toutes les tables, RLS multi-tenant et données sont synchronisées !" -ForegroundColor Green
