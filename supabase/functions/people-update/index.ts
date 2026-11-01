import {
  cleanString,
  dbErrorResponse,
  errorResponse,
  handle,
  isEmail,
  isIsoDate,
  isUuid,
  jsonResponse,
  readJson,
  requireAuth
} from '../_shared/helpers.ts';

// Rectification d'une fiche « personne rencontrée » (champs autorisés uniquement).
// RLS : administrateur, auteur, personne assignée ou responsable du groupe.
// Un statut de suivi actif exige un consentement actif (trigger CONSENT_REQUIRED).
const TEXT_FIELDS: Record<string, number> = {
  first_name: 100, last_name: 100, phone: 50, email: 255, general_area: 255,
  notes: 2000, encounter_context: 2000, next_action: 1000,
};
const STATUSES = ['none', 'accepted', 'to_plan', 'planned', 'done', 'pending', 'stopped_by_person', 'to_delete'];

const handler = handle(['POST', 'PATCH'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;
  if (!isUuid(body.person_id)) return errorResponse('person_id invalide', 400, 'INVALID_INPUT');

  const updates: Record<string, unknown> = {};
  for (const [key, max] of Object.entries(TEXT_FIELDS)) {
    if (key in body) updates[key] = cleanString(body[key], max);
  }
  if (updates.email && !isEmail(updates.email)) return errorResponse('E-mail invalide', 400, 'INVALID_INPUT');
  for (const key of ['campaign_id', 'group_id', 'assigned_to']) {
    if (key in body) {
      if (body[key] !== null && !isUuid(body[key])) return errorResponse(`${key} invalide`, 400, 'INVALID_INPUT');
      updates[key] = body[key];
    }
  }
  for (const key of ['encountered_at', 'next_action_date']) {
    if (key in body) {
      if (body[key] !== null && !isIsoDate(body[key])) return errorResponse(`${key} invalide`, 400, 'INVALID_INPUT');
      updates[key] = body[key];
    }
  }
  if ('follow_up_status' in body) {
    if (!STATUSES.includes(body.follow_up_status as string)) return errorResponse('Statut de suivi invalide', 400, 'INVALID_INPUT');
    updates.follow_up_status = body.follow_up_status;
  }
  if (!Object.keys(updates).length) return errorResponse('Aucun champ modifiable fourni', 400, 'INVALID_INPUT');

  const { data, error } = await ctx.db
    .from('evangelized_people')
    .update(updates)
    .eq('id', body.person_id as string)
    .select()
    .maybeSingle();
  if (error) return dbErrorResponse(error, 'Impossible de modifier la fiche');
  if (!data) return errorResponse('Fiche introuvable ou non autorisée', 404, 'NOT_FOUND');
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
