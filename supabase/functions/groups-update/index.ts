import {
  cleanString,
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  readJson,
  requireAuth
} from '../_shared/helpers.ts';

// Modifie / archive / réactive un groupe. RLS : administrateur ou responsable du groupe.
// Archiver : { is_active: false } ; Réactiver : { is_active: true } (quota du plan vérifié en base).
const TEXT_FIELDS: Record<string, number> = {
  name: 255, description: 5000, target_area: 255, objectives: 5000, schedule: 2000, rules: 5000,
};

const handler = handle(['POST', 'PATCH'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;
  if (!isUuid(body.group_id)) return errorResponse('group_id invalide', 400, 'INVALID_INPUT');

  const updates: Record<string, unknown> = {};
  for (const [key, max] of Object.entries(TEXT_FIELDS)) {
    if (key in body) updates[key] = cleanString(body[key], max);
  }
  if ('name' in updates && !updates.name) return errorResponse('Le nom ne peut pas être vide', 400, 'INVALID_INPUT');
  if ('leader_id' in body) {
    if (body.leader_id !== null && !isUuid(body.leader_id)) return errorResponse('leader_id invalide', 400, 'INVALID_INPUT');
    updates.leader_id = body.leader_id;
  }
  if ('is_active' in body) {
    if (typeof body.is_active !== 'boolean') return errorResponse('is_active doit être un booléen', 400, 'INVALID_INPUT');
    updates.is_active = body.is_active;
    updates.archived_at = body.is_active ? null : new Date().toISOString();
  }
  if (!Object.keys(updates).length) return errorResponse('Aucun champ modifiable fourni', 400, 'INVALID_INPUT');

  const { data, error } = await ctx.db
    .from('evangelism_groups')
    .update(updates)
    .eq('id', body.group_id as string)
    .select()
    .maybeSingle();
  if (error) return dbErrorResponse(error, 'Impossible de modifier le groupe');
  if (!data) return errorResponse('Groupe introuvable ou non autorisé', 404, 'NOT_FOUND');
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
