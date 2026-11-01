import {
  ADMIN_ROLES,
  cleanString,
  dbErrorResponse,
  errorResponse,
  handle,
  isEmail,
  jsonResponse,
  pick,
  readJson,
  requireAuth,
  requireMembership
} from '../_shared/helpers.ts';

// Mise à jour du profil de l'église par ses administrateurs.
// Liste blanche de champs : plan, is_active, created_by ne sont JAMAIS modifiables ici.
const TEXT_FIELDS: Record<string, number> = {
  name: 255, city: 100, country: 100, contact_email: 255, phone: 50, denomination: 150,
  address: 255, description: 5000, logo_url: 2000, timezone: 64, language: 10, consent_policy: 10000,
};

const handler = handle(['POST', 'PATCH'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;

  const membership = await requireMembership(ctx.user.id, body.church_id, ADMIN_ROLES);
  if (membership instanceof Response) return membership;

  const updates: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(pick(body, Object.keys(TEXT_FIELDS)))) {
    updates[key] = cleanString(raw, TEXT_FIELDS[key]);
  }
  if ('name' in updates && !updates.name) return errorResponse('Le nom ne peut pas être vide', 400, 'INVALID_INPUT');
  if (updates.contact_email && !isEmail(updates.contact_email)) return errorResponse('E-mail invalide', 400, 'INVALID_INPUT');
  if ('data_retention_months' in body) {
    const months = Number(body.data_retention_months);
    if (!Number.isInteger(months) || months < 1 || months > 120) {
      return errorResponse('data_retention_months doit être compris entre 1 et 120', 400, 'INVALID_INPUT');
    }
    updates.data_retention_months = months;
  }
  if ('settings' in body) {
    if (typeof body.settings !== 'object' || body.settings === null || Array.isArray(body.settings)) {
      return errorResponse('settings doit être un objet', 400, 'INVALID_INPUT');
    }
    updates.settings = body.settings;
  }
  if (!Object.keys(updates).length) return errorResponse('Aucun champ modifiable fourni', 400, 'INVALID_INPUT');

  const { data, error } = await ctx.db
    .from('churches')
    .update(updates)
    .eq('id', body.church_id as string)
    .select()
    .maybeSingle();
  if (error) return dbErrorResponse(error, "Impossible de modifier l'église");
  if (!data) return errorResponse('Église introuvable', 404, 'NOT_FOUND');
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
