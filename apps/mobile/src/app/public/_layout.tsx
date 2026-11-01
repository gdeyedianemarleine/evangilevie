import React from 'react';
import { Stack } from 'expo-router';
import { colors } from '../../lib/theme';

export default function PublicLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: {
          backgroundColor: colors.canvas,
        },
      }}
    >
      <Stack.Screen name="index" options={{ contentStyle: { backgroundColor: colors.midnight } }} />
    </Stack>
  );
}
