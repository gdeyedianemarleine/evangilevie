import React, { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { onlineManager, useQuery } from '@tanstack/react-query';
import { useAuth } from '../../hooks/useAuth';
import { qk } from '../../hooks/queries';
import { getMyChurchFollowUps } from '../../lib/spaceData';
import { syncSpaceData } from '../../lib/sync';
import { MiniPlayer } from '../../components/media/MiniPlayer';
import { SpaceTabBar } from '../../components/navigation/SpaceTabBar';
import { colors } from '../../lib/theme';

/**
 * Espace personnel : accessible à tout utilisateur connecté, AVEC OU SANS
 * église. Le code d'église n'est requis que pour administrer une communauté.
 *  - Fil public : contenus publics de toutes les églises ;
 *  - Mon église : messages du département d'évangélisation (personne rencontrée) ;
 *  - Bible et profil.
 */
export default function SpaceLayout() {
  const { session, user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !session) router.replace('/(auth)/login');
  }, [loading, session, router]);

  // Hors ligne : précharge toutes les données de l'espace au démarrage et au retour du réseau.
  useEffect(() => {
    if (!user?.id) return;
    const userId = user.id;
    syncSpaceData(userId, { force: true }).catch(() => undefined);
    return onlineManager.subscribe((online) => {
      if (online) syncSpaceData(userId, { force: true }).catch(() => undefined);
    });
  }, [user?.id]);

  const links = useQuery({
    queryKey: qk.myFollowUpLinks(user?.id),
    queryFn: getMyChurchFollowUps,
    enabled: Boolean(user?.id),
    refetchInterval: 60000,
  });
  const unread = (links.data ?? []).reduce((sum, l) => sum + (l.unread_count ?? 0), 0);

  if (!session) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <Tabs
        tabBar={(props) => <SpaceTabBar {...props} unread={unread} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.canvas } }}
      >
        <Tabs.Screen name="index" options={{ title: 'Fil public' }} />
        <Tabs.Screen name="church" options={{ title: 'Mon église' }} />
        <Tabs.Screen name="bible" options={{ title: 'Bible' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profil' }} />

        {/* Sections accessibles depuis le fil et le profil (hors barre) */}
        <Tabs.Screen name="sermons" options={{ title: 'Prédications', href: null }} />
        <Tabs.Screen name="growth" options={{ title: 'Croissance spirituelle', href: null }} />
        <Tabs.Screen name="courses" options={{ title: 'Cours bibliques', href: null }} />
        <Tabs.Screen name="course/[id]" options={{ title: 'Cours', href: null }} />
        <Tabs.Screen name="settings" options={{ title: 'Paramètres', href: null }} />
      </Tabs>
      <MiniPlayer />
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center' },
});

// Erreur de rendu : écran récupérable au lieu d'une fermeture de l'application.
export { RouteErrorBoundary as ErrorBoundary } from '../../components/layout/RouteErrorBoundary';
