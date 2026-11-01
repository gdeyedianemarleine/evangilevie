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

// Enregistre un NOUVEAU consentement explicite (horodaté côté serveur).
// Réponse : la ligne contact_consents créée.
const CHANNELS = ['call', 'sms', 'whatsapp', 'email', 'visit'];
const METHODS = ['oral', 'written', 'digital'];

const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<{ person_id?: string; channels?: string[]; collection_method?: string }>(req);
  if (body instanceof Response) return body;
  if (!isUuid(body.person_id)) return errorResponse('person_id invalide', 400, 'INVALID_INPUT');
  const channels = Array.isArray(body.channels) ? [...new Set(body.channels)] : [];
  if (!channels.length) return errorResponse('Au moins un canal de contact autorisé est requis', 400, 'INVALID_INPUT');
  if (!channels.every((c) => CHANNELS.includes(c))) return errorResponse('Canal de contact inconnu', 400, 'INVALID_INPUT');
  const method = cleanString(body.collection_method, 30);
  if (method && !METHODS.includes(method)) return errorResponse('collection_method invalide', 400, 'INVALID_INPUT');

  const { data, error } = await ctx.db.rpc('grant_person_consent', {
    p_person_id: body.person_id,
    p_channels: channels,
    p_collection_method: method,
  });
  if (error) return dbErrorResponse(error, 'Impossible d\'enregistrer le consentement');
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
