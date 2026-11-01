import {
  dbErrorResponse,
  handle,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

const handler = handle(['GET'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const { data, error } = await ctx.db
    .from('bible_favorites')
    .select('*')
    .eq('user_id', ctx.user.id)
    .order('created_at', { ascending: false });
  if (error) return dbErrorResponse(error, 'Impossible de charger les favoris');
  return jsonResponse(data ?? []);
});

Deno.serve(handler);
export default handler;
