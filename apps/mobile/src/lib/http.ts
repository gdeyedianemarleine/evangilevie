// ====================================================================
// ÉVANGILE CONNECT — FETCH AVEC DÉLAI MAXIMAL
// Sans délai, une requête lancée pendant une coupure ou un changement
// de réseau (Wi-Fi ↔ 4G) peut rester en attente indéfiniment et bloquer
// un écran de chargement. Le délai la transforme en erreur réseau
// classique (gérée par isNetworkError / retry / bouton « Réessayer »).
// ====================================================================

export const REQUEST_TIMEOUT_MS = 15000;

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  if (typeof AbortController === 'undefined') return fetch(url, init);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (e: any) {
    if (controller.signal.aborted) {
      throw new Error('Network request failed (délai dépassé)');
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
