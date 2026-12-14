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
    if actual.get('policy'):
        from collections import Counter
        refs = json.loads((HERE/'policies.json').read_text())
        rows = api('/database/query', (HERE/'policies.sql').read_text())
        def counts(items):
            return Counter((r['tbl'],r['signature']) for r in items)
        changed = []
        for name in sorted(expected['rls']):
            before = [r for r in refs if r['tbl']==name]
            after = [r for r in rows if r['tbl']==name]
            if counts(before)!=counts(after):
                changed.append(name+':'+str(len(before))+'→'+str(len(after)))
        print('::notice::Différences de règles hors libellés ' + (','.join(changed) or 'aucune'))
        for name in ['pastoral_requests','saas_super_admins','church_members']:
            labels = []
            for r in rows:
                if r['tbl']==name:
                    label=r['label']
                    if not label.replace('_','').isalnum():
                        label='standard' if label in expected['policy'][name] else 'autre'
                    labels.append(r['cmd']+' '+label+' '+r['signature'][:8])
            print('::notice::'+name+' '+', '.join(labels))
    print('::notice::Fonction de contrôle présente ' + str(any(r.get('slug')=='community-review' for r in api('/functions'))))
    return expected, actual
