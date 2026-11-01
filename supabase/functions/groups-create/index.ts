import {
  cleanString,
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  readJson,
  requireAuth,
  requireMembership,
  STAFF_ROLES
} from '../_shared/helpers.ts';

const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;

  const membership = await requireMembership(ctx.user.id, body.church_id, STAFF_ROLES);
  if (membership instanceof Response) return membership;

  const name = cleanString(body.name, 255);
  if (!name) return errorResponse('Le nom du groupe est obligatoire', 400, 'INVALID_INPUT');
  if (body.leader_id !== undefined && body.leader_id !== null && !isUuid(body.leader_id)) {
    return errorResponse('leader_id invalide', 400, 'INVALID_INPUT');
  }

  const { data, error } = await ctx.db
    .from('evangelism_groups')
    .insert({
      church_id: body.church_id,
      name,
      description: cleanString(body.description, 5000),
      target_area: cleanString(body.target_area, 255),
      objectives: cleanString(body.objectives, 5000),
      schedule: cleanString(body.schedule, 2000),
      rules: cleanString(body.rules, 5000),
      leader_id: (body.leader_id as string | undefined) ?? ctx.user.id,
      is_active: true,
    })
    .select()
    .single();
  if (error) return dbErrorResponse(error, 'Impossible de créer le groupe');
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
