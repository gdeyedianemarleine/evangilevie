import React, { useEffect } from 'react';
import { Stack, useRouter } from 'expo-router';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { useAuth } from '../../hooks/useAuth';
import { useChurch } from '../../hooks/useChurch';
import { colors } from '../../lib/theme';

export default function AppLayout() {
  const { session, loading: authLoading } = useAuth();
  const { activeChurch, loading: churchLoading } = useChurch();
  const router = useRouter();

  // Navigation ouverte : accueil accessible aux membres et visiteurs

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="church/settings"
        options={{ headerShown: false, presentation: 'card' }}
      />
      <Stack.Screen
        name="church/members"
        options={{ headerShown: false, presentation: 'card' }}
      />
      <Stack.Screen name="person/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="campaign/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="group/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="follow-ups" options={{ headerShown: false }} />
      <Stack.Screen name="evangelized-messages" options={{ headerShown: false }} />
      <Stack.Screen name="announcements" options={{ headerShown: false }} />
      <Stack.Screen name="notifications" options={{ headerShown: false }} />
      <Stack.Screen name="calendar" options={{ headerShown: false }} />
      <Stack.Screen name="pastoral-care" options={{ headerShown: false }} />
      <Stack.Screen name="resources-giving" options={{ headerShown: false }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

// Erreur de rendu : écran récupérable au lieu d'une fermeture de l'application.
export { RouteErrorBoundary as ErrorBoundary } from '../../components/layout/RouteErrorBoundary';
