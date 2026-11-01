import {
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  readJson,
  requireAuth
} from '../_shared/helpers.ts';

// Participation & présence :
//  { campaign_id, action: 'join' }                         → s'inscrire soi-même
//  { campaign_id, action: 'leave' }                        → se désinscrire
//  { campaign_id, action: 'add' | 'remove', user_id }      → (admin / responsable)
//  { campaign_id, action: 'attendance', user_id, status }  → présence present|absent|excused
const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;
  if (!isUuid(body.campaign_id)) return errorResponse('campaign_id invalide', 400, 'INVALID_INPUT');
  const action = body.action as string;
  const targetUser = action === 'join' || action === 'leave' ? ctx.user.id : body.user_id;
  if (!isUuid(targetUser)) return errorResponse('user_id invalide', 400, 'INVALID_INPUT');

  const { data: campaign, error: cError } = await ctx.db
    .from('campaigns')
    .select('id, church_id, status')
    .eq('id', body.campaign_id)
    .maybeSingle();
  if (cError) return dbErrorResponse(cError);
  if (!campaign) return errorResponse('Campagne introuvable', 404, 'NOT_FOUND');

  if (action === 'join' || action === 'add') {
    if (['completed', 'cancelled'].includes(campaign.status) && action === 'join') {
      return errorResponse('Inscriptions closes pour cette campagne', 422, 'CAMPAIGN_CLOSED');
    }
    const { data, error } = await ctx.db
      .from('campaign_participants')
      .upsert({ campaign_id: campaign.id, church_id: campaign.church_id, user_id: targetUser },
              { onConflict: 'campaign_id,user_id', ignoreDuplicates: true })
      .select();
    if (error) return dbErrorResponse(error, 'Inscription impossible');
    return jsonResponse({ participant: data?.[0] ?? null, joined: true });
  }
  if (action === 'leave' || action === 'remove') {
    const { data, error } = await ctx.db
      .from('campaign_participants')
      .delete()
      .eq('campaign_id', campaign.id)
      .eq('user_id', targetUser)
      .select();
    if (error) return dbErrorResponse(error, 'Désinscription impossible');
    return jsonResponse({ removed: (data?.length ?? 0) > 0 });
  }
  if (action === 'attendance') {
    const status = body.status as string;
    if (!['present', 'absent', 'excused'].includes(status)) return errorResponse('status invalide', 400, 'INVALID_INPUT');
    const { data, error } = await ctx.db
      .from('attendance_records')
      .upsert({ campaign_id: campaign.id, church_id: campaign.church_id, user_id: targetUser, status,
                recorded_by: ctx.user.id, recorded_at: new Date().toISOString() },
              { onConflict: 'campaign_id,user_id' })
      .select()
      .single();
    if (error) return dbErrorResponse(error, 'Impossible d\'enregistrer la présence');
    return jsonResponse(data);
  }
  return errorResponse('action invalide (join | leave | add | remove | attendance)', 400, 'INVALID_INPUT');
});

Deno.serve(handler);
export default handler;
