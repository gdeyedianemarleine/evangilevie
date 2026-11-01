import React from 'react';
import { Redirect } from 'expo-router';

// Chaque ouverture passe par le démarrage animé (10 s), qui oriente ensuite
// vers la session, l'accueil public ou l'onboarding.
export default function Index() {
  return <Redirect href="/splash" />;
}
