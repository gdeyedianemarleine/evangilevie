import {
  dbErrorResponse,
  errorResponse,
  handle,
  isIsoDate,
  isUuid,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

// Suivis à faire (statut pending). Paramètres : church_id (requis), scope=mine|all, until (ISO)
// « all » renvoie les suivis visibles selon le rôle (admin : toute l'église).
const handler = handle(['GET'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const p = new URL(req.url).searchParams;
  const churchId = p.get('church_id');
  const scope = p.get('scope') ?? 'mine';
  const until = p.get('until');
  if (!isUuid(churchId)) return errorResponse('church_id invalide', 400, 'INVALID_INPUT');
  if (!['mine', 'all'].includes(scope)) return errorResponse('scope invalide (mine|all)', 400, 'INVALID_INPUT');
  if (until && !isIsoDate(until)) return errorResponse('until invalide', 400, 'INVALID_INPUT');

  const { data, error } = await ctx.db.rpc('get_follow_ups_todo', {
    p_church_id: churchId,
    p_scope: scope,
    p_until: until ?? null,
  });
  if (error) return dbErrorResponse(error, 'Impossible de charger les suivis');
  return jsonResponse(data ?? []);
});

Deno.serve(handler);
export default handler;
