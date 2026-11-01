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

// Gestion des membres d'un groupe : { group_id, user_id, action: 'add' | 'remove' | 'update', role_in_group? }
// RLS : administrateur ou responsable du groupe (un membre peut se retirer lui-même).
// Le trigger d'intégrité refuse un utilisateur qui n'est pas membre actif de la même église.
const ROLES = ['participant', 'leader', 'co_leader', 'responsable'];

const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;
  if (!isUuid(body.group_id) || !isUuid(body.user_id)) return errorResponse('group_id et user_id requis', 400, 'INVALID_INPUT');
  const action = body.action as string;
  const role = cleanString(body.role_in_group, 50) ?? 'participant';
  if (!ROLES.includes(role)) return errorResponse('role_in_group invalide', 400, 'INVALID_INPUT');

  const { data: group, error: groupError } = await ctx.db
    .from('evangelism_groups')
    .select('id, church_id')
    .eq('id', body.group_id as string)
    .maybeSingle();
  if (groupError) return dbErrorResponse(groupError);
  if (!group) return errorResponse('Groupe introuvable', 404, 'NOT_FOUND');

  if (action === 'add') {
    const { data, error } = await ctx.db
      .from('group_members')
      .upsert(
        { group_id: group.id, church_id: group.church_id, user_id: body.user_id, role_in_group: role,
          status: 'active', left_at: null, added_by: ctx.user.id },
        { onConflict: 'group_id,user_id' },
      )
      .select()
      .single();
    if (error) return dbErrorResponse(error, 'Impossible d\'ajouter le membre');
    return jsonResponse(data);
  }
  if (action === 'update') {
    const { data, error } = await ctx.db
      .from('group_members')
      .update({ role_in_group: role })
      .eq('group_id', group.id)
      .eq('user_id', body.user_id as string)
      .select()
      .maybeSingle();
    if (error) return dbErrorResponse(error, 'Impossible de modifier le membre');
    if (!data) return errorResponse('Membre introuvable ou non autorisé', 404, 'NOT_FOUND');
    return jsonResponse(data);
  }
  if (action === 'remove') {
    // Historique conservé : le membre passe au statut « left » (admin / responsable)
    const { data, error } = await ctx.db
      .from('group_members')
      .update({ status: 'left', left_at: new Date().toISOString() })
      .eq('group_id', group.id)
      .eq('user_id', body.user_id as string)
      .select();
    if (error) return dbErrorResponse(error, 'Impossible de retirer le membre');
    if (data?.length) return jsonResponse({ removed: true, history_kept: true });
    // Un membre peut quitter lui-même le groupe (politique DELETE dédiée)
    if (body.user_id === ctx.user.id) {
      const { data: deleted, error: delError } = await ctx.db
        .from('group_members')
        .delete()
        .eq('group_id', group.id)
        .eq('user_id', ctx.user.id)
        .select();
      if (delError) return dbErrorResponse(delError, 'Impossible de quitter le groupe');
      if (deleted?.length) return jsonResponse({ removed: true, history_kept: false });
    }
    return errorResponse('Membre introuvable ou non autorisé', 404, 'NOT_FOUND');
  }
  return errorResponse("action invalide (add | remove | update)", 400, 'INVALID_INPUT');
});

Deno.serve(handler);
export default handler;
