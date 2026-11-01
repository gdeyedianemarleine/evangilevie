import {
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

// Centre de notifications de l'utilisateur. Paramètres : church_id?, unread_only=true, type?, limit (<= 100), offset
// Réponse : { items, unread_count }
const handler = handle(['GET'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const p = new URL(req.url).searchParams;
  const churchId = p.get('church_id');
  if (churchId && !isUuid(churchId)) return errorResponse('church_id invalide', 400, 'INVALID_INPUT');
  const limit = Math.min(Math.max(Number(p.get('limit') ?? 50) || 50, 1), 100);
  const offset = Math.max(Number(p.get('offset') ?? 0) || 0, 0);

  let query = ctx.db
    .from('notifications')
    .select('*')
    .eq('user_id', ctx.user.id)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);
  if (churchId) query = query.eq('church_id', churchId);
  if (p.get('unread_only') === 'true') query = query.is('read_at', null);
  const type = p.get('type');
  if (type && /^[a-z_]{3,50}$/.test(type)) query = query.eq('type', type);

  const [{ data, error }, { data: unread, error: unreadError }] = await Promise.all([
    query,
    ctx.db.rpc('get_unread_notifications_count', { p_church_id: churchId ?? null }),
  ]);
  if (error || unreadError) return dbErrorResponse(error ?? unreadError, 'Impossible de charger les notifications');
  return jsonResponse({ items: data ?? [], unread_count: unread ?? 0 });
});

Deno.serve(handler);
export default handler;
