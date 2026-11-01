import {
  cleanString,
  dbErrorResponse,
  errorResponse,
  handle,
  isIsoDate,
  isUuid,
  jsonResponse,
  readJson,
  requireAuth
} from '../_shared/helpers.ts';

// Modifie une campagne (RLS : administrateur ou responsable de la campagne).
// Options : group_ids (remplace les groupes participants), duplicate_start_date → duplication.
const TEXT_FIELDS: Record<string, number> = {
  title: 255, description: 5000, activity_type: 100, location: 255, resources_needed: 5000,
};
const STATUSES = ['draft', 'scheduled', 'in_progress', 'completed', 'cancelled'];

const handler = handle(['POST', 'PATCH'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;
  if (!isUuid(body.campaign_id)) return errorResponse('campaign_id invalide', 400, 'INVALID_INPUT');

  if ('duplicate_start_date' in body) {
    if (body.duplicate_start_date !== null && !isIsoDate(body.duplicate_start_date)) {
      return errorResponse('duplicate_start_date invalide', 400, 'INVALID_INPUT');
    }
    const { data, error } = await ctx.db.rpc('duplicate_campaign', {
      p_campaign_id: body.campaign_id,
      p_start_date: body.duplicate_start_date ?? null,
    });
    if (error) return dbErrorResponse(error, 'Impossible de dupliquer la campagne');
    return jsonResponse({ duplicated_campaign_id: data });
  }

  const updates: Record<string, unknown> = {};
  for (const [key, max] of Object.entries(TEXT_FIELDS)) {
    if (key in body) updates[key] = cleanString(body[key], max);
  }
  if ('title' in updates && !updates.title) return errorResponse('Le titre ne peut pas être vide', 400, 'INVALID_INPUT');
  for (const key of ['start_date', 'end_date']) {
    if (key in body) {
      if (body[key] !== null && !isIsoDate(body[key])) return errorResponse(`${key} invalide`, 400, 'INVALID_INPUT');
      updates[key] = body[key];
    }
  }
  if (updates.start_date === null) return errorResponse('start_date ne peut pas être vide', 400, 'INVALID_INPUT');
  if ('status' in body) {
    if (!STATUSES.includes(body.status as string)) return errorResponse('status invalide', 400, 'INVALID_INPUT');
    updates.status = body.status;
  }
  if ('leader_id' in body) {
    if (body.leader_id !== null && !isUuid(body.leader_id)) return errorResponse('leader_id invalide', 400, 'INVALID_INPUT');
    updates.leader_id = body.leader_id;
  }
  for (const key of ['target_goals', 'results']) {
    if (key in body) {
      const v = body[key];
      if (typeof v !== 'object' || v === null || Array.isArray(v)) return errorResponse(`${key} doit être un objet`, 400, 'INVALID_INPUT');
      updates[key] = v;
    }
  }
  const groupIds = 'group_ids' in body ? body.group_ids : undefined;
  if (groupIds !== undefined && (!Array.isArray(groupIds) || !groupIds.every(isUuid))) {
    return errorResponse('group_ids invalides', 400, 'INVALID_INPUT');
  }
  if (!Object.keys(updates).length && groupIds === undefined) {
    return errorResponse('Aucun champ modifiable fourni', 400, 'INVALID_INPUT');
  }

  let campaign: Record<string, unknown> | null = null;
  if (Object.keys(updates).length) {
    const { data, error } = await ctx.db
      .from('campaigns')
      .update(updates)
      .eq('id', body.campaign_id as string)
      .select()
      .maybeSingle();
    if (error) return dbErrorResponse(error, 'Impossible de modifier la campagne');
    if (!data) return errorResponse('Campagne introuvable ou non autorisée', 404, 'NOT_FOUND');
    campaign = data;
  } else {
    const { data } = await ctx.db.from('campaigns').select('*').eq('id', body.campaign_id as string).maybeSingle();
    if (!data) return errorResponse('Campagne introuvable', 404, 'NOT_FOUND');
    campaign = data;
  }

  if (Array.isArray(groupIds)) {
    const { error: delError } = await ctx.db.from('campaign_groups').delete().eq('campaign_id', body.campaign_id as string);
    if (delError) return dbErrorResponse(delError, 'Impossible de mettre à jour les groupes');
    if (groupIds.length) {
      const { error: insError } = await ctx.db.from('campaign_groups').insert(
        (groupIds as string[]).map((group_id) => ({ church_id: campaign!.church_id, campaign_id: body.campaign_id, group_id })),
      );
      if (insError) return dbErrorResponse(insError, 'Impossible de mettre à jour les groupes');
    }
  }
  return jsonResponse(campaign);
});

Deno.serve(handler);
export default handler;
