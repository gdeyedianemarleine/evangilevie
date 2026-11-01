import React from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { colors } from '../../../lib/theme';
import { MiniPlayer } from '../../../components/media/MiniPlayer';
import { MainTabBar, MAIN_TAB_BAR_HEIGHT } from '../../../components/navigation/MainTabBar';

/**
 * Navigation principale du membre (maquette 1) :
 * Accueil · Bible · Média · Événements · Menu.
 * Les autres sections (personnes, suivis, équipes, campagnes, profil,
 * tableau de bord) restent des routes à part entière, ouvertes depuis
 * l'onglet « Menu » ou le tiroir ☰ de l'accueil (href: null).
 */
export default function TabsLayout() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <Tabs
        tabBar={(props) => <MainTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: colors.canvas },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Accueil' }} />
        <Tabs.Screen name="bible" options={{ title: 'Bible' }} />
        <Tabs.Screen name="media" options={{ title: 'Média' }} />
        <Tabs.Screen name="events" options={{ title: 'Événements' }} />
        <Tabs.Screen name="menu" options={{ title: 'Menu' }} />

        {/* Sections accessibles depuis le menu (hors barre) */}
        <Tabs.Screen name="people" options={{ title: 'Personnes', href: null }} />
        <Tabs.Screen name="profile" options={{ title: 'Profil', href: null }} />
        <Tabs.Screen name="activities" options={{ title: 'Activités', href: null }} />
        <Tabs.Screen name="campaigns" options={{ title: 'Campagnes', href: null }} />
        <Tabs.Screen name="groups" options={{ title: 'Équipes', href: null }} />
        <Tabs.Screen name="dashboard" options={{ title: 'Tableau de bord', href: null }} />
      </Tabs>

      {/* MINI-LECTEUR AUDIO FLOTTANT PERSISTANT */}
      <MiniPlayer tabBarHeight={MAIN_TAB_BAR_HEIGHT} />
    </View>
  );
}
