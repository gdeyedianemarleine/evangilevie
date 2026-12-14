import {changeSupport, loadPrayers, publishPrayer, removePrayer, validatePrayer} from '../src/lib/prayers';
const mockStore: Record<string, string> = {};

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore[key] ?? null),
  setItemAsync: jest.fn(async (key: string, val: string) => {
    mockStore[key] = val;
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    delete mockStore[key];
  }),
}));

import { QueryBuilder } from '../src/lib/postgrest';
import { isSessionExpiring } from '../src/lib/auth';
import { anonymizePerson, registerPersonWithConsent, giveContactConsent, revokeContactConsent, cancelFollowUp, buildSearchPattern, isMissingBackendFeature, nextCampaignStatuses, personDisplayName } from '../src/lib/supabaseData';
import { pickActiveChurch } from '../src/hooks/useChurch';

describe('Client PostgREST', () => {
  it('construit filtres, tri et pagination', () => {
    const url = new QueryBuilder('evangelized_people')
      .select('*')
      .eq('church_id', 'abc')
      .in('status', ['a', 'b'])
      .is('revoked_at', null)
      .order('created_at', { ascending: false })
      .limit(10)
      .buildUrl();
    expect(url).toContain('/rest/v1/evangelized_people?');
    expect(url).toContain('church_id=eq.abc');
    expect(url).toContain('status=in.(a%2Cb)');
    expect(url).toContain('revoked_at=is.null');
    expect(url).toContain('order=created_at.desc.nullslast');
    expect(url).toContain('limit=10');
  });

  it('upsert : précise on_conflict', () => {
    const url = new QueryBuilder('bible_favorites').upsert({}, { onConflict: 'user_id,book' }).buildUrl();
    expect(url).toContain('on_conflict=user_id%2Cbook');
  });

  it('filtre OU encodé', () => {
    const url = new QueryBuilder('x').or('first_name.ilike.*jo*,last_name.ilike.*jo*').buildUrl();
    expect(decodeURIComponent(url)).toContain('or=(first_name.ilike.*jo*,last_name.ilike.*jo*)');
  });
});

describe('Session', () => {
  it('détecte un jeton proche de l’expiration', () => {
    const now = Date.now();
    expect(isSessionExpiring({ expires_at: Math.floor(now / 1000) + 30 }, 60, now)).toBe(true);
    expect(isSessionExpiring({ expires_at: Math.floor(now / 1000) + 3600 }, 60, now)).toBe(false);
  });
});

describe('Règles métier de la couche données', () => {
  it('échappe la recherche (pas d’injection de filtre PostgREST)', () => {
    expect(buildSearchPattern('jo,(a)*')).toBe('*jo a *');
  });
  it('détecte une RPC/vue absente pour basculer en repli', () => {
    expect(isMissingBackendFeature({ code: 'PGRST202', message: 'Could not find the function' })).toBe(true);
    expect(isMissingBackendFeature({ code: '42501', message: 'permission denied' })).toBe(false);
  });
  it('transitions de statut de campagne', () => {
    expect(nextCampaignStatuses('draft')).toEqual(['scheduled', 'cancelled']);
    expect(nextCampaignStatuses('in_progress')).toEqual(['completed', 'cancelled']);
    expect(nextCampaignStatuses('completed')).toEqual([]);
  });
  it('affiche « Personne rencontrée » sans nom', () => {
    expect(personDisplayName({ first_name: null, last_name: null })).toBe('Personne rencontrée');
  });
});

describe('Sélection de l’église active (multi-tenant)', () => {
  const church = (id: string, isActive = true) => ({ id, name: id, country: 'CI', plan: 'decouverte' as const, is_active: isActive, created_at: '', updated_at: '' });
  const member = (churchId: string, status: 'active' | 'pending' | 'suspended', c?: ReturnType<typeof church>) => ({
    id: `m-${churchId}`,
    church_id: churchId,
    user_id: 'u',
    role: 'member' as const,
    status,
    created_at: '',
    church: c,
  });
  it('ignore les adhésions en attente ou suspendues', () => {
    expect(pickActiveChurch([member('a', 'pending', church('a')), member('b', 'suspended', church('b'))])).toBeNull();
  });
  it('respecte la préférence enregistrée si elle est valide', () => {
    const list = [member('a', 'active', church('a')), member('b', 'active', church('b'))];
    expect(pickActiveChurch(list, 'b')?.id).toBe('b');
    expect(pickActiveChurch(list, 'zzz')?.id).toBe('a');
  });
  it('ignore une église désactivée', () => {
    expect(pickActiveChurch([member('a', 'active', church('a', false))])).toBeNull();
  });
});

