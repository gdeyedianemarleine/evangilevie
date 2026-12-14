// Copie uniquement la configuration publique vers les deux clients.
import { writeFileSync, existsSync } from 'node:fs';
const url = new URL(process.env.VITE_SUPABASE_URL?.trim() || process.env.EXPO_PUBLIC_SUPABASE_URL?.trim());
const key = (process.env.VITE_SUPABASE_ANON_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '').trim();
if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
  throw new Error('URL Supabase HTTPS attendue.');
}
if (!/^sb_publishable_[\w-]+$/.test(key)) {
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) throw new Error('Clé publique Supabase attendue.');
  const claims = JSON.parse(Buffer.from(key.split('.')[1], 'base64url'));
  if (claims.role !== 'anon' || (url.hostname.endsWith('.supabase.co') && claims.ref !== url.hostname.split('.')[0])) {
    throw new Error('Clé non publique ou projet différent.');
  }
}
for (const [app, prefix] of [['mobile', 'EXPO_PUBLIC'], ['admin-web', 'VITE']]) {
  const file = new URL(`../apps/${app}/.env.local`, import.meta.url);
  if (existsSync(file)) { console.log(`${app} · fichier existant conservé`); continue; }
  writeFileSync(file, `${prefix}_SUPABASE_URL=${url.origin}\n${prefix}_SUPABASE_ANON_KEY=${key}\n`, {flag:'wx', mode:0o600});
  console.log(`${app} · configuration publique créée`);
}
