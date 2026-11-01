import {
  cleanString,
  dbErrorResponse,
  errorResponse,
  handle,
  isIsoDate,
  isUuid,
  jsonResponse,
  readJson,
  requireAuth,
  requireMembership,
  STAFF_ROLES
} from '../_shared/helpers.ts';

type CreateCampaignBody = {
  church_id?: string;
  title?: string;
  description?: string;
  activity_type?: string;
  start_date?: string;
  end_date?: string | null;
  location?: string;
  status?: 'draft' | 'scheduled';
  target_goals?: Record<string, unknown>;
  resources_needed?: string;
  leader_id?: string;
  group_ids?: string[];
};

const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<CreateCampaignBody>(req);
  if (body instanceof Response) return body;

  const membership = await requireMembership(ctx.user.id, body.church_id, STAFF_ROLES);
  if (membership instanceof Response) return membership;

  const title = cleanString(body.title, 255);
  if (!title) return errorResponse('Le titre est obligatoire', 400, 'INVALID_INPUT');
  if (body.start_date !== undefined && !isIsoDate(body.start_date)) return errorResponse('start_date invalide', 400, 'INVALID_INPUT');
  if (body.end_date && !isIsoDate(body.end_date)) return errorResponse('end_date invalide', 400, 'INVALID_INPUT');
  if (body.end_date && body.start_date && Date.parse(body.end_date) < Date.parse(body.start_date)) {
    return errorResponse('La date de fin précède la date de début', 400, 'INVALID_INPUT');
  }
  if (body.leader_id !== undefined && !isUuid(body.leader_id)) return errorResponse('leader_id invalide', 400, 'INVALID_INPUT');
  if (body.target_goals !== undefined && (typeof body.target_goals !== 'object' || body.target_goals === null || Array.isArray(body.target_goals))) {
    return errorResponse('target_goals doit être un objet', 400, 'INVALID_INPUT');
  }
  const groupIds = Array.isArray(body.group_ids) ? body.group_ids : [];
  if (!groupIds.every(isUuid)) return errorResponse('group_ids invalides', 400, 'INVALID_INPUT');

  const { data, error } = await ctx.db
    .from('campaigns')
    .insert({
      church_id: body.church_id,
      title,
      description: cleanString(body.description, 5000),
      activity_type: cleanString(body.activity_type, 100) ?? 'evangelisation_rue',
      start_date: body.start_date ?? new Date().toISOString(),
      end_date: body.end_date ?? null,
      location: cleanString(body.location, 255),
      leader_id: body.leader_id ?? ctx.user.id,
      status: body.status === 'scheduled' ? 'scheduled' : 'draft',
      target_goals: body.target_goals ?? {},
      resources_needed: cleanString(body.resources_needed, 5000),
    })
    .select()
    .single();
  if (error) return dbErrorResponse(error, 'Impossible de créer la campagne');

  if (groupIds.length) {
    const { error: groupsError } = await ctx.db
      .from('campaign_groups')
      .insert(groupIds.map((group_id) => ({ church_id: body.church_id, campaign_id: data.id, group_id })));
    if (groupsError) return dbErrorResponse(groupsError, 'Campagne créée, mais groupes non associés');
  }
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
