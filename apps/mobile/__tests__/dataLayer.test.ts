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
import { buildSearchPattern, isMissingBackendFeature, nextCampaignStatuses, personDisplayName } from '../src/lib/supabaseData';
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
