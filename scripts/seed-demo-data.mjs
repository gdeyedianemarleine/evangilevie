#!/usr/bin/env node
// ====================================================================
// ÉVANGILE CONNECT — SCRIPT DE SEED / INITIALISATION DES DONNÉES DÉMO
// Utilise l'API REST Supabase via `fetch` natif (Node 18+).
// ====================================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Lecture des variables d'environnement depuis apps/admin-web/.env ou racine
function loadEnv() {
  const envPaths = [
    path.join(rootDir, 'apps', 'admin-web', '.env'),
    path.join(rootDir, 'apps', 'mobile', '.env'),
    path.join(rootDir, '.env'),
  ];
  const env = {};
  for (const envPath of envPaths) {
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const [k, ...v] = trimmed.split('=');
        if (k && !env[k.trim()]) env[k.trim()] = v.join('=').trim().replace(/^["']|["']$/g, '');
      }
    }
  }
  return env;
}

const env = loadEnv();
const SUPABASE_URL = process.env.SUPABASE_URL || env.VITE_SUPABASE_URL || env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

console.log('--- ÉVANGILE CONNECT : SEED INITIALISATION ---');
console.log(`Supabase URL : ${SUPABASE_URL || '(Non configurée)'}`);

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.warn('⚠️  Variables SUPABASE_URL ou SUPABASE_ANON_KEY manquantes dans l\'environnement.');
  console.log('Pour initialiser manuellement une base de données, appliquez le fichier :');
  console.log('-> supabase/activation_serveur.sql directement dans le SQL Editor de Supabase.');
  process.exit(0);
}

async function verifyConnection() {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/churches?select=id,name&limit=1`, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
    });
    if (res.ok) {
      const data = await res.json();
      console.log('✅ Connexion Supabase REST validée avec succès.');
      console.log(`Églises existantes trouvées : ${data.length}`);
    } else {
      console.log(`ℹ️ Réponse Supabase (${res.status} ${res.statusText}) : le schéma requiert l'exécution de supabase/activation_serveur.sql`);
    }
  } catch (err) {
    console.warn('⚠️ Impossible de joindre Supabase REST :', err.message);
  }
}

verifyConnection();
