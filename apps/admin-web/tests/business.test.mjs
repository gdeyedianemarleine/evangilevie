import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => server.close());
const { personSchema } = await server.ssrLoadModule('/src/lib/personForm.ts');
const { fromDateTimeLocal, toDateTimeLocal } = await server.ssrLoadModule('/src/lib/format.ts');
const { toCsv } = await server.ssrLoadModule('/src/lib/csv.ts');
const { revenueSeries, revenueStart } = await server.ssrLoadModule("/src/lib/revenue.ts");
const { createPerson, recordConsent, revokeConsent } = await server.ssrLoadModule('/src/lib/people.ts');
const { CREATION_RIGHTS, getPermissions } = await server.ssrLoadModule('/src/lib/permissions.ts');
const { canOpenPlatform, platformRoleOf, PLATFORM_HOME } = await server.ssrLoadModule('/src/lib/platformAccess.ts');
const { supabase } = await server.ssrLoadModule('/src/lib/supabase.ts');

const valid = (channels, fields = {}) => personSchema.safeParse({
  first_name: 'Marie', consent_given: true, channels, ...fields,
}).success;

test('Fiche sans accord, sans coordonnées ni canaux', () => {
  assert.ok(valid([], { consent_given: false }));
  assert.ok(!valid([], { consent_given: false, phone: '0102030405' }));
  assert.ok(!valid([]));
});
test('Visite sans collecte de coordonnées', () => {
  assert.ok(valid(['visit']));
  assert.ok(!valid(['visit'], { email: 'test@example.org' }));
});
test('Canaux téléphoniques et e-mail indépendants', () => {
  for (const c of ['sms', 'whatsapp', 'call']) {
    assert.ok(!valid([c]));
    assert.ok(valid([c], { phone: '+225 07 00 00 00 00' }));
  }
  assert.ok(!valid(['email']));
  assert.ok(valid(['email'], { email: 'test@example.org' }));
  assert.ok(!valid(['inconnu']));
});
test('Les dates locales impossibles ne sont pas reportées au mois suivant', () => {
  assert.equal(fromDateTimeLocal('2026-02-29T14:30'), null);
  const input = '2028-02-29T14:30';
  assert.equal(toDateTimeLocal(fromDateTimeLocal(input)), input);
});
test('CSV avec séparateur et formule neutralisée', () => {
  assert.equal(toCsv(['=1+1', 'a;b'], [{ header: 'Nom', value: x => x }]), "Nom\r\n'=1+1\r\n\"a;b\"");
});

const now = new Date(2026, 2, 31, 15);
const payment = (day, fields = {}) => ({
  amount: 10, currency: 'EUR', status: 'successful', created_at: new Date(2026, 2, day).toISOString(),
  paid_at: null, ...fields,
});

test('Périodes civiles inclusives et historique annuel', () => {
  assert.deepEqual(revenueStart('30d', now), new Date(2026, 2, 2));
  assert.deepEqual(revenueStart('90d', now), new Date(2026, 0, 1));
  assert.deepEqual(revenueStart('1y', now), new Date(2025, 3, 1));
  const rows = [payment(1), payment(2), payment(31), payment(1, { paid_at: new Date(2025, 3, 1).toISOString() })];
  const series = period => revenueSeries(rows, 'EUR', period, now).map(point => point.value);
  assert.equal(series('30d').length, 30);
  assert.equal(series('30d')[0], 10);
  assert.equal(series('30d').at(-1), 10);
  assert.deepEqual(series('90d'), [0, 0, 30]);
  assert.deepEqual(series('1y'), [10, ...Array(10).fill(0), 30]);
  assert.deepEqual(series('all'), [10, 30]);
});

test('Seuls les encaissements confirmés dans la devise choisie sont comptés', () => {
  const rows = [payment(3, { amount: '0.10' }), payment(3, { amount: '0.20', status: 'completed' }),
    payment(3, { currency: 'XOF' }), payment(3, { status: 'pending' }), payment(3, { status: 'failed' }),
    payment(3, { paid_at: 'invalide' }), payment(32), payment(3, { amount: -1 })];
  assert.equal(revenueSeries(rows, 'EUR', 'all', now)[0].value, 0.3);
  assert.equal(revenueSeries(rows, 'XOF', 'all', now)[0].value, 10);
  assert.deepEqual(revenueSeries([], 'EUR', 'all', now), []);
});

test('Création atomique sans seconde écriture en cas de réponse ambiguë', async (t) => {
  const rpc = t.mock.method(supabase, 'rpc', async () => ({ data: null, error: null }));
  const from = t.mock.method(supabase, 'from', () => assert.fail('Écriture directe inattendue'));
  const input = { first_name: 'Anne', phone: '12345678', email: 'a@example.org' };
  const consent = { given: true, channels: ['email'] };
  await assert.rejects(createPerson('church', input, consent), /Création non confirmée/);
  assert.equal(rpc.mock.callCount(), 1);
  assert.equal(from.mock.callCount(), 0);
  const [fn, params] = rpc.mock.calls[0].arguments;
  assert.equal(fn, 'create_person_with_consent');
  assert.equal(params.p_person.phone, null);
  assert.equal(params.p_person.email, input.email);
  rpc.mock.mockImplementation(async () => ({ data: { person: { id: 'a', church_id: 'church' }, consent_id: 'b' }, error: null }));
  assert.equal(await createPerson('church', input, consent), 'a');
});

test('Un accord ou un retrait doit être confirmé pour la bonne personne', async (t) => {
  t.mock.method(supabase, 'rpc', async () => ({ data: { person_id: 'autre' }, error: null }));
  await assert.rejects(recordConsent('church', 'a', ['visit']), /Accord non confirmé/);
  await assert.rejects(revokeConsent('church', 'a'), /Retrait non confirmé/);
});

test('Les restrictions individuelles retirent uniquement le droit désigné', () => {
  for (const role of ['member', 'group_leader', 'admin', 'super_admin']) {
    const original = getPermissions(role);
    for (const { id, field } of CREATION_RIGHTS) {
      assert.deepEqual(getPermissions(role, [id]), { ...original, [field]: false });
      assert.deepEqual(getPermissions(role), original);
    }
  }
  assert.equal(getPermissions(null).recordEncounter, false);
  assert.equal(getPermissions('member').createGroup, false);
  assert.equal(getPermissions('group_leader').exportData, false);
  assert.equal(getPermissions('admin').exportData, true);
});

test('Chaque métier SaaS ouvre uniquement ses pages et ne peut pas gérer les rôles', () => {
  for (const role of ['platform_moderator', 'billing_manager', 'support_agent', 'auditor']) {
    for (const path of [...Object.values(PLATFORM_HOME), '/admin/roles', '/admin/users', '/admin/settings']) {
      assert.equal(canOpenPlatform(role, path), path === PLATFORM_HOME[role]);
    }
  }
  assert.equal(canOpenPlatform('platform_admin', '/ADMIN/Roles/'), false);
  assert.equal(canOpenPlatform('platform_admin', '/admin/users'), true);
  assert.equal(canOpenPlatform('super_admin', '/admin/roles'), true);
  for (const value of ['admin', 'constructor', null, true]) assert.equal(platformRoleOf(value), null);
});
