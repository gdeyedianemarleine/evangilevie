import {
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  readJson,
  requireAuth
} from '../_shared/helpers.ts';

// Anonymisation d'une fiche (administrateur ou auteur). Irréversible : à confirmer côté interface.
// Réponse : { person_id, anonymized_at, already }
const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<{ person_id?: string; confirm?: boolean }>(req);
  if (body instanceof Response) return body;
  if (!isUuid(body.person_id)) return errorResponse('person_id invalide', 400, 'INVALID_INPUT');
  if (body.confirm !== true) return errorResponse('Confirmation explicite requise (confirm: true)', 400, 'CONFIRMATION_REQUIRED');

  const { data, error } = await ctx.db.rpc('anonymize_person', { p_person_id: body.person_id });
  if (error) return dbErrorResponse(error, 'Impossible d\'anonymiser la fiche');
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
