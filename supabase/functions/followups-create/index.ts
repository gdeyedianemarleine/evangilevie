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
  requireMembership
} from '../_shared/helpers.ts';

// Planifie un suivi. Refusé (422 CONSENT_REQUIRED / 403) si la personne n'a pas de consentement
// actif couvrant le canal : call → 'call' ; message → 'sms'|'whatsapp'|'email' ; visit → 'visit'.
const ACTIONS = ['call', 'message', 'visit', 'prayer', 'bible_study'];

const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;

  const membership = await requireMembership(ctx.user.id, body.church_id);
  if (membership instanceof Response) return membership;
  if (!isUuid(body.person_id)) return errorResponse('person_id invalide', 400, 'INVALID_INPUT');
  if (body.assigned_to != null && !isUuid(body.assigned_to)) return errorResponse('assigned_to invalide', 400, 'INVALID_INPUT');
  if (!isIsoDate(body.scheduled_date)) return errorResponse('scheduled_date (ISO 8601) requis', 400, 'INVALID_INPUT');
  const action = (body.action_type as string) ?? 'call';
  if (!ACTIONS.includes(action)) return errorResponse('action_type invalide', 400, 'INVALID_INPUT');

  const { data, error } = await ctx.db
    .from('follow_ups')
    .insert({
      church_id: body.church_id,
      person_id: body.person_id,
      assigned_to: (body.assigned_to as string | undefined) ?? ctx.user.id,
      scheduled_date: body.scheduled_date,
      action_type: action,
      status: 'pending',
      result_notes: cleanString(body.notes, 2000),
    })
    .select()
    .single();
  if (error) {
    if (error.code === '42501') {
      return errorResponse('Suivi impossible : consentement absent ou retiré, ou fiche non autorisée', 403, 'CONSENT_REQUIRED');
    }
    return dbErrorResponse(error, 'Impossible de planifier le suivi');
  }
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
