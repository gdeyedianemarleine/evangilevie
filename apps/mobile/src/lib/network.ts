// ====================================================================
// ÉVANGILE CONNECT — ÉTAT DU RÉSEAU (SANS DÉPENDANCE NATIVE)
// - Web : événements navigator online/offline.
// - Natif : sonde légère du point de santé Supabase (/auth/v1/health)
//   à intervalle adaptatif + au retour au premier plan.
// Synchronisé avec TanStack Query (onlineManager / focusManager) pour
// suspendre les requêtes hors ligne et relancer au retour du réseau.
// ====================================================================

import { AppState, Platform } from 'react-native';
import { focusManager, onlineManager } from '@tanstack/react-query';
import { supabaseAnonKey, supabaseUrl } from './config';

let started = false;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Échecs consécutifs de la sonde (une connexion mobile lente échoue ponctuellement). */
let consecutiveFailures = 0;

async function probe(): Promise<boolean> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeout = setTimeout(() => controller?.abort(), 10000);
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/health`, {
      method: 'GET',
      headers: { apikey: supabaseAnonKey },
      signal: controller?.signal,
    });
    return res.status > 0;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

async function check() {
  const reachable = await probe();
  if (reachable) {
    consecutiveFailures = 0;
    onlineManager.setOnline(true);
    schedule(45000);
    return;
  }
  consecutiveFailures += 1;
  // Un seul échec (réseau mobile lent, changement d'antenne) ne suffit pas :
  // on revérifie vite et on ne passe « hors ligne » qu'au deuxième échec.
  if (consecutiveFailures >= 2) onlineManager.setOnline(false);
  schedule(consecutiveFailures >= 2 ? 8000 : 3000);
}

function schedule(delay: number) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(check, delay);
}

/** Démarre la surveillance réseau (idempotent). */
export function startNetworkMonitoring() {
  if (started) return;
  started = true;

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      onlineManager.setEventListener((setOnline) => {
        const on = () => setOnline(true);
        const off = () => setOnline(false);
        window.addEventListener('online', on);
        window.addEventListener('offline', off);
        return () => {
          window.removeEventListener('online', on);
          window.removeEventListener('offline', off);
        };
      });
    }
    return;
  }

  // Natif : la sonde pilote l'état en ligne.
  onlineManager.setEventListener(() => () => undefined);
  focusManager.setEventListener((handleFocus) => {
    const sub = AppState.addEventListener('change', (state) => {
      const active = state === 'active';
      handleFocus(active);
      if (active) check();
    });
    return () => sub.remove();
  });
  check();
}

/** Force une vérification immédiate (bouton « Réessayer »). */
export function recheckNetwork(): Promise<void> {
  if (Platform.OS === 'web') {
    onlineManager.setOnline(typeof navigator === 'undefined' ? true : navigator.onLine !== false);
    return Promise.resolve();
  }
  return check();
}
