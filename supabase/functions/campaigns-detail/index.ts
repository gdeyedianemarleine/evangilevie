import {
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

const handler = handle(['GET'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const id = new URL(req.url).searchParams.get('id');
  if (!isUuid(id)) return errorResponse('Identifiant de campagne invalide', 400, 'INVALID_INPUT');

  const { data, error } = await ctx.db
    .from('campaigns')
    .select('*, campaign_groups(group_id), campaign_participants(user_id, attended)')
    .eq('id', id)
    .maybeSingle();
  if (error) return dbErrorResponse(error, 'Impossible de charger la campagne');
  if (!data) return errorResponse('Campagne introuvable', 404, 'NOT_FOUND');
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
