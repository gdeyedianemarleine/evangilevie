"""Compare les métadonnées uniquement, sans collecter de contenu utilisateur."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
LEDGER = 'evangile_deploy.versions'


def check_schema(api, admin):
    expected = json.loads((HERE / 'catalog.json').read_text())
    actual = {}
    for row in api('/database/query', (HERE / 'catalog.sql').read_text()):
        actual.setdefault(row['kind'], {}).setdefault(row['object'], {})[row['detail']] = row['datatype']
    for kind in ('rls', 'column', 'function'):
        for name, values in expected[kind].items():
            observed = actual.get(kind, {}).get(name, {})
            if not values.items() <= observed.items():
                raise SystemExit('Structure incompatible avec le déploiement historique · ' + name)
    if not api('/database/query', admin):
        raise SystemExit('Administrateur actif absent.')
    if api('/database/query', "select to_regclass('evangile_deploy.versions') as ledger")[0]['ledger']:
        return [r['version'] for r in api('/database/query', f'select version from {LEDGER} order by version')]
    if any(name in actual['rls'] for name in ('community_media','community_prayers','quiz_rooms','quiz_bank','prayer_support')):
        raise SystemExit('Installation partielle sans historique. Examiner le schéma.')
    return []
