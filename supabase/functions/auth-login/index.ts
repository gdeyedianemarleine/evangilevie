import {
  createAnonClient,
  errorResponse,
  handle,
  isEmail,
  jsonResponse,
  readJson
} from '../_shared/helpers.ts';

// Connexion e-mail/téléphone + mot de passe (client ANON : aucune clé serveur exposée)
const handler = handle(['POST'], async (req) => {
  const body = await readJson<{ email?: string; phone?: string; password?: string }>(req);
  if (body instanceof Response) return body;
  const { email, phone, password } = body;
  if (typeof password !== 'string' || !password || (!email && !phone)) {
    return errorResponse('E-mail (ou téléphone) et mot de passe requis', 400, 'INVALID_INPUT');
  }
  if (email && !isEmail(email)) return errorResponse('E-mail invalide', 400, 'INVALID_INPUT');

  const credentials = email
    ? { email: email.trim().toLowerCase(), password }
    : { phone: String(phone).trim(), password };
  const { data, error } = await createAnonClient().auth.signInWithPassword(credentials);
  if (error || !data.session) {
    // Message générique : ne révèle pas si le compte existe
    return errorResponse('Identifiants invalides', 401, 'INVALID_CREDENTIALS');
  }
  return jsonResponse({ user: data.user, session: data.session });
});

Deno.serve(handler);
export default handler;
