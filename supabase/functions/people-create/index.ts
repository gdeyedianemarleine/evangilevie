import {
  cleanString,
  dbErrorResponse,
  errorResponse,
  handle,
  isEmail,
  isIsoDate,
  isUuid,
  jsonResponse,
  readJson,
  requireAuth,
  requireMembership
} from '../_shared/helpers.ts';

// Enregistrement d'une « personne rencontrée » + consentement éventuel, de façon ATOMIQUE
// (RPC create_person_with_consent, exécutée avec les droits de l'utilisateur → RLS).
// Aucune donnée identifiante n'est obligatoire (minimisation, §9).
const CHANNELS = ['call', 'sms', 'whatsapp', 'email', 'visit'];

const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;

  const membership = await requireMembership(ctx.user.id, body.church_id);
  if (membership instanceof Response) return membership;

  for (const key of ['campaign_id', 'group_id', 'assigned_to']) {
    if (body[key] != null && !isUuid(body[key])) return errorResponse(`${key} invalide`, 400, 'INVALID_INPUT');
  }
  if (body.email && !isEmail(body.email)) return errorResponse('E-mail invalide', 400, 'INVALID_INPUT');
  if (body.encountered_at && !isIsoDate(body.encountered_at)) return errorResponse('encountered_at invalide', 400, 'INVALID_INPUT');

  const consentGiven = body.consent_given === true;
  let channels: string[] = Array.isArray(body.channels) ? (body.channels as string[]) : [];
  if (body.allow_call) channels.push('call');
  if (body.allow_whatsapp) channels.push('whatsapp');
  if (body.allow_sms) channels.push('sms');
  if (body.allow_visit) channels.push('visit');
  channels = [...new Set(channels)];
  if (!channels.every((c) => CHANNELS.includes(c))) return errorResponse('Canal de contact inconnu', 400, 'INVALID_INPUT');

  const person = {
    first_name: cleanString(body.first_name, 100),
    last_name: cleanString(body.last_name, 100),
    phone: cleanString(body.phone, 50),
    email: cleanString(body.email, 255),
    general_area: cleanString(body.general_area, 255),
    campaign_id: body.campaign_id ?? null,
    group_id: body.group_id ?? null,
    assigned_to: body.assigned_to ?? null,
    notes: cleanString(body.notes, 2000),
    encounter_context: cleanString(body.encounter_context, 2000),
    encountered_at: body.encountered_at ?? null,
    next_action: cleanString(body.next_action, 1000),
  };
  const consent = 'consent_given' in body
    ? { given: consentGiven, channels: consentGiven ? channels : [], collection_method: cleanString(body.collection_method, 30) }
    : null;

  const { data, error } = await ctx.db.rpc('create_person_with_consent', {
    p_church_id: body.church_id,
    p_person: person,
    p_consent: consent,
  });
  if (error) return dbErrorResponse(error, "Impossible d'enregistrer la rencontre");
  return jsonResponse({ person: data.person, consentId: data.consent_id });
});

Deno.serve(handler);
export default handler;
