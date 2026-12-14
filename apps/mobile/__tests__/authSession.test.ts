import { fetchWithTimeout } from '../src/lib/http';
import { readStoredValue, writeStoredValue } from '../src/lib/storage';
import { getCurrentSession, initAuth, signInWithPassword, signUp } from '../src/lib/auth';

jest.mock('../src/lib/http', () => ({ fetchWithTimeout: jest.fn() }));
jest.mock('../src/lib/storage', () => ({
  readStoredValue: jest.fn(), writeStoredValue: jest.fn(),
  storageKeys: { session: 'session', legacyToken: 'legacy' },
}));

test('Une ancienne session de découverte est supprimée au lancement', async () => {
  jest.mocked(readStoredValue).mockResolvedValueOnce(JSON.stringify({
    user: { id: 'local' }, access_token: 'anonymous', refresh_token: 'discovery-refresh-token',
  }));
  expect(await initAuth()).toBeNull();
  expect(writeStoredValue).toHaveBeenCalledWith('session', null);
});

test('Un refus de connexion ou d’inscription ne crée pas de session locale', async () => {
  jest.clearAllMocks();
  jest.mocked(fetchWithTimeout).mockResolvedValue({
    ok: false, status: 403, json: async () => ({ message: 'Refus' }),
  } as Response);
  const credentials = { email: 'test@example.org', password: 'test' };
  await expect(signInWithPassword(credentials)).rejects.toThrow('Refus');
  await expect(signUp(credentials)).rejects.toThrow('Refus');
  expect(getCurrentSession()).toBeNull();
  expect(writeStoredValue).not.toHaveBeenCalled();
});
