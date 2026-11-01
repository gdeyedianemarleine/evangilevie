import {
  cleanString,
  createServiceClient,
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  readJson,
  requireAuth
} from '../_shared/helpers.ts';

// Deux parcours autorisés (règle métier n°2) :
//  1. { invite_token } → acceptation d'une invitation (rôle fixé par l'administrateur)
//  2. { church_id }    → DEMANDE d'adhésion « pending » à valider par un administrateur
const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<{ church_id?: string; invite_token?: string }>(req);
  if (body instanceof Response) return body;

  const token = cleanString(body.invite_token, 128);
  if (token) {
    const { data, error } = await ctx.db.rpc('accept_church_invitation', { invite_token: token });
    if (error) {
      return errorResponse("Code d'invitation invalide, expiré ou déjà utilisé", 400, 'INVALID_INVITATION');
    }
    return jsonResponse(data);
  }

  if (!isUuid(body.church_id)) return errorResponse('church_id ou invite_token requis', 400, 'INVALID_INPUT');
  const service = createServiceClient();

  const { data: church } = await service
    .from('churches')
    .select('id, is_active')
    .eq('id', body.church_id)
    .maybeSingle();
  if (!church || !church.is_active) return errorResponse('Église introuvable', 404, 'NOT_FOUND');

  const { data: existing } = await service
    .from('church_members')
    .select('*')
    .eq('church_id', body.church_id)
    .eq('user_id', ctx.user.id)
    .maybeSingle();
  if (existing) return jsonResponse({ message: 'Adhésion déjà existante', membership: existing });

  const { data: membership, error } = await service
    .from('church_members')
    .insert({ church_id: body.church_id, user_id: ctx.user.id, role: 'member', status: 'pending' })
    .select()
    .single();
  if (error) return dbErrorResponse(error, "Impossible d'enregistrer la demande");
  return jsonResponse({ membership });
});

Deno.serve(handler);
export default handler;
