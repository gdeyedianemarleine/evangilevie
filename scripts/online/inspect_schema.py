"""Compare only schema metadata. Annotations use exclusively local object names."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def inspect(api, admin):
    expected = json.loads((HERE/'catalog.json').read_text())
    actual = {}
    for row in api('/database/query', (HERE/'catalog.sql').read_text()):
        actual.setdefault(row['kind'], {}).setdefault(row['object'], {})[row['detail']] = row['datatype']
    for kind, objs in expected.items():
        found = actual.get(kind, {})
        absent = [name for name in objs if name not in found]
        diff = [name for name in objs if name in found and not objs[name].items() <= found[name].items()]
        print(f'::notice::{kind} {len(objs)-len(absent)-len(diff)}/{len(objs)} conformes, absents {",".join(absent) or "-"}, partiels {",".join(diff) or "-"}')
    if 'saas_super_admins' in actual.get('column', {}):
        print('::notice::Administrateur actif ' + str(bool(api('/database/query', admin))))
    has_ai = any(row.get('name') == 'OPENAI_API_KEY' for row in api('/secrets'))
    print('::notice::Secret de modération configuré ' + str(has_ai))
    tables = actual.get('rls', {})
    print('::notice::Tables publiques ' + str(len(tables)) + ', modules présents ' +
          ','.join(t for t in ['community_media','community_prayers','quiz_rooms','quiz_bank','prayer_support'] if t in tables))
    return expected, actual
