import {
  cleanString,
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  readJson,
  requireAuth
} from '../_shared/helpers.ts';

// Retrait du consentement d'une personne rencontrée : effet IMMÉDIAT côté base
// (consentements clos, suivis en attente annulés, fiche « suivi arrêté », historique + audit).
// Réponse : { person_id, revoked_consents, cancelled_follow_ups, follow_up_status, revoked_at }
const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<{ person_id?: string; reason?: string }>(req);
  if (body instanceof Response) return body;
  if (!isUuid(body.person_id)) return errorResponse('person_id invalide', 400, 'INVALID_INPUT');

  const { data, error } = await ctx.db.rpc('revoke_person_consent', {
    p_person_id: body.person_id,
    p_reason: cleanString(body.reason, 500),
  });
  if (error) return dbErrorResponse(error, 'Impossible d\'enregistrer le retrait du consentement');
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
