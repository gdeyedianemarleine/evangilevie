import {
  dbErrorResponse,
  errorResponse,
  handle,
  isIsoDate,
  isUuid,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

// Statistiques du tableau de bord, calculées sur les données RÉELLES visibles par l'utilisateur.
// Paramètres : church_id (requis), from, to (ISO), granularity=day|week|month,
//              include=timeseries,groups,campaigns (facultatif, séparés par des virgules)
// Réponse : { stats, timeseries?, groups?, campaigns? }
const handler = handle(['GET'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const p = new URL(req.url).searchParams;
  const churchId = p.get('church_id');
  const from = p.get('from');
  const to = p.get('to');
  const granularity = p.get('granularity') ?? 'week';
  const include = new Set((p.get('include') ?? '').split(',').map((s) => s.trim()).filter(Boolean));
  if (!isUuid(churchId)) return errorResponse('church_id invalide', 400, 'INVALID_INPUT');
  if ((from && !isIsoDate(from)) || (to && !isIsoDate(to))) return errorResponse('Dates invalides', 400, 'INVALID_INPUT');
  if (!['day', 'week', 'month'].includes(granularity)) return errorResponse('granularity invalide', 400, 'INVALID_INPUT');

  const range = { p_from: from ?? null, p_to: to ?? null };
  const { data: stats, error } = await ctx.db.rpc('get_dashboard_stats', { p_church_id: churchId, ...range });
  if (error) return dbErrorResponse(error, 'Impossible de calculer les statistiques');

  const result: Record<string, unknown> = { stats };
  if (include.has('timeseries')) {
    const { data, error: e } = await ctx.db.rpc('get_activity_timeseries', {
      p_church_id: churchId, p_granularity: granularity, ...range,
    });
    if (e) return dbErrorResponse(e);
    result.timeseries = data ?? [];
  }
  if (include.has('groups')) {
    const { data, error: e } = await ctx.db.rpc('get_group_breakdown', { p_church_id: churchId });
    if (e) return dbErrorResponse(e);
    result.groups = data ?? [];
  }
  if (include.has('campaigns')) {
    const { data, error: e } = await ctx.db.rpc('get_campaigns_overview', { p_church_id: churchId, ...range });
    if (e) return dbErrorResponse(e);
    result.campaigns = data ?? [];
  }
  return jsonResponse(result);
});

Deno.serve(handler);
export default handler;
