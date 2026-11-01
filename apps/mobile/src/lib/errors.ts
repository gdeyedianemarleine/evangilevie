// ====================================================================
// ÉVANGILE CONNECT — ERREURS APPLICATIVES
// Normalise les erreurs réseau / PostgREST / GoTrue en messages
// compréhensibles (français) pour l'utilisateur. Logique pure.
// ====================================================================

export class AppError extends Error {
  code?: string;
  status?: number;
  isNetwork: boolean;

  constructor(message: string, opts: { code?: string; status?: number; isNetwork?: boolean } = {}) {
    super(message);
    this.name = 'AppError';
    this.code = opts.code;
    this.status = opts.status;
    this.isNetwork = Boolean(opts.isNetwork);
  }
}

export function isNetworkError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof AppError) return err.isNetwork;
  const message = String((err as { message?: string })?.message ?? err).toLowerCase();
  return (
    message.includes('network request failed') ||
    message.includes('failed to fetch') ||
    message.includes('networkerror') ||
    message.includes('load failed') ||
    message.includes('timeout') ||
    message.includes('enotfound')
  );
}

const KNOWN_MESSAGES: Array<[RegExp, string]> = [
  [/invalid login credentials/i, 'Identifiants incorrects. Vérifiez votre e-mail et votre mot de passe.'],
  [/email not confirmed/i, "Votre adresse e-mail n'est pas encore confirmée. Consultez votre boîte de réception."],
  [/user already registered|already been registered|user_already_exists/i, 'Un compte existe déjà avec cet identifiant.'],
  [/token has expired|otp.*(expired|invalid)|invalid.*otp/i, 'Code invalide ou expiré. Demandez un nouveau code.'],
  [/password should be at least/i, 'Le mot de passe doit comporter au moins 6 caractères.'],
  [/phone signups are disabled|phone_provider_disabled/i, "L'inscription par téléphone n'est pas activée. Utilisez une adresse e-mail."],
  [/rate limit|too many requests/i, 'Trop de tentatives. Patientez quelques instants avant de réessayer.'],
  [/row-level security|permission denied|42501/i, "Vous n'avez pas les droits nécessaires pour cette action."],
  [/duplicate key|23505/i, 'Cet élément existe déjà.'],
  [/violates foreign key|23503/i, 'Élément lié introuvable ou supprimé.'],
  [/violates check constraint|23514/i, 'Valeur non autorisée par les règles de la plateforme.'],
  [/jwt expired|invalid jwt|401/i, 'Votre session a expiré. Veuillez vous reconnecter.'],
  [/database error (querying schema|finding user)/i, 'Synchronisation du schéma Auth requise sur Supabase (exécutez la migration 20261025000001). Vous pouvez continuer en mode découverte.'],
];

/** Message lisible pour l'utilisateur, quel que soit le type d'erreur. */
export function toUserMessage(err: unknown, fallback = 'Une erreur inattendue est survenue.'): string {
  if (!err) return fallback;
  if (isNetworkError(err)) {
    return 'Connexion impossible. Vérifiez votre accès Internet puis réessayez.';
  }
  const raw =
    typeof err === 'string'
      ? err
      : String((err as { message?: string; error_description?: string })?.message ??
          (err as { error_description?: string })?.error_description ??
          '');
  const code = (err as { code?: string })?.code;
  for (const [pattern, message] of KNOWN_MESSAGES) {
    if (pattern.test(raw) || (code && pattern.test(code))) return message;
  }
  return raw.trim() ? raw : fallback;
}
