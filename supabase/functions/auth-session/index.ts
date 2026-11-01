import {
  handle,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

const handler = handle(['GET'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const { user } = ctx;
  return jsonResponse({
    user: {
      id: user.id,
      email: user.email,
      full_name: user.user_metadata?.full_name,
      avatar_url: user.user_metadata?.avatar_url,
    },
  });
});

Deno.serve(handler);
export default handler;
