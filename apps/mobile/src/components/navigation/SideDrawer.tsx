// ====================================================================
// ÉVANGILE CONNECT — MENU LATÉRAL ☰ (maquette 4)
// En-tête bleu nuit (photo, nom, rôle), rubriques à icône avec chevron
// (Accueil en surbrillance, pastille rouge sur Messages), séparateur,
// « Se déconnecter » en rouge. Les rubriques suivent les permissions ;
// « Toutes les rubriques » ouvre le menu complet (outils par rôle).
// ====================================================================

import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppModal } from '../ui/AppModal';
import {
  BookOpen,
  CalendarDays,
  ChevronRight,
  Grid3x3,
  Home,
  LogOut,
  Megaphone,
  MessageCircle,
  Settings2,
  UserRound,
  Users,
  Video,
  type IconComponent,
} from '../icons';
import { GradientAvatar } from '../visuals/Gradient';
import { useAuth } from '../../hooks/useAuth';
import { usePermissions } from '../../hooks/usePermissions';
import { confirmAction } from '../../lib/confirm';
import type { Permission } from '../../lib/permissions';
import { colors, fonts } from '../../lib/theme';

const DANGER = '#E11D48';

interface DrawerItem {
  id: string;
  label: string;
  Icon: IconComponent;
  href: string;
  /** Au moins une de ces permissions (aucune = toujours visible). */
  requires?: Permission[];
  badge?: number;
}

