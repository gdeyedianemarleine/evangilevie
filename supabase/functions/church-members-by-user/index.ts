import {
  createServiceClient,
  dbErrorResponse,
  handle,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

// Adhésions de l'utilisateur courant (y compris « pending »), avec l'église associée.
// Client serveur filtré STRICTEMENT sur user_id = utilisateur authentifié.
const handler = handle(['GET'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const { data, error } = await createServiceClient()
    .from('church_members')
    .select('id, church_id, user_id, role, status, created_at, church:churches (*)')
    .eq('user_id', ctx.user.id)
    .order('created_at', { ascending: true });
  if (error) return dbErrorResponse(error, 'Impossible de charger les adhésions');
  return jsonResponse(data ?? []);
});

Deno.serve(handler);
export default handler;
