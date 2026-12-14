"""Déploiement ciblé de la version Android 1.1.0 avec Supabase CLI 3.6."""
import argparse, json, os, shutil, subprocess, re
from pathlib import Path
from urllib import request, error

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
REF = "olsickdlwlsnbvlysuan"
API = "https://api.supabase.com/v1/projects/" + REF
FILES = sorted((ROOT / "supabase/migrations").glob("20261214*.sql"))
OLD = (HERE / 'versions.txt').read_text().split()
NEW = [f"2026121400000{i}" for i in range(1, 10)]
if len(OLD)!=16 or not all(x.isdigit() for x in OLD) or [p.name[:14] for p in FILES]!=NEW:
    raise SystemExit("Fichiers incomplets.")
HISTORY = 'supabase_migrations.schema_migrations'
READ = f"select version from {HISTORY} order by version"
ADMIN = "select 1 from public.saas_super_admins where is_active and role='super_admin' limit 1"
GUARD = f"""
IF (SELECT array_agg(version::text ORDER BY version) FROM {HISTORY})
   IS DISTINCT FROM (ARRAY[{','.join(repr(x) for x in OLD+NEW)}]::text[])[1:(SELECT count(*)::int FROM {HISTORY})]
   OR (SELECT count(*) FROM {HISTORY}) < 16 THEN
   RAISE EXCEPTION 'Historique inattendu';
END IF;
IF NOT EXISTS ({ADMIN}) THEN RAISE EXCEPTION 'Administrateur actif absent'; END IF;
"""
VERIFY = """
IF (SELECT count(*) FROM public.quiz_bank) <> 1189
 OR to_regprocedure('public.quiz_play(text,text,integer,integer)') IS NULL
 OR to_regprocedure('public.media_page(text,bigint)') IS NULL
 OR NOT has_function_privilege('authenticated','public.quiz_play(text,text,integer,integer)','execute')
 OR NOT has_function_privilege('authenticated','public.media_page(text,bigint)','execute')
 OR NOT has_function_privilege('authenticated','public.prayer_wall(bigint,text)','execute')
 OR has_function_privilege('authenticated','public.publish_prayer(uuid,text,text)','execute')
 OR has_table_privilege('authenticated','public.community_media','insert')
 OR has_table_privilege('authenticated','public.quiz_bank','select')
 OR has_table_privilege('anon','public.community_prayers','select')
 THEN RAISE EXCEPTION 'Échec des contrôles de la version 1.1'; END IF;
"""

def plan(legacy=False):
    history = 'evangile_deploy.versions' if legacy else HISTORY
    guard = (HERE/'legacy.sql').read_text() if legacy else GUARD
    chunks = ["DO $activation$ BEGIN", "PERFORM pg_advisory_xact_lock(24121409);", guard]
    for path in FILES:
        version, name = path.stem.split('_', 1)
        sql = path.read_text(encoding='utf-8')
        if not name.replace('_', '').isalnum() or '$activation$' in sql or '$migration$' in sql:
            raise ValueError(path.name)
        chunks.append(f"IF NOT EXISTS (SELECT FROM {history} WHERE version='{version}') THEN")
        chunks.append("EXECUTE $migration$"+sql+"$migration$;")
        chunks.append(f"INSERT INTO {history}(version,name) VALUES ('{version}','{name}'); END IF;")
    return '\n'.join(chunks + [VERIFY, "END $activation$;"])

class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

