// ====================================================================
// ÉVANGILE CONNECT — BARRE D'ONGLETS MINIMALISTE
// 4 destinations + bouton central de création rapide. Icônes fines au
// repos, pleines / plus épaisses à l'état actif. Les autres routes des
// onglets restent accessibles (masquées de la barre).
// ====================================================================

import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Search, PlusSquare, BookOpen } from '../icons';
import { colors, iconStroke } from '../../lib/theme';
import { useAuth } from '../../hooks/useAuth';
import { PressableScale } from '../motion/PressableScale';
import { GradientAvatar } from '../visuals/Gradient';
import { CreateActionSheet } from './CreateActionSheet';

/** Hauteur de la barre hors zone de sécurité (utilisée par le mini-lecteur). */
export const TAB_BAR_HEIGHT = 54;

const VISIBLE_TABS = ['index', 'people', 'create', 'bible', 'profile'] as const;

const LABELS: Record<string, string> = {
  index: 'Accueil',
  people: 'Personnes rencontrées et recherche',
  bible: 'Bible',
  profile: 'Mon profil',
};

export const SocialTabBar: React.FC<BottomTabBarProps> = ({ state, navigation }) => {
  const insets = useSafeAreaInsets();
  const { profile, user } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);
  const activeName = state.routes[state.index]?.name;
  const name = profile?.full_name || user?.user_metadata?.full_name || user?.email || 'Moi';

  const renderIcon = (routeName: string, focused: boolean) => {
    const color = colors.textPrimary;
    const strokeWidth = focused ? iconStroke.active : iconStroke.regular;
    switch (routeName) {
      case 'index':
        return <Home size={26} color={color} strokeWidth={strokeWidth} fill={focused ? colors.textPrimary : 'transparent'} />;
      case 'people':
        return <Search size={26} color={color} strokeWidth={focused ? 2.8 : iconStroke.regular} />;
      case 'bible':
        return <BookOpen size={26} color={color} strokeWidth={strokeWidth} fill={focused ? colors.goldLight : 'transparent'} />;
      case 'profile':
        return (
          <View style={[styles.avatarWrap, focused && styles.avatarWrapActive]}>
            <GradientAvatar name={name} size={26} />
          </View>
        );
      default:
        return null;
    }
  };

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom, height: TAB_BAR_HEIGHT + insets.bottom }]} accessibilityRole="tablist">
      {VISIBLE_TABS.map((key) => {
        if (key === 'create') {
          return (
            <PressableScale
              key="create"
              onPress={() => setCreateOpen(true)}
              scaleTo={0.86}
              style={styles.item}
              accessibilityRole="button"
              accessibilityLabel="Créer : rencontre, campagne, suivi, équipe ou verset"
            >
              <PlusSquare size={27} color={colors.textPrimary} strokeWidth={iconStroke.regular} />
            </PressableScale>
          );
        }
        const route = state.routes.find((r) => r.name === key);
        if (!route) return <View key={key} style={styles.item} />;
        const focused = activeName === key;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };
        return (
          <PressableScale
            key={key}
            onPress={onPress}
            onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            scaleTo={0.86}
            style={styles.item}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={LABELS[key]}
          >
            {renderIcon(key, focused)}
          </PressableScale>
        );
      })}
      <CreateActionSheet visible={createOpen} onClose={() => setCreateOpen(false)} />
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.canvas,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  item: { flex: 1, height: TAB_BAR_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  avatarWrap: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  avatarWrapActive: { borderColor: colors.textPrimary },
});
