import {
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  readJson,
  requireAuth
} from '../_shared/helpers.ts';

// Marque des notifications comme lues : { ids?: uuid[], church_id?: uuid } (sans ids → toutes)
// Réponse : { updated }
const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<{ ids?: string[]; church_id?: string }>(req);
  if (body instanceof Response) return body;
  if (body.ids !== undefined && (!Array.isArray(body.ids) || body.ids.length > 500 || !body.ids.every(isUuid))) {
    return errorResponse('ids invalides', 400, 'INVALID_INPUT');
  }
  if (body.church_id !== undefined && !isUuid(body.church_id)) return errorResponse('church_id invalide', 400, 'INVALID_INPUT');

  const { data, error } = await ctx.db.rpc('mark_notifications_read', {
    p_ids: body.ids ?? null,
    p_church_id: body.church_id ?? null,
  });
  if (error) return dbErrorResponse(error, 'Impossible de mettre à jour les notifications');
  return jsonResponse({ updated: data ?? 0 });
});

Deno.serve(handler);
export default handler;
