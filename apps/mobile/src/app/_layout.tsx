import React from 'react';
import { View, ActivityIndicator, Platform } from 'react-native';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import {
  useFonts,
  Nunito_400Regular,
  Nunito_500Medium,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
} from '@expo-google-fonts/nunito';
import {
  Baloo2_600SemiBold,
  Baloo2_700Bold,
  Baloo2_800ExtraBold,
} from '@expo-google-fonts/baloo-2';
import { AuthContext, useAuthProvider } from '../hooks/useAuth';
import { ChurchContext, useChurchProvider } from '../hooks/useChurch';
import { MediaPlayerProvider } from '../context/MediaPlayerContext';
import { BrandingProvider } from '../context/BrandingContext';
import { FullAudioPlayerModal } from '../components/media/FullAudioPlayerModal';
import { colors, fonts } from '../lib/theme';
import { ICON_FONT_SOURCES } from '../components/icons';
import { ToastProvider } from '../components/ui/Toast';
import { PortalProvider } from '../components/ui/Portal';
import { OfflineBanner } from '../components/ui/OfflineBanner';
import { startNetworkMonitoring } from '../lib/network';
import { queryClient, persistOptions } from '../lib/queryClient';
import { startOutboxSync } from '../lib/outbox';

startNetworkMonitoring();
// Envois enregistrés hors ligne : renvoyés automatiquement au retour du réseau.
startOutboxSync();

function RootLayoutNav() {
  const authState = useAuthProvider();
  const churchState = useChurchProvider(authState);

  return (
    <AuthContext.Provider value={authState}>
      <ChurchContext.Provider value={churchState}>
        <BrandingProvider><MediaPlayerProvider><PortalProvider>
          <Stack
            screenOptions={{
              headerStyle: {
                backgroundColor: colors.surface,
              },
              headerTintColor: colors.midnight,
              headerTitleStyle: {
                fontFamily: fonts.heading,
                fontWeight: '700',
              },
              headerShadowVisible: false,
              contentStyle: {
                backgroundColor: colors.canvas,
              },
            }}
          >
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="splash" options={{ headerShown: false }} />
            <Stack.Screen name="(onboarding)" options={{ headerShown: false }} />
            <Stack.Screen name="public" options={{ headerShown: false }} />
            <Stack.Screen name="(auth)" options={{ headerShown: false }} />
            <Stack.Screen name="(app)" options={{ headerShown: false }} />
            <Stack.Screen name="(space)" options={{ headerShown: false }} />
          </Stack>
          <FullAudioPlayerModal />
          <OfflineBanner />
        </PortalProvider></MediaPlayerProvider></BrandingProvider>
      </ChurchContext.Provider>
    </AuthContext.Provider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Nunito_400Regular,
    Nunito_500Medium,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
    Baloo2_600SemiBold,
    Baloo2_700Bold,
    Baloo2_800ExtraBold,
    // Icônes Flaticon UIcons (contour + plein)
    ...ICON_FONT_SOURCES,
  });

  if (!fontsLoaded && !fontError && Platform.OS !== 'web') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.canvas }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
        <ToastProvider>
          <RootLayoutNav />
        </ToastProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  );
}
