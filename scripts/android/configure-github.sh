#!/usr/bin/env bash
# À exécuter depuis un poste de confiance avec les droits Actions du projet.
set -euo pipefail
cd "$(dirname "$0")/../.."
repo=gdeyedianemarleine/evangilevie
gh api "repos/$repo/actions/secrets/public-key" --silent
test -s "${KEYSTORE:?}"
test -s "${KEYSTORE_PASSWORD_FILE:?}"
node scripts/configure-supabase.mjs
node --env-file=apps/mobile/.env.local -p 'process.env.EXPO_PUBLIC_SUPABASE_URL.trim()' | gh variable set EXPO_PUBLIC_SUPABASE_URL --repo "$repo"
node --env-file=apps/mobile/.env.local -p 'process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY.trim()' | gh secret set EXPO_PUBLIC_SUPABASE_ANON_KEY --repo "$repo"
base64 < "$KEYSTORE" | tr -d '\n' | gh secret set ANDROID_KEYSTORE_BASE64 --repo "$repo"
gh secret set ANDROID_KEYSTORE_PASSWORD --repo "$repo" < "$KEYSTORE_PASSWORD_FILE"
