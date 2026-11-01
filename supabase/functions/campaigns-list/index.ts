import {
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

// Paramètres facultatifs : church_id, status
const handler = handle(['GET'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const params = new URL(req.url).searchParams;
  const churchId = params.get('church_id');
  const status = params.get('status');
  if (churchId && !isUuid(churchId)) return errorResponse('church_id invalide', 400, 'INVALID_INPUT');

  let query = ctx.db.from('campaigns').select('*').order('created_at', { ascending: false });
  if (churchId) query = query.eq('church_id', churchId);
  if (status && ['draft', 'scheduled', 'in_progress', 'completed', 'cancelled'].includes(status)) {
    query = query.eq('status', status);
  }
  const { data, error } = await query;
  if (error) return dbErrorResponse(error, 'Impossible de charger les campagnes');
  return jsonResponse(data ?? []);
});

Deno.serve(handler);
export default handler;
