// ====================================================================
// ÉVANGILE CONNECT — MENU PRINCIPAL PAR RÔLE (onglet « Menu » & tiroir ☰)
// Carte d'en-tête (avatar, nom, église active, badge du rôle), puis des
// SECTIONS construites depuis la matrice de permissions (src/lib/menuConfig.ts) :
//   Mon espace · Vie de l'église · Évangélisation · Communication ·
//   Administration de l'église · Déconnexion.
// Ce qui n'est pas permis au rôle courant n'est pas affiché.
// ====================================================================

import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
// Modale par portail : le <Modal> natif reste à 0 × 0 sur Android (RN 0.76).
import { AppModal as Modal } from '../ui/AppModal';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Activity,
  Bell,
  BookmarkCheck,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  ChevronRight,
  Church,
  ClipboardList,
  Gauge,
  Globe2,
  GraduationCap,
  HandHeart,
  Headphones,
  LogOut,
  Mail,
  Megaphone,
  PlusCircle,
  Radio,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sprout,
  Target,
  UserCheck,
  UserPlus,
  UserRound,
  Users,
  X,
  type IconComponent,
} from '../icons';
import { colors, fonts, spacing } from '../../lib/theme';
import { useAuth } from '../../hooks/useAuth';
import { useChurch, DEFAULT_COMMUNITY_CHURCH } from '../../hooks/useChurch';
import { usePermissions } from '../../hooks/usePermissions';
import { confirmAction } from '../../lib/confirm';
import { buildMenuSections, MenuEntry, MenuIconName, MenuTone } from '../../lib/menuConfig';
import { PressableScale } from '../motion/PressableScale';
import { BRAND_IMAGES } from '../../lib/brandImages';

/** Conservé pour compatibilité (anciennes grilles de raccourcis). */
export interface ShortcutItem {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  iconBg: string;
  href?: string;
  onPress?: () => void;
  badge?: string;
}

const ICONS: Record<MenuIconName, IconComponent> = {
  UserRound,
  ClipboardList,
  BookmarkCheck,
  Bell,
  Sprout,
  GraduationCap,
  Settings2,
  Globe2,
  Megaphone,
  CalendarClock,
  HandHeart,
  Sparkles,
  Headphones,
  UserCheck,
  CalendarCheck,
  Users,
  Target,
  Activity,
  PlusCircle,
  Send,
  Radio,
  UserPlus,
  Mail,
  Church,
  Gauge,
  BookOpen,
};

const TONES: Record<MenuTone, { bg: string; fg: string }> = {
  blue: { bg: '#EAF1FE', fg: colors.primary },
  gold: { bg: '#FBF3E2', fg: '#A87422' },
  night: { bg: '#E8EBF2', fg: colors.midnight },
  green: { bg: '#E7F6EC', fg: colors.success },
  rose: { bg: '#FDECF1', fg: '#BE185D' },
  violet: { bg: '#F1EBFD', fg: '#6D28D9' },
};

