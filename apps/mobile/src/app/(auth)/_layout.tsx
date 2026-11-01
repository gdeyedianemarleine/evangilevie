import React from 'react';
import { Stack } from 'expo-router';
import { colors } from '../../lib/theme';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.canvas,
        },
        headerTintColor: colors.midnight,
        headerShadowVisible: false,
        headerTitle: '',
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="register" options={{ headerShown: false }} />
      <Stack.Screen name="verify-code" options={{ headerShown: false }} />
      <Stack.Screen name="select-profile" options={{ headerShown: false }} />
      <Stack.Screen name="select-church" options={{ headerShown: false }} />
      <Stack.Screen name="forgot-password" options={{ headerShown: false }} />
      <Stack.Screen name="loading-session" options={{ headerShown: false }} />
      <Stack.Screen name="create-church" options={{ headerShown: false }} />
    </Stack>
  );
}
