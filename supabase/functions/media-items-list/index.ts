import {
  dbErrorResponse,
  handle,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

// RLS : uniquement les contenus des églises dont l'utilisateur est membre actif
const handler = handle(['GET'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  let query = ctx.db.from('media_items').select('*').order('created_at', { ascending: false });
  query = query.eq('is_published', true);
  const type = new URL(req.url).searchParams.get('type');
  if (type === 'audio' || type === 'video') query = query.eq('type', type);
  const { data, error } = await query;
  if (error) return dbErrorResponse(error, 'Impossible de charger les médias');
  return jsonResponse(data ?? []);
});

Deno.serve(handler);
export default handler;
