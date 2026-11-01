import {
  cleanString,
  createAnonClient,
  errorResponse,
  handle,
  isEmail,
  jsonResponse,
  readJson
} from '../_shared/helpers.ts';

// Inscription : crée UNIQUEMENT un compte (aucun accès automatique à une église — règle métier n°1)
const handler = handle(['POST'], async (req) => {
  const body = await readJson<{ email?: string; phone?: string; password?: string; full_name?: string }>(req);
  if (body instanceof Response) return body;
  const { email, phone, password } = body;
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    return errorResponse('Le mot de passe doit contenir entre 8 et 72 caractères', 400, 'INVALID_INPUT');
  }
  if (!email && !phone) return errorResponse('E-mail ou téléphone requis', 400, 'INVALID_INPUT');
  if (email && !isEmail(email)) return errorResponse('E-mail invalide', 400, 'INVALID_INPUT');

  const fullName = cleanString(body.full_name, 255) ?? '';
  const { data, error } = email
    ? await createAnonClient().auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: { data: { full_name: fullName } },
      })
    : await createAnonClient().auth.signUp({
        phone: String(phone).trim(),
        password,
        options: { data: { full_name: fullName } },
      });
  if (error) return errorResponse('Inscription impossible : ' + error.message, 400, 'SIGNUP_FAILED');
  return jsonResponse({ user: data.user, session: data.session });
});

Deno.serve(handler);
export default handler;
