import {
  createServiceClient,
  handle,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

// Déconnexion : révoque réellement la session du JWT présenté
const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const { error } = await createServiceClient().auth.admin.signOut(ctx.token, 'local');
  if (error) console.error('[auth-logout]', error.message);
  return jsonResponse({ success: true });
});

Deno.serve(handler);
export default handler;
