import { review } from './review';
import { db, throwIfError } from './postgrest';
import { AppError } from './errors';

export type PrayerFilter = 'all' | 'mine' | 'prayed';
export type Support = 'pray' | 'like' | 'amen' | 'heart';
export type Prayer = Record<Support, number> & {
  id: number;
  subject: string;
  body: string;
  created_at: string;
  mine: boolean;
  selected: Support[];
};
export type PrayerPage = { items: Prayer[]; total: number; next: number | null };

async function invoke<T>(fn: string, args: Record<string, unknown>) {
  const result = await db.rpc<T>(fn, args);
  if (result.error?.code === 'PGRST202')
    throw new AppError('Le mur de prière doit être activé sur le serveur Supabase.');
  const data = throwIfError(result);
  if (data == null) throw new AppError('Réponse incomplète. Actualisez le mur.');
  return data;
}

export async function loadPrayers(filter: PrayerFilter, before: number | null) {
  const page = await invoke<PrayerPage>('prayer_wall', { p_filter: filter, p_before: before });
  if (!Array.isArray(page.items) || !Number.isInteger(page.total))
    throw new AppError('Liste de prières indisponible.');
  return page;
}

export function validatePrayer(subject: string, body: string) {
  if (subject.trim().length < 3 || subject.trim().length > 100)
    return 'Le sujet doit contenir entre 3 et 100 caractères.';
  if (body.trim().length < 5 || body.trim().length > 1000)
    return 'La demande doit contenir entre 5 et 1 000 caractères.';
  return null;
}

export async function publishPrayer(token: string, subject: string, body: string) {
  const error = validatePrayer(subject, body);
  if (error) throw new AppError(error);
  const { id } = await review({ kind: 'Prière', token, subject: subject.trim(), body: body.trim() });
  if (!Number.isSafeInteger(id) || id < 1)
    throw new AppError('Publication non confirmée. Actualisez le mur.');
  return id;
}

export async function changeSupport(id: number, kind: Support, active: boolean) {
  const ok = await invoke<boolean>('set_prayer_support', { p_id: id, p_kind: kind, p_active: active });
  if (ok !== true) throw new AppError('Ce sujet n’est plus disponible.');
}

export async function removePrayer(id: number) {
  if ((await invoke<boolean>('remove_prayer', { p_id: id })) !== true)
    throw new AppError('Suppression refusée ou sujet déjà retiré.');
}
