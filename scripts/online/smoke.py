"""Vérifier les accès sans ouvrir de session ni conserver les réponses."""
import json
import os
from urllib import request, error
from activer import REF, NoRedirect


def main():
    key = os.environ.get('EXPO_PUBLIC_SUPABASE_ANON_KEY', '').strip()
    if not key:
        raise SystemExit('Clé publique manquante.')
    opener = request.build_opener(NoRedirect)
    checks = [
        ('rest/v1/rpc/list_public_churches?select=id&limit=1', {}, (200,)),
        ('rest/v1/rpc/prayer_wall', {}, (401, 403)),
        ('rest/v1/rpc/media_page', {'category': 'stories'}, (401, 403)),
        ('rest/v1/rpc/quiz_play', {'action': 'sync', 'pin': '00000000'}, (401, 403)),
        ('functions/v1/community-review', {}, (401,)),
    ]
    failed = False
    for path, data, allowed in checks:
        req = request.Request(f'https://{REF}.supabase.co/{path}', json.dumps(data).encode(),
                              {'apikey': key, 'Content-Type': 'application/json'})
        try:
            with opener.open(req, timeout=30) as res:
                status = res.status
                if allowed == (200,) and not isinstance(json.load(res), list):
                    raise ValueError()
        except error.HTTPError as exc:
            status = exc.code
            exc.close()
        except (OSError, ValueError):
            status = None
        if status not in allowed:
            print(f'::error::{path} — réponse inattendue ({status})')
            failed = True
    if failed:
        raise SystemExit(1)
    print('::notice::Annuaire accessible. Accès anonymes refusés pour les prières, les médias, le quiz et community-review.')


if __name__ == '__main__':
    main()
