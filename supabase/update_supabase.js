/**
 * ====================================================================
 * ÉVANGILE CONNECT — SCRIPT DE SYNCHRONISATION AUTOMATIQUE SUPABASE
 * ====================================================================
 * Ce script applique toutes les migrations et met à jour automatiquement
 * les tables, les politiques de sécurité RLS multi-tenant et les vues
 * sur votre base de données Supabase.
 *
 * Utilisation :
 *   node supabase/update_supabase.js
 *   node supabase/update_supabase.js "votre_chaine_de_connexion_supabase"
 */

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const DEFAULT_PROJECT_REF = 'olsickdlwlsnbvlysuan';
const DEFAULT_PASSWORD = process.env.SUPABASE_DB_PASSWORD || 'Lebest2london2026@';

async function main() {
  console.log('====================================================');
  console.log('  Évangile Connect — Mise à jour Automatique Supabase');
  console.log('====================================================\n');

  let connectionString = process.argv[2] || process.env.SUPABASE_DB_URL;

  // Si aucune chaîne directe n'est fournie, on utilise l'URI de connexion Supabase
  if (!connectionString) {
    // Par défaut, essaie le pooler session / direct
    const poolerHost = process.env.SUPABASE_POOLER_HOST || `aws-0-eu-west-1.pooler.supabase.com`;
    connectionString = `postgresql://postgres.${DEFAULT_PROJECT_REF}:${encodeURIComponent(DEFAULT_PASSWORD)}@${poolerHost}:6543/postgres?sslmode=require`;
  }

  // Fichier SQL à appliquer
  const sqlFile = path.resolve(__dirname, 'activation_serveur.sql');
  if (!fs.existsSync(sqlFile)) {
    console.error(`❌ Fichier SQL introuvable : ${sqlFile}`);
    process.exit(1);
  }

  console.log(`📄 Chargement du script SQL : ${path.basename(sqlFile)}...`);
  const sqlContent = fs.readFileSync(sqlFile, 'utf8');

  console.log(`🔌 Connexion à la base de données Supabase...`);
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 20000,
  });

  try {
    await client.connect();
    console.log('✔ Connexion établie avec succès !');

    console.log('🚀 Application des migrations et politiques RLS...');
    const startTime = Date.now();
    await client.query(sqlContent);
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    console.log(`\n🎉 SUCCÈS ! Toutes les tables et règles RLS ont été mises à jour en ${duration}s.`);

    // Vérification des tables créées
    const checkRes = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name;
    `);

    console.log('\n📋 Tables actives dans public :');
    checkRes.rows.forEach(r => console.log(`   - ${r.table_name}`));

    await client.end();
    console.log('\n✔ Déconnexion propre. La base de données Supabase est 100% à jour.');
  } catch (err) {
    console.error('\n❌ Erreur de connexion ou d\'exécution :');
    console.error(err.message || err);

    console.log('\n💡 CONSEIL POUR CONNECTER VOTRE PROJET :');
    console.log('1. Rendez-vous sur votre dashboard Supabase :');
    console.log(`   https://supabase.com/dashboard/project/${DEFAULT_PROJECT_REF}/settings/database`);
    console.log('2. Dans la section "Connection string", copiez l\'URI sous l\'onglet "Connection pooler" (ou Direct).');
    console.log('3. Relancez le script avec cette URI :');
    console.log(`   node supabase/update_supabase.js "postgresql://postgres.${DEFAULT_PROJECT_REF}:${DEFAULT_PASSWORD}@...:6543/postgres"`);
    console.log('\nOU appliquez directement le fichier dans le SQL Editor :');
    console.log(`   https://supabase.com/dashboard/project/${DEFAULT_PROJECT_REF}/sql/new`);
    console.log('   (Copiez-collez le contenu de supabase/activation_serveur.sql et cliquez sur "Run")');

    try { await client.end(); } catch (_) {}
    process.exit(1);
  }
}

main();