test('Un suivi déjà traité ne peut plus être annulé', async () => {
  const request = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true, status: 200, headers: { get: () => null }, text: async () => '[]',
  } as unknown as Response);
  try {
    await expect(cancelFollowUp('church', 'follow')).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(1);
    const [url, init] = request.mock.calls[0];
    expect(init?.method).toBe('PATCH');
    expect(String(url)).toContain('church_id=eq.church');
    expect(String(url)).toContain('id=eq.follow');
    expect(String(url)).toContain('status=eq.pending');
  } finally {
    request.mockRestore();
  }
});

describe('Écritures des fiches et consentements', () => {
  const context = { churchId: 'church', userId: 'user', personId: 'person' };
  const respond = (text: string) => jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true, status: 200, headers: { get: () => null }, text: async () => text,
  } as unknown as Response);
  afterEach(() => jest.restoreAllMocks());

  it.each(['', '<html>', '{}', '{"person":{"id":"person","church_id":"church"}}'])(
    'ne rejoue pas une création après une réponse incomplète (%s)', async (text) => {
      const request = respond(text);
      await expect(registerPersonWithConsent({ ...context, consentGiven: true, channels: ['visit'] })).rejects.toThrow();
      expect(request).toHaveBeenCalledTimes(1);
      expect(String(request.mock.calls[0][0])).toContain('/rpc/create_person_with_consent');
    },
  );

  it('filtre les coordonnées à la création et retourne la confirmation du serveur', async () => {
    const request = respond('{"person":{"id":"person","church_id":"church"},"consent_id":"grant"}');
    const result = await registerPersonWithConsent({
      ...context, phone: '01020304', email: 'a@example.org', consentGiven: true, channels: ['email'],
    });
    expect(result.consentId).toBe('grant');
    expect(JSON.parse(String(request.mock.calls[0][1]?.body)).p_person).toMatchObject({ phone: null, email: 'a@example.org' });
  });

  it('refuse une confirmation concernant une autre personne', async () => {
    const request = respond('{"person_id":"other","anonymized_at":"2026-12-14","follow_up_status":"stopped_by_person"}');
    await expect(giveContactConsent({ ...context, channels: ['visit'] })).rejects.toThrow(/Accord non confirmé/);
    await expect(revokeContactConsent({ ...context, consentId: 'grant' })).rejects.toThrow(/Retrait non confirmé/);
    await expect(anonymizePerson(context)).rejects.toThrow(/Anonymisation non confirmée/);
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('masque le nom résiduel sur une fiche anonymisée', () => {
    expect(personDisplayName({ first_name: 'Anne', anonymized_at: '2026-12-14' })).toBe('Personne anonymisée');
  });
});

describe('Mur de prière', () => {
  afterEach(() => jest.restoreAllMocks());
  const response = (data: unknown, status = 200) => ({
    status, ok: status === 200, headers: { get: () => null },
    text: async () => JSON.stringify(data), json: async () => data,
  } as unknown as Response);

  it('valide le contenu avant de transmettre la demande', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch');
    expect(validatePrayer('  Paix ', '  famille ')).toBeNull();
    expect(validatePrayer('Paix', 'a'.repeat(1001))).toBeTruthy();
    await expect(publishPrayer('id', '   ', 'famille')).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('conserve les totaux serveur et transmet le filtre, le curseur et la réaction', async () => {
    const page = { items: [], total: 21, next: null };
    const request = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(response(page)).mockResolvedValueOnce(response(true));
    await expect(loadPrayers('prayed', 23)).resolves.toEqual(page);
    await changeSupport(13, 'like', false);
    expect(request.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))).toEqual([
      { p_before: 23, p_filter: 'prayed' }, { p_id: 13, p_kind: 'like', p_active: false },
    ]);
  });

  it('signale une migration absente et les opérations non confirmées', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(response({ code: 'PGRST202', message: 'missing' }, 404))
      .mockResolvedValueOnce(response(null)).mockResolvedValueOnce(response(false));
    await expect(loadPrayers('all', null)).rejects.toThrow(/activé/);
    await expect(publishPrayer('id', 'Paix', 'famille')).rejects.toThrow();
    await expect(removePrayer(13)).rejects.toThrow();
  });
});
