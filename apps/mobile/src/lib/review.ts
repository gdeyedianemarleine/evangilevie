import { getValidAccessToken } from './auth';
import { supabaseAnonKey, supabaseUrl } from './config';
import { fetchWithTimeout } from './http';
import { AppError } from './errors';

export function youtubeId(link: string) {
  try {
    const url = new URL(link.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const host = url.hostname.replace(/^(www\.|m\.)/, '');
    const id =
      host === 'youtu.be'
        ? url.pathname.slice(1)
        : host === 'youtube.com'
          ? url.pathname === '/watch'
            ? url.searchParams.get('v')
            : url.pathname.match(/^\/live\/([\w-]{11})$/)?.[1]
          : null;
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
export async function review(input: Record<string, unknown>) {
  const jwt = await getValidAccessToken();
  if (!jwt) throw new AppError('Reconnectez-vous pour continuer.');
  const result = await fetchWithTimeout(
    supabaseUrl + '/functions/v1/community-review',
    {
      method: 'POST',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: 'Bearer ' + jwt,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...input, consent: true }),
    },
    80000,
  );
  const data = await result.json().catch(() => null);
  if (!result.ok || !data)
    throw new AppError(
      typeof data?.error === 'string'
        ? data.error
        : 'Contrôle communautaire indisponible. Aucune publication confirmée.',
    );
  if (input.report ? typeof data.removed !== 'boolean' : !Number.isSafeInteger(data.id))
    throw new AppError('Opération non confirmée.');
  return data as { id: number; removed: boolean };
}
