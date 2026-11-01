import {
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

// Paramètres facultatifs : church_id, include_archived=true
const handler = handle(['GET'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const params = new URL(req.url).searchParams;
  const churchId = params.get('church_id');
  if (churchId && !isUuid(churchId)) return errorResponse('church_id invalide', 400, 'INVALID_INPUT');

  let query = ctx.db.from('evangelism_groups').select('*').order('created_at', { ascending: false });
  if (churchId) query = query.eq('church_id', churchId);
  if (params.get('include_archived') !== 'true') query = query.eq('is_active', true);
  const { data, error } = await query;
  if (error) return dbErrorResponse(error, 'Impossible de charger les groupes');
  return jsonResponse(data ?? []);
});

Deno.serve(handler);
export default handler;
