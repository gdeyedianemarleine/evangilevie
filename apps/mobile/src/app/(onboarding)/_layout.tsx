import React from 'react';
import { Stack } from 'expo-router';
import { colors } from '../../lib/theme';

export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: {
          backgroundColor: colors.canvas,
        },
        animation: 'slide_from_right',
      }}
    >
      {/* Parcours actuel : 4 écrans photo (maquettes 2026) */}
      <Stack.Screen name="intro" options={{ contentStyle: { backgroundColor: colors.midnight }, animation: 'fade' }} />
      {/* Anciens écrans conservés (plus atteints par le splash) */}
      <Stack.Screen name="welcome" />
      <Stack.Screen name="word-of-god" />
      <Stack.Screen name="grow-together" />
      <Stack.Screen name="share-hope" />
      <Stack.Screen name="features" />
      <Stack.Screen name="permissions" />
    </Stack>
  );
}