export const MainMenuDrawer: React.FC<{
  visible: boolean;
  onClose: () => void;
  /** Conservé pour compatibilité (création rapide depuis le menu complet). */
  onOpenCreate?: () => void;
  /** Notifications et messages non lus (pastille rouge). */
  unreadCount?: number;
  /** Rubrique en surbrillance. */
  activeId?: string;
}> = ({ visible, onClose, unreadCount = 0, activeId = 'home' }) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { profile, user, signOut } = useAuth();
  const { can, roleBadge } = usePermissions();
  const panelWidth = Math.min(340, Math.round(width * 0.8));
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      slide.setValue(0);
      return;
    }
    Animated.timing(slide, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [visible, slide]);

  const name = profile?.full_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Mon compte';
  const avatarUrl: string | undefined = profile?.avatar_url || user?.user_metadata?.avatar_url || undefined;

  const items = useMemo<DrawerItem[]>(() => {
    const all: DrawerItem[] = [
      { id: 'home', label: 'Accueil', Icon: Home, href: '/(app)/(tabs)' },
      { id: 'community', label: 'Ma communauté', Icon: Users, href: '/(space)/church' },
      { id: 'events', label: 'Événements', Icon: CalendarDays, href: '/(app)/(tabs)/events', requires: ['calendar.view'] },
      { id: 'groups', label: 'Groupes', Icon: Users, href: '/(app)/(tabs)/groups', requires: ['groups.view'] },
      { id: 'bible', label: 'Bible', Icon: BookOpen, href: '/(app)/(tabs)/bible' },
      { id: 'media', label: 'Médias', Icon: Video, href: '/(app)/(tabs)/media', requires: ['media.view'] },
      { id: 'announcements', label: 'Annonces', Icon: Megaphone, href: '/(app)/announcements', requires: ['announcements.view'] },
      { id: 'messages', label: 'Messages', Icon: MessageCircle, href: '/(app)/notifications', badge: unreadCount },
      { id: 'profile', label: 'Mon profil', Icon: UserRound, href: '/(app)/(tabs)/profile' },
      { id: 'settings', label: 'Paramètres', Icon: Settings2, href: '/(space)/settings' },
      { id: 'all', label: 'Toutes les rubriques', Icon: Grid3x3, href: '/(app)/(tabs)/menu' },
    ];
    return all.filter((it) => !it.requires || it.requires.some((p) => can(p)));
  }, [can, unreadCount]);

  const go = (href: string) => {
    onClose();
    if (href !== '/(app)/(tabs)') router.push(href as any);
  };

  const handleLogout = async () => {
    const ok = await confirmAction({
      title: 'Déconnexion',
      message: 'Voulez-vous vous déconnecter d’Évangile Connect ?',
      confirmLabel: 'Se déconnecter',
      destructive: true,
    });
    if (!ok) return;
    onClose();
    await signOut();
    router.replace('/public');
  };

  const translateX = slide.interpolate({ inputRange: [0, 1], outputRange: [-panelWidth, 0] });

  return (
    <AppModal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Animated.View style={[styles.panel, { width: panelWidth, transform: [{ translateX }] }]} accessibilityViewIsModal>
          <View style={[styles.head, { paddingTop: insets.top + 22 }]}>
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatar} accessibilityIgnoresInvertColors />
            ) : (
              <View style={styles.avatarRing}>
                <GradientAvatar name={name} size={58} />
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {name}
              </Text>
              <Text style={styles.role} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {roleBadge}
              </Text>
            </View>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 10, paddingTop: 12, paddingBottom: 12 }}
            showsVerticalScrollIndicator={false}
          >
            {items.map(({ id, label, Icon, href, badge }) => {
              const active = id === activeId;
              return (
                <Pressable
                  key={id}
                  onPress={() => go(href)}
                  style={({ pressed }) => [styles.item, active && styles.itemActive, pressed && styles.itemPressed]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={badge ? `${label}, ${badge} non lus` : label}
                >
                  <Icon size={22} color={active ? colors.primary : colors.midnight} />
                  <Text style={[styles.itemLabel, active && styles.itemLabelActive]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                    {label}
                  </Text>
                  {badge && badge > 0 ? (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
                    </View>
                  ) : null}
                  <ChevronRight size={18} color={active ? colors.primary : '#94A3B8'} />
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: insets.bottom + 18 }]}>
            <Pressable
              onPress={handleLogout}
              style={({ pressed }) => [styles.logout, pressed && styles.itemPressed]}
              accessibilityRole="button"
              accessibilityLabel="Se déconnecter"
            >
              <LogOut size={22} color={DANGER} />
              <Text style={styles.logoutText}>Se déconnecter</Text>
            </Pressable>
          </View>
        </Animated.View>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer le menu" />
      </View>
    </AppModal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(15,27,54,0.45)' },
  panel: {
    height: '100%',
    backgroundColor: colors.canvas,
    borderTopRightRadius: 22,
    borderBottomRightRadius: 22,
    overflow: 'hidden',
    elevation: 16,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 18,
    shadowOffset: { width: 4, height: 0 },
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.midnight,
    paddingHorizontal: 18,
    paddingBottom: 22,
  },
  avatar: { width: 62, height: 62, borderRadius: 31, borderWidth: 2, borderColor: '#FFFFFF' },
  avatarRing: { borderRadius: 33, borderWidth: 2, borderColor: '#FFFFFF' },
  name: { fontFamily: fonts.extraBold, fontSize: 17, color: '#FFFFFF' },
  role: { fontFamily: fonts.medium, fontSize: 13, color: 'rgba(255,255,255,0.8)', marginTop: 2 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginBottom: 2,
  },
  itemActive: { backgroundColor: '#EAF1FE' },
  itemPressed: { backgroundColor: '#F1F5F9' },
  itemLabel: { flex: 1, fontFamily: fonts.semiBold, fontSize: 15, color: colors.midnight },
  itemLabelActive: { fontFamily: fonts.extraBold, color: colors.primary },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: DANGER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.bold, fontSize: 11, color: '#FFFFFF' },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
    marginHorizontal: 16,
    paddingTop: 10,
  },
  logout: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 48, paddingHorizontal: 8, borderRadius: 12 },
  logoutText: { fontFamily: fonts.semiBold, fontSize: 15, color: DANGER },
});
