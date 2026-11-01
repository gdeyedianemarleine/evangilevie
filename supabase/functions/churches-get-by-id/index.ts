import {
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

// RLS : membres de l'église, créateur, demandeur en attente ou super-admin
const handler = handle(['GET'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const id = new URL(req.url).searchParams.get('id');
  if (!isUuid(id)) return errorResponse("Identifiant d'église invalide", 400, 'INVALID_INPUT');
  const { data, error } = await ctx.db.from('churches').select('*').eq('id', id).maybeSingle();
  if (error) return dbErrorResponse(error, "Impossible de charger l'église");
  if (!data) return errorResponse('Église introuvable', 404, 'NOT_FOUND');
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
