import {
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

// RLS : son propre profil ou celui d'un membre d'une église commune
const handler = handle(['GET'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const id = new URL(req.url).searchParams.get('id');
  if (!isUuid(id)) return errorResponse('Identifiant de profil invalide', 400, 'INVALID_INPUT');
  const { data, error } = await ctx.db
    .from('profiles')
    .select('id, email, full_name, phone, avatar_url, created_at, updated_at')
    .eq('id', id)
    .maybeSingle();
  if (error) return dbErrorResponse(error, 'Impossible de charger le profil');
  if (!data) return errorResponse('Profil introuvable', 404, 'NOT_FOUND');
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
