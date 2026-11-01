// ====================================================================
// ÉVANGILE CONNECT — BARRE D'ONGLETS DU MEMBRE (maquette 1 & Responsive)
// Accueil · Bible · Média · Événements · Menu.
// Responsive : barre compacte sur mobile, pilules larges sur tablette / bureau.
// ====================================================================

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, BookOpen, Tv, CalendarDays, Menu, IconComponent } from '../icons';
import { colors, fonts } from '../../lib/theme';
import { useResponsive } from '../../lib/responsive';
import { PressableScale } from '../motion/PressableScale';

/** Hauteur de la barre hors zone de sécurité (utilisée par le mini-lecteur). */
export const MAIN_TAB_BAR_HEIGHT = 62;

export const MAIN_TABS: ReadonlyArray<{ name: string; label: string; a11y: string; Icon: IconComponent }> = [
  { name: 'index', label: 'Accueil', a11y: 'Accueil', Icon: Home },
  { name: 'bible', label: 'Bible', a11y: 'Bible', Icon: BookOpen },
  { name: 'media', label: 'Média', a11y: 'Média : prédications, enseignements et directs', Icon: Tv },
  { name: 'events', label: 'Événements', a11y: 'Événements à venir', Icon: CalendarDays },
  { name: 'menu', label: 'Menu', a11y: 'Menu', Icon: Menu },
];

export const MainTabBar: React.FC<BottomTabBarProps> = ({ state, navigation }) => {
  const insets = useSafeAreaInsets();
  const { isDesktop, isTablet } = useResponsive();
  const activeName = state.routes[state.index]?.name;
  // Les sections ouvertes depuis le menu (personnes, suivis, profil…) mettent « Menu » en évidence.
  const highlighted = MAIN_TABS.some((t) => t.name === activeName) ? activeName : 'menu';

  const isWide = isDesktop || isTablet;

  return (
    <View
      style={[
        styles.bar,
        isWide && styles.barWide,
        { paddingBottom: insets.bottom, height: MAIN_TAB_BAR_HEIGHT + insets.bottom },
      ]}
      accessibilityRole="tablist"
    >
      <View style={[styles.inner, isWide && styles.innerWide]}>
        {MAIN_TABS.map(({ name, label, a11y, Icon }) => {
          const route = state.routes.find((r) => r.name === name);
          if (!route) return <View key={name} style={styles.item} />;
          const focused = highlighted === name;
          const isCurrentRoute = activeName === name;
          const color = focused ? colors.primary : '#6B7486';
          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!isCurrentRoute && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          };
          return (
            <PressableScale
              key={name}
              onPress={onPress}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
              scaleTo={0.9}
              style={[
                styles.item,
                isWide && styles.itemWide,
                focused && isWide && styles.itemWideActive,
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected: isCurrentRoute }}
              accessibilityLabel={a11y}
            >
              <Icon size={isWide ? 22 : 25} color={color} fill={focused ? colors.primary : undefined} />
              <Text
                style={[
                  styles.label,
                  isWide && styles.labelWide,
                  { color },
                  focused && styles.labelActive,
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                maxFontSizeMultiplier={1.15}
              >
                {label}
              </Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  barWide: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: -2 },
    shadowRadius: 8,
    elevation: 3,
  },
  inner: { flexDirection: 'row', width: '100%', maxWidth: 720, alignSelf: 'center' },
  innerWide: {
    maxWidth: 960,
    paddingHorizontal: 16,
    justifyContent: 'center',
    gap: 8,
  },
  item: {
    flex: 1,
    height: MAIN_TAB_BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 2,
  },
  itemWide: {
    flex: 0,
    minWidth: 110,
    flexDirection: 'row',
    height: 48,
    borderRadius: 24,
    gap: 8,
    paddingHorizontal: 14,
    marginVertical: 7,
  },
  itemWideActive: {
    backgroundColor: '#EFF6FF',
  },
  label: { fontFamily: fonts.semiBold, fontSize: 11.5, textAlign: 'center' },
  labelWide: { fontSize: 13 },
  labelActive: { fontFamily: fonts.extraBold },
});
