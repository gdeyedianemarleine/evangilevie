import {
  createAnonClient,
  errorResponse,
  handle,
  isEmail,
  jsonResponse,
  readJson
} from '../_shared/helpers.ts';

// Réinitialisation du mot de passe. Réponse identique que le compte existe ou non (anti-énumération).
const handler = handle(['POST'], async (req) => {
  const body = await readJson<{ email?: string }>(req);
  if (body instanceof Response) return body;
  if (!isEmail(body.email)) return errorResponse('E-mail invalide', 400, 'INVALID_INPUT');
  const redirectTo = Deno.env.get('PASSWORD_RESET_REDIRECT_URL') ?? undefined;
  const { error } = await createAnonClient().auth.resetPasswordForEmail(body.email.trim().toLowerCase(), { redirectTo });
  if (error) console.error('[auth-reset-password]', error.message);
  return jsonResponse({ success: true });
});

Deno.serve(handler);
export default handler;