export const MainMenuFacebook: React.FC<{
  onOpenCreate?: () => void;
  onNavigate?: () => void;
  isDrawer?: boolean;
}> = ({ onOpenCreate, onNavigate, isDrawer = false }) => {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { profile, user, signOut } = useAuth();
  const { activeChurch, isLambdaUser, joinChurch, leaveChurch } = useChurch();
  const { can, hasChurch, roleBadge, peopleScope, followUpsScope, isAdmin, isGroupLeader } = usePermissions();

  const [joining, setJoining] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const name =
    profile?.full_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Mon compte';
  const avatarUrl = profile?.avatar_url || user?.user_metadata?.avatar_url;

  // Deux colonnes de sections sur grand écran (hors tiroir), une sur téléphone.
  const twoColumns = !isDrawer && width >= 900;

  const sections = useMemo(
    () => buildMenuSections({ can, hasChurch, peopleScope, followUpsScope }),
    [can, hasChurch, peopleScope, followUpsScope],
  );

  const visibleSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sections;
    return sections
      .map((s) => ({
        ...s,
        entries: s.entries.filter((e) => e.title.toLowerCase().includes(q) || e.subtitle.toLowerCase().includes(q)),
      }))
      .filter((s) => s.entries.length > 0);
  }, [sections, searchQuery]);

  const handleEntry = (entry: MenuEntry) => {
    if (entry.action === 'quick-create') {
      if (onOpenCreate) {
        onOpenCreate();
      } else {
        onNavigate?.();
        router.push('/(app)/(tabs)/people?new=1' as any);
      }
      return;
    }
    onNavigate?.();
    if (entry.href) router.push(entry.href as any);
  };

  const handleJoinDemoChurch = async () => {
    setJoining(true);
    try {
      await joinChurch(DEFAULT_COMMUNITY_CHURCH, 'member');
    } finally {
      setJoining(false);
    }
  };

  const handleLeaveChurch = async () => {
    const ok = await confirmAction({
      title: "Quitter l'église active",
      message: 'Voulez-vous repasser en fidèle indépendant (sans église rattachée) ?',
      confirmLabel: 'Confirmer',
      destructive: false,
    });
    if (ok) await leaveChurch();
  };

  const handleLogout = async () => {
    const ok = await confirmAction({
      title: 'Déconnexion',
      message: 'Voulez-vous vous déconnecter d’Évangile Connect ?',
      confirmLabel: 'Se déconnecter',
      destructive: true,
    });
    if (!ok) return;
    onNavigate?.();
    await signOut();
    router.replace('/(auth)/login');
  };

  const badgeStyle = isAdmin ? styles.roleBadgeAdmin : isGroupLeader ? styles.roleBadgeLeader : styles.roleBadgeMember;
  const badgeTextStyle = isAdmin ? styles.roleBadgeTextAdmin : isGroupLeader ? styles.roleBadgeTextLeader : styles.roleBadgeTextMember;

  return (
    <View style={styles.container}>
      {/* 1. TITRE + RECHERCHE */}
      {!isDrawer ? (
        <View style={styles.titleRow}>
          <Text style={styles.screenTitle} accessibilityRole="header" maxFontSizeMultiplier={1.2}>
            Menu
          </Text>
          <PressableScale
            scaleTo={0.9}
            style={styles.toolBtn}
            onPress={() => setShowSearch((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel="Rechercher dans le menu"
          >
            <Search size={20} color={colors.midnight} />
          </PressableScale>
        </View>
      ) : null}

      {isDrawer || showSearch || searchQuery.length > 0 ? (
        <View style={styles.searchWrap}>
          <Search size={16} color={colors.textSecondary} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Rechercher une rubrique…"
            placeholderTextColor={colors.textSecondary}
            style={styles.searchInput}
            autoFocus={!isDrawer}
            accessibilityLabel="Rechercher une rubrique du menu"
          />
          {searchQuery ? (
            <Pressable
              onPress={() => setSearchQuery('')}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Effacer la recherche"
            >
              <X size={16} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* 2. CARTE D'EN-TÊTE : avatar, nom, église active, badge du rôle */}
      <PressableScale
        scaleTo={0.98}
        onPress={() => {
          onNavigate?.();
          router.push('/(app)/(tabs)/profile' as any);
        }}
        style={styles.profileCard}
        accessibilityRole="button"
        accessibilityLabel={`Mon profil : ${name}, ${roleBadge}${activeChurch?.name ? `, ${activeChurch.name}` : ''}`}
      >
        <Image source={avatarUrl ? { uri: avatarUrl } : BRAND_IMAGES.memberAvatar} style={styles.avatar} />
        <View style={styles.profileInfo}>
          <Text style={styles.profileName} numberOfLines={2}>
            {name}
          </Text>
          <Text style={styles.profileChurch} numberOfLines={2}>
            {hasChurch ? activeChurch?.name ?? 'Église active' : 'Aucune église rattachée'}
          </Text>
          <View style={[styles.roleBadge, badgeStyle]}>
            {isAdmin ? <ShieldCheck size={13} color={badgeTextStyle.color} /> : null}
            <Text style={[styles.roleBadgeText, badgeTextStyle]}>{roleBadge}</Text>
          </View>
        </View>
        <ChevronRight size={20} color={colors.textSecondary} />
      </PressableScale>

      {/* 3. RATTACHEMENT D'ÉGLISE */}
      {isLambdaUser ? (
        <View style={styles.joinCard}>
          <Text style={styles.joinTitle}>Rejoignez votre église</Text>
          <Text style={styles.joinText}>
            Rattachez-vous à une assemblée pour accéder aux équipes, campagnes, suivis et annonces.
          </Text>
          <View style={styles.joinActions}>
            <PressableScale
              scaleTo={0.96}
              onPress={handleJoinDemoChurch}
              disabled={joining}
              style={styles.joinPrimaryBtn}
              accessibilityRole="button"
              accessibilityLabel="Rejoindre l'Église Évangile de Vie"
            >
              <Church size={16} color="#FFFFFF" />
              <Text style={styles.joinPrimaryText}>{joining ? 'Connexion en cours…' : 'Rejoindre Évangile de Vie'}</Text>
            </PressableScale>
            <PressableScale
              scaleTo={0.96}
              onPress={() => {
                onNavigate?.();
                router.push('/(auth)/select-church' as any);
              }}
              style={styles.joinSecondaryBtn}
              accessibilityRole="button"
              accessibilityLabel="Choisir une autre église"
            >
              <Search size={16} color={colors.primary} />
              <Text style={styles.joinSecondaryText}>Choisir une église</Text>
            </PressableScale>
          </View>
        </View>
      ) : null}

      {/* 4. SECTIONS PAR RÔLE */}
      <View style={[styles.sectionsWrap, twoColumns && styles.sectionsWrapWide]}>
        {visibleSections.length === 0 ? (
          <Text style={styles.emptySearch}>Aucune rubrique ne correspond à « {searchQuery} ».</Text>
        ) : (
          visibleSections.map((section) => (
            <View key={section.id} style={[styles.section, twoColumns && styles.sectionWide]}>
              <Text style={styles.sectionTitle} accessibilityRole="header">
                {section.title}
              </Text>
              <View style={styles.card}>
                {section.entries.map((entry, index) => {
                  const Icon = ICONS[entry.icon];
                  const tone = TONES[entry.tone];
                  return (
                    <PressableScale
                      key={entry.id}
                      scaleTo={0.98}
                      onPress={() => handleEntry(entry)}
                      style={[styles.row, index > 0 && styles.rowBorder]}
                      accessibilityRole="button"
                      accessibilityLabel={entry.subtitle ? `${entry.title}. ${entry.subtitle}` : entry.title}
                    >
                      <View style={[styles.rowIcon, { backgroundColor: tone.bg }]}>
                        <Icon size={19} color={tone.fg} />
                      </View>
                      <View style={styles.rowText}>
                        <Text style={styles.rowTitle}>{entry.title}</Text>
                        {entry.subtitle ? <Text style={styles.rowSubtitle}>{entry.subtitle}</Text> : null}
                      </View>
                      <ChevronRight size={18} color={colors.textMuted} />
                    </PressableScale>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </View>

      {/* 5. ÉGLISE ACTIVE & DÉCONNEXION */}
      {!isLambdaUser ? (
        <PressableScale
          scaleTo={0.98}
          onPress={handleLeaveChurch}
          style={styles.leaveBtn}
          accessibilityRole="button"
          accessibilityLabel="Quitter l'église active"
        >
          <Text style={styles.leaveText}>Changer / quitter l’église active</Text>
        </PressableScale>
      ) : null}

      <PressableScale
        scaleTo={0.97}
        onPress={handleLogout}
        style={styles.logoutBtn}
        accessibilityRole="button"
        accessibilityLabel="Se déconnecter"
      >
        <LogOut size={18} color={colors.error} />
        <Text style={styles.logoutText}>Se déconnecter</Text>
      </PressableScale>
    </View>
  );
};

// Tiroir latéral ☰ de l'accueil (maquette 4)
export { MainMenuDrawer } from './SideDrawer';

// Alias de rétrocompatibilité
export const MainMenuHeader = () => null;
export const MainMenuList = ({ onOpenCreate, onNavigate }: { onOpenCreate?: () => void; onNavigate?: () => void }) => (
  <MainMenuFacebook onOpenCreate={onOpenCreate} onNavigate={onNavigate} />
);

const styles = StyleSheet.create({
  container: {
    paddingBottom: spacing.xl,
    maxWidth: 1080,
    width: '100%',
    alignSelf: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  screenTitle: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 28,
    color: colors.midnight,
  },
  toolBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
    paddingHorizontal: 14,
    minHeight: 44,
    marginBottom: spacing.md,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 14.5,
    color: colors.midnight,
    paddingVertical: 8,
  },

  // Carte d'en-tête
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: colors.gold,
    backgroundColor: '#E2E8F0',
  },
  profileInfo: { flex: 1, minWidth: 0 },
  profileName: { fontFamily: fonts.extraBold, fontSize: 17, color: colors.midnight },
  profileChurch: { fontFamily: fonts.medium, fontSize: 13, color: colors.primary, marginTop: 1 },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginTop: 6,
  },
  roleBadgeText: { fontFamily: fonts.bold, fontSize: 12 },
  roleBadgeAdmin: { backgroundColor: colors.midnight },
  roleBadgeTextAdmin: { color: '#F5D061' },
  roleBadgeLeader: { backgroundColor: colors.goldLight },
  roleBadgeTextLeader: { color: '#8A5A12' },
  roleBadgeMember: { backgroundColor: colors.primaryLight },
  roleBadgeTextMember: { color: colors.primaryDark },

  // Rattachement
  joinCard: {
    backgroundColor: '#EEF3FE',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  joinTitle: { fontFamily: fonts.extraBold, fontSize: 15, color: colors.midnight },
  joinText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.textSecondary, marginTop: 2 },
  joinActions: { marginTop: spacing.md, gap: spacing.sm },
  joinPrimaryBtn: {
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: 12,
  },
  joinPrimaryText: { fontFamily: fonts.bold, fontSize: 14, color: '#FFFFFF', flexShrink: 1, textAlign: 'center' },
  joinSecondaryBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: 12,
  },
  joinSecondaryText: { fontFamily: fonts.bold, fontSize: 14, color: colors.primary },

  // Sections
  sectionsWrap: {},
  sectionsWrapWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  section: { marginBottom: spacing.lg },
  sectionWide: { width: '48.5%' },
  sectionTitle: {
    fontFamily: fonts.extraBold,
    fontSize: 15,
    color: colors.midnight,
    marginBottom: spacing.sm,
    marginLeft: 2,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    minHeight: 56,
  },
  rowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.midnight },
  rowSubtitle: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textSecondary, marginTop: 1 },
  emptySearch: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    marginVertical: spacing.lg,
  },

  // Église active & déconnexion
  leaveBtn: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  leaveText: { fontFamily: fonts.semiBold, fontSize: 13.5, color: colors.textSecondary, textDecorationLine: 'underline' },
  logoutBtn: {
    backgroundColor: colors.errorLight,
    borderRadius: 14,
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: spacing.xl,
  },
  logoutText: { fontFamily: fonts.bold, fontSize: 15, color: colors.error },

  // Tiroir
});
