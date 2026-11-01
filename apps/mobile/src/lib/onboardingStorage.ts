import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY_HAS_LAUNCHED = 'evangile_connect_has_launched';
const KEY_HAS_COMPLETED_ONBOARDING = 'evangile_connect_onboarding_completed';

// In web environment or when SecureStore is unavailable, fallback to memory storage
const memoryStore: Record<string, string> = {};

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return localStorage.getItem(key);
    } catch {
      return memoryStore[key] || null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return memoryStore[key] || null;
  }
}

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      localStorage.setItem(key, value);
    } catch {
      memoryStore[key] = value;
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    memoryStore[key] = value;
  }
}

/**
 * Indique si c'est le tout premier lancement de l'application.
 * Utilisé pour imposer le délai minimum de 7 secondes sur le Splash Screen animé.
 */
export async function isFirstLaunch(): Promise<boolean> {
  const value = await getItem(KEY_HAS_LAUNCHED);
  return value !== 'true';
}

/**
 * Enregistre que l'application a déjà été lancée au moins une fois.
 */
export async function markAsLaunched(): Promise<void> {
  await setItem(KEY_HAS_LAUNCHED, 'true');
}

/**
 * Indique si l'utilisateur a déjà complété ou passé l'onboarding visuel.
 */
export async function hasCompletedOnboarding(): Promise<boolean> {
  const value = await getItem(KEY_HAS_COMPLETED_ONBOARDING);
  return value === 'true';
}

/**
 * Marque l'onboarding comme complété.
 */
export async function markOnboardingCompleted(): Promise<void> {
  await setItem(KEY_HAS_COMPLETED_ONBOARDING, 'true');
}

/**
 * Réinitialise l'état d'onboarding (pour tests ou déconnexion totale).
 */
export async function resetOnboardingState(): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      localStorage.removeItem(KEY_HAS_LAUNCHED);
      localStorage.removeItem(KEY_HAS_COMPLETED_ONBOARDING);
    } catch {}
  } else {
    try {
      await SecureStore.deleteItemAsync(KEY_HAS_LAUNCHED);
      await SecureStore.deleteItemAsync(KEY_HAS_COMPLETED_ONBOARDING);
    } catch {}
  }
  delete memoryStore[KEY_HAS_LAUNCHED];
  delete memoryStore[KEY_HAS_COMPLETED_ONBOARDING];
}
