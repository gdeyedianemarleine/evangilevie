import React from 'react';
import { Redirect } from 'expo-router';

/**
 * ÉVANGILE CONNECT — ANCIEN ÉCRAN D'ACCUEIL DÉPRÉCIÉ
 * Redirection automatique et permanente vers le nouvel accueil officiel
 * style Facebook (Réseau social chrétien : cultes, témoignages, stories, versets).
 */
export default function LegacyHomeFeedScreen() {
  return <Redirect href="/(app)/(tabs)" />;
}
