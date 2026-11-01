import {
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

// RLS : seuls les rapports des églises de l'utilisateur sont renvoyés
const handler = handle(['GET'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const campaignId = new URL(req.url).searchParams.get('campaign_id');
  if (!isUuid(campaignId)) return errorResponse('campaign_id invalide', 400, 'INVALID_INPUT');

  const { data, error } = await ctx.db
    .from('campaign_reports')
    .select('*')
    .eq('campaign_id', campaignId)
    .order('created_at', { ascending: false });
  if (error) return dbErrorResponse(error, 'Impossible de charger les comptes rendus');
  return jsonResponse(data ?? []);
});

Deno.serve(handler);
export default handler;
