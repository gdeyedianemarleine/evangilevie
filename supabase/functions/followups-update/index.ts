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

// Met à jour un suivi : réalisation (status=completed + result_notes), report (scheduled_date),
// annulation (status=cancelled), réattribution (assigned_to), changement d'action.
// Toute replanification/réalisation exige un consentement actif (trigger).
const ACTIONS = ['call', 'message', 'visit', 'prayer', 'bible_study'];
const STATUSES = ['pending', 'completed', 'cancelled'];

const handler = handle(['POST', 'PATCH'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;
  if (!isUuid(body.follow_up_id)) return errorResponse('follow_up_id invalide', 400, 'INVALID_INPUT');

  const updates: Record<string, unknown> = {};
  if ('status' in body) {
    if (!STATUSES.includes(body.status as string)) return errorResponse('status invalide', 400, 'INVALID_INPUT');
    updates.status = body.status;
    if (body.status === 'completed') updates.completed_at = new Date().toISOString();
  }
  if ('result_notes' in body) updates.result_notes = cleanString(body.result_notes, 2000);
  if ('scheduled_date' in body) {
    if (!isIsoDate(body.scheduled_date)) return errorResponse('scheduled_date invalide', 400, 'INVALID_INPUT');
    updates.scheduled_date = body.scheduled_date;
  }
  if ('assigned_to' in body) {
    if (body.assigned_to !== null && !isUuid(body.assigned_to)) return errorResponse('assigned_to invalide', 400, 'INVALID_INPUT');
    updates.assigned_to = body.assigned_to;
  }
  if ('action_type' in body) {
    if (!ACTIONS.includes(body.action_type as string)) return errorResponse('action_type invalide', 400, 'INVALID_INPUT');
    updates.action_type = body.action_type;
  }
  if (!Object.keys(updates).length) return errorResponse('Aucun champ modifiable fourni', 400, 'INVALID_INPUT');

  const { data, error } = await ctx.db
    .from('follow_ups')
    .update(updates)
    .eq('id', body.follow_up_id as string)
    .select()
    .maybeSingle();
  if (error) return dbErrorResponse(error, 'Impossible de modifier le suivi');
  if (!data) return errorResponse('Suivi introuvable ou non autorisé', 404, 'NOT_FOUND');
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
