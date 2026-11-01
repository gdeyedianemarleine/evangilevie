// ====================================================================
// ÉVANGILE CONNECT — BARRE D'ONGLETS DE L'ESPACE PERSONNEL
// Utilisateurs sans église : Fil public · Mon église · Bible · Profil.
// Même langage visuel que la barre de l'espace église (SocialTabBar).
// ====================================================================

import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, MessageCircle, BookOpen } from '../icons';
import { colors, iconStroke } from '../../lib/theme';
import { useAuth } from '../../hooks/useAuth';
import { PressableScale } from '../motion/PressableScale';
import { GradientAvatar } from '../visuals/Gradient';
import { TAB_BAR_HEIGHT } from './SocialTabBar';

const VISIBLE_TABS = ['index', 'church', 'bible', 'profile'] as const;

const LABELS: Record<string, string> = {
  index: 'Fil public',
  church: 'Mon église : messages de mon accompagnement',
  bible: 'Bible',
  profile: 'Mon profil',
};

export const SpaceTabBar: React.FC<BottomTabBarProps & { unread?: number }> = ({ state, navigation, unread = 0 }) => {
  const insets = useSafeAreaInsets();
  const { profile, user } = useAuth();
  const activeName = state.routes[state.index]?.name;
  const name = profile?.full_name || user?.user_metadata?.full_name || user?.email || 'Moi';

  const renderIcon = (routeName: string, focused: boolean) => {
    const color = colors.textPrimary;
    const strokeWidth = focused ? iconStroke.active : iconStroke.regular;
    switch (routeName) {
      case 'index':
        return <Home size={26} color={color} strokeWidth={strokeWidth} fill={focused ? colors.textPrimary : 'transparent'} />;
      case 'church':
        return (
          <View>
            <MessageCircle size={26} color={color} strokeWidth={strokeWidth} fill={focused ? colors.primaryLight : 'transparent'} />
            {unread > 0 ? <View style={styles.dot} /> : null}
          </View>
        );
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
            scaleTo={0.86}
            style={styles.item}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={key === 'church' && unread > 0 ? `${LABELS[key]} (${unread} non lu${unread > 1 ? 's' : ''})` : LABELS[key]}
          >
            {renderIcon(key, focused)}
          </PressableScale>
        );
      })}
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
  dot: {
    position: 'absolute',
    top: -1,
    right: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.error,
    borderWidth: 2,
    borderColor: colors.canvas,
  },
  avatarWrap: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  avatarWrapActive: { borderColor: colors.textPrimary },
});