def api(endpoint, sql=None, read_only=True):
    token = os.environ.get('SUPABASE_ACCESS_TOKEN')
    if not token:
        raise SystemExit('SUPABASE_ACCESS_TOKEN absent. Aucun changement distant.')
    data = None if sql is None else json.dumps({'query': sql, 'read_only': read_only},ensure_ascii=False).encode()
    req = request.Request(API + endpoint,data,headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'})
    try:
        with request.build_opener(NoRedirect).open(req,timeout=100) as res:
            return json.loads(res.read() or '[]')
    except error.HTTPError as exc:
        # Ne jamais journaliser la réponse brute, qui peut contenir une requête ou des données.
        raw = exc.read(8192).decode(errors='ignore')
        reason = re.search(r'ERROR:\s+([A-Z0-9]{5}):\s+([a-zA-Z_ ."]{4,92})', raw)
        detail = ' '.join(reason.groups()) if reason else ''
        raise SystemExit(f"API Supabase {endpoint} HTTP {exc.code}. {detail}") from None
    except (OSError, ValueError):
        raise SystemExit("Réponse non confirmée. Vérifier la connexion et relancer en mode diagnostic.") from None

def check_gateway():
    # Une réponse 401 confirme seulement que la passerelle réclame une clé publique.
    req = request.Request(f"https://{REF}.supabase.co/auth/v1/settings")
    public_key = os.getenv("EXPO_PUBLIC_SUPABASE_ANON_KEY", "").strip()
    if public_key:
        req.add_header("apikey", public_key)
    try:
        with request.build_opener(NoRedirect).open(req, timeout=20) as response:
            payload = json.load(response)
            if not isinstance(payload.get("external"), dict):
                raise SystemExit("Réponse Auth inattendue.")
            print("Paramètres Supabase Auth accessibles.")
            return "auth"
    except error.HTTPError as exc:
        if exc.code == 401 and not public_key:
            print("Passerelle Supabase joignable. Clé publique requise pour vérifier Auth.")
            return "gateway"
        raise SystemExit(f"Accès à Supabase Auth refusé (HTTP {exc.code}).") from None
    except (OSError, ValueError):
        raise SystemExit("Connexion à Supabase Auth non confirmée.") from None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--appliquer', action='store_true')
    parser.add_argument('--connexion', action='store_true')
    args = parser.parse_args()
    if args.connexion:
        if args.appliquer:
            parser.error('Choisir une seule opération.')
        status = check_gateway()
        if os.environ.get('GITHUB_OUTPUT'):
            with open(os.environ['GITHUB_OUTPUT'], 'a') as output:
                print('status='+status, file=output)
        return
    legacy = not api('/database/query', "select to_regclass('supabase_migrations.schema_migrations') as history")[0]['history']
    if legacy:
        from inspect_schema import check_schema, LEDGER
        actual = check_schema(api, ADMIN)
        if actual and actual != NEW:
            raise SystemExit('Historique de déploiement incompatible.')
        read = f'select version from {LEDGER} order by version'
        target = NEW
    else:
        actual = [r['version'] for r in api('/database/query', READ)]
        if len(actual)<16 or actual != (OLD+NEW)[:len(actual)]:
            raise SystemExit('Historique distant incompatible. Aucun script historique ne sera exécuté.')
        if not api('/database/query',ADMIN):
            raise SystemExit('Aucun administrateur de plateforme actif.')
        read, target = READ, OLD+NEW
    print(f'::notice::Schéma vérifié, {len(target)-len(actual)} migrations en attente.')
    if not any(row.get('name')=='OPENAI_API_KEY' for row in api('/secrets')):
        if not legacy:
            raise SystemExit('Définir OPENAI_API_KEY dans les secrets des Edge Functions.')
        print('::warning::Clé IA absente. Les publications contrôlées resteront bloquées.')
    if not args.appliquer:
        if actual == target:
            api('/database/query', 'DO $$ BEGIN '+VERIFY+' END $$;')
            if os.getenv('GITHUB_OUTPUT'):
                with open(os.environ['GITHUB_OUTPUT'], 'a') as output:
                    print('installed=yes', file=output)
        return
    cli = shutil.which('supabase')
    if not cli:
        raise SystemExit('Installer Supabase CLI 3.6.0.')
    subprocess.run([cli,'functions','deploy','community-review','--remote='+REF,'--use-api','--yes'],cwd=ROOT,check=True)
    fn = api('/functions/community-review')
    if fn.get('status')!='ACTIVE' or fn.get('verify_jwt') is not True:
        raise SystemExit('Fonction ou vérification JWT non confirmée. Migrations interrompues.')
    api('/database/query',plan(legacy),False)
    if [r['version'] for r in api('/database/query',read)]!=target:
        raise SystemExit('Vérifier l’historique après application.')
    print('::notice::Versions et contrôles SQL validés. Vérifier les parcours avec deux comptes.')
if __name__=='__main__':
    try:
        main()
    except SystemExit as exc:
        # Seuls les messages contrôlés localement sont envoyés aux annotations.
        if os.environ.get('GITHUB_ACTIONS') == 'true' and isinstance(exc.code, str):
            print('::error title=Diagnostic Supabase::' + exc.code)
        raise
