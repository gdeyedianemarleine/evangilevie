const fs = require('fs');

const fileContent = `// ====================================================================
// ÉVANGILE CONNECT — MENU PRINCIPAL TYPE FACEBOOK
// Navigation moderne en grille 2 colonnes, raccourcis animés (PressableScale),
// gestion fidèle indépendant (utilisateur lambda) vs membre d'église,
// outils pastoraux, aide, et sécurité.
// ====================================================================

import React, { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BookOpen,
  Video,
  Users,
  Calendar,
  Sparkles,
  Megaphone,
  UserCheck,
  CalendarClock,
  HandHeart,
  Bell,
  Activity,
  Church,
  Settings2,
  Search,
  UserRound,
  LogOut,
  ChevronRight,
  ShieldCheck,
  MessageCircle,
  PlusCircle,
  Inbox,
  UserPlus,
  Gauge,
  X,
  CheckCircle2,
} from '../icons';
import { colors, fonts, spacing } from '../../lib/theme';
import { useAuth } from '../../hooks/useAuth';
import { useChurch, DEFAULT_COMMUNITY_CHURCH } from '../../hooks/useChurch';
import { usePermissions } from '../../hooks/usePermissions';
import { confirmAction } from '../../lib/confirm';
import { PressableScale } from '../motion/PressableScale';
import { BRAND_IMAGES } from '../../lib/brandImages';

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

export const MainMenuFacebook: React.FC<{
  onOpenCreate?: () => void;
  onNavigate?: () => void;
}> = ({ onOpenCreate, onNavigate }) => {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { profile, user, signOut } = useAuth();
  const { activeChurch, isLambdaUser, joinChurch, leaveChurch } = useChurch();
  const { roleLabel, isAdmin, canManageMembers, canConfigureChurch, canViewReports } = usePermissions();

  const [joining, setJoining] = useState(false);

  const name = profile?.full_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Jean-Baptiste Kouamé';
  const avatarUrl = profile?.avatar_url || user?.user_metadata?.avatar_url;

  const cardWidth = Math.floor((width - 40 - 10) / 2);

  const handleNavigate = (href?: string, callback?: () => void) => {
    onNavigate?.();
    if (callback) {
      callback();
      return;
    }
    if (href) {
      router.push(href as any);
    }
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
      title: 'Quitter l\\'église active',
      message: 'Voulez-vous repasser en fidèle indépendant (utilisateur lambda sans église) ?',
      confirmLabel: 'Confirmer',
      destructive: false,
    });
    if (ok) {
      await leaveChurch();
    }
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

  // Grille de raccourcis principaux (Style Facebook)
  const shortcuts: ShortcutItem[] = [
    {
      id: 'bible',
      title: 'La Sainte Bible',
      subtitle: 'Verset, lecture & plans',
      icon: <BookOpen size={20} color="#FFFFFF" />,
      iconBg: '#2563EB',
      href: '/(app)/(tabs)/bible',
    },
    {
      id: 'media',
      title: 'Média & Directs',
      subtitle: 'Cultes en ligne, louange',
      icon: <Video size={20} color="#FFFFFF" />,
      iconBg: '#E11D48',
      href: '/(app)/(tabs)/media',
    },
    {
      id: 'groups',
      title: 'Groupes & Cellules',
      subtitle: 'Équipes fraternelles',
      icon: <Users size={20} color="#FFFFFF" />,
      iconBg: '#0284C7',
      href: '/(app)/(tabs)/groups',
    },
    {
      id: 'events',
      title: 'Événements & Cultes',
      subtitle: 'Calendrier des réunions',
      icon: <Calendar size={20} color="#FFFFFF" />,
      iconBg: '#D97706',
      href: '/(app)/(tabs)/events',
    },
    {
      id: 'pastoral',
      title: 'Prière & Pastoral',
      subtitle: 'Requêtes & écoute',
      icon: <Sparkles size={20} color="#FFFFFF" />,
      iconBg: '#D4A84F',
      href: '/(app)/pastoral-care',
    },
    {
      id: 'campaigns',
      title: 'Campagnes & Sorties',
      subtitle: 'Mission d\\'évangélisation',
      icon: <Megaphone size={20} color="#FFFFFF" />,
      iconBg: '#16A34A',
      href: '/(app)/(tabs)/campaigns',
    },
    {
      id: 'people',
      title: 'Personnes rencontrées',
      subtitle: 'Fiches & accompagnement',
      icon: <UserCheck size={20} color="#FFFFFF" />,
      iconBg: '#4F46E5',
      href: '/(app)/(tabs)/people',
    },
    {
      id: 'followups',
      title: 'Suivis de mission',
      subtitle: 'Appels & visites planifiés',
      icon: <CalendarClock size={20} color="#FFFFFF" />,
      iconBg: '#0D9488',
      href: '/(app)/follow-ups',
    },
    {
      id: 'resources',
      title: 'Ressources & Dons',
      subtitle: 'Dîmes, offrandes & paroisse',
      icon: <HandHeart size={20} color="#FFFFFF" />,
      iconBg: '#DB2777',
      href: '/(app)/resources-giving',
    },
    {
      id: 'notifications',
      title: 'Notifications',
      subtitle: 'Alertes spirituelles',
      icon: <Bell size={20} color="#FFFFFF" />,
      iconBg: '#7C3AED',
      href: '/(app)/notifications',
    },
    {
      id: 'activities',
      title: 'Activités & Statistiques',
      subtitle: 'Vue d\\'ensemble globale',
      icon: <Activity size={20} color="#FFFFFF" />,
      iconBg: '#1E293B',
      href: '/(app)/(tabs)/activities',
    },
    {
      id: 'space',
      title: 'Espace Public',
      subtitle: 'Fil chrétien & croissance',
      icon: <Church size={20} color="#FFFFFF" />,
      iconBg: '#3B82F6',
      href: '/(space)',
    },
  ];

  return (
    <View style={styles.container}>
      {/* 1. EN-TÊTE MENU FACEBOOK AVEC RECHERCHE ET ROUAGE */}
      <View style={styles.fbHeaderRow}>
        <Text style={styles.fbMenuTitle}>Menu</Text>
        <View style={styles.fbHeaderTools}>
          <PressableScale
            scaleTo={0.9}
            style={styles.fbToolBtn}
            onPress={() => handleNavigate('/(space)')}
            accessibilityRole="button"
            accessibilityLabel="Rechercher du contenu"
          >
            <Search size={20} color={colors.textPrimary} />
          </PressableScale>

          <PressableScale
            scaleTo={0.9}
            style={styles.fbToolBtn}
            onPress={() => handleNavigate('/(app)/(tabs)/profile')}
            accessibilityRole="button"
            accessibilityLabel="Paramètres du compte"
          >
            <Settings2 size={20} color={colors.textPrimary} />
          </PressableScale>
        </View>
      </View>

      {/* 2. CARTE PROFIL STYLE FACEBOOK */}
      <PressableScale
        scaleTo={0.98}
        onPress={() => handleNavigate('/(app)/(tabs)/profile')}
        style={styles.profileCard}
        accessibilityRole="button"
        accessibilityLabel="Accéder à votre profil"
      >
        <View style={styles.profileAvatarWrap}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.profileAvatar} />
          ) : (
            <Image source={BRAND_IMAGES.memberAvatar} style={styles.profileAvatar} />
          )}
          <View style={styles.verifiedDot}>
            <CheckCircle2 size={12} color="#FFFFFF" />
          </View>
        </View>

        <View style={styles.profileInfo}>
          <Text style={styles.profileName} numberOfLines={1}>
            {name}
          </Text>
          <View style={styles.affiliationRow}>
            {isLambdaUser ? (
              <View style={styles.lambdaBadge}>
                <Text style={styles.lambdaBadgeText}>🕊️ Fidèle indépendant · Utilisateur lambda</Text>
              </View>
            ) : (
              <View style={styles.churchBadge}>
                <Text style={styles.churchBadgeText} numberOfLines={1}>
                  ⛪ {activeChurch?.name || 'Église active'} · {roleLabel}
                </Text>
              </View>
            )}
          </View>
        </View>

        <ChevronRight size={20} color={colors.textSecondary} />
      </PressableScale>

      {/* 3. BANNIÈRE RATTACHEMENT D'ÉGLISE (INTERACTIVE) */}
      {isLambdaUser ? (
        <View style={styles.affiliationBoxLambda}>
          <View style={styles.affiliationHead}>
            <View style={styles.affiliationIconCircle}>
              <Church size={22} color="#2563EB" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.affiliationTitle}>Rattachement à une église</Text>
              <Text style={styles.affiliationDesc}>
                Vous naviguez actuellement en tant que fidèle indépendant. Rejoignez une assemblée pour accéder aux services et groupes paroissiaux.
              </Text>
            </View>
          </View>

          <View style={styles.affiliationActions}>
            <PressableScale
              scaleTo={0.96}
              onPress={handleJoinDemoChurch}
              disabled={joining}
              style={styles.joinPrimaryBtn}
              accessibilityRole="button"
              accessibilityLabel="Rejoindre l'Église Évangile de Vie"
            >
              <Church size={16} color="#FFFFFF" />
              <Text style={styles.joinPrimaryText}>
                {joining ? 'Connexion en cours…' : 'Rejoindre Église Évangile de Vie'}
              </Text>
            </PressableScale>

            <PressableScale
              scaleTo={0.96}
              onPress={() => handleNavigate('/(space)')}
              style={styles.joinSecondaryBtn}
              accessibilityRole="button"
              accessibilityLabel="Trouver une autre assemblée"
            >
              <Search size={16} color={colors.primary} />
              <Text style={styles.joinSecondaryText}>Découvrir les églises</Text>
            </PressableScale>
          </View>
        </View>
      ) : (
        <View style={styles.affiliationBoxActive}>
          <View style={styles.affiliationHead}>
            <View style={[styles.affiliationIconCircle, { backgroundColor: '#DCFCE7' }]}>
              <Church size={22} color="#15803D" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.affiliationTitle, { color: '#14532D' }]}>
                {activeChurch?.name}
              </Text>
              <Text style={styles.affiliationDesc}>
                {activeChurch?.city}, {activeChurch?.country} · Rôle : {roleLabel}
              </Text>
            </View>
          </View>

          <View style={styles.affiliationActiveActions}>
            <PressableScale
              scaleTo={0.96}
              onPress={handleLeaveChurch}
              style={styles.leaveChurchBtn}
              accessibilityRole="button"
              accessibilityLabel="Quitter l'église pour redevenir utilisateur lambda"
            >
              <Text style={styles.leaveChurchText}>Quitter (repasser en utilisateur lambda)</Text>
            </PressableScale>
          </View>
        </View>
      )}

      {/* 4. GRILLE DE RACCOURCIS EN 2 COLONNES (STYLE FACEBOOK) */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>Vos raccourcis</Text>
        {onOpenCreate ? (
          <PressableScale
            scaleTo={0.95}
            onPress={onOpenCreate}
            style={styles.quickCreateChip}
            accessibilityRole="button"
            accessibilityLabel="Action rapide"
          >
            <PlusCircle size={15} color={colors.primary} />
            <Text style={styles.quickCreateText}>Créer</Text>
          </PressableScale>
        ) : null}
      </View>

      <View style={styles.shortcutsGrid}>
        {shortcuts.map((item) => (
          <PressableScale
            key={item.id}
            scaleTo={0.96}
            onPress={() => handleNavigate(item.href, item.onPress)}
            style={[styles.shortcutCard, { width: cardWidth }]}
            accessibilityRole="button"
            accessibilityLabel={item.title}
          >
            <View style={[styles.shortcutIconBg, { backgroundColor: item.iconBg }]}>
              {item.icon}
            </View>
            <Text style={styles.shortcutTitle} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={styles.shortcutSub} numberOfLines={1}>
              {item.subtitle}
            </Text>
          </PressableScale>
        ))}
      </View>

      {/* 5. OUTILS D'ADMINISTRATION ÉGLISE (SI RATTACHÉ ET ADMIN / PASTEUR) */}
      {!isLambdaUser && (isAdmin || canManageMembers || canConfigureChurch || canViewReports) ? (
        <View style={styles.adminSection}>
          <Text style={styles.sectionTitle}>Outils pastoraux & Gestion</Text>
          <View style={styles.adminCardGroup}>
            {canConfigureChurch || isAdmin ? (
              <PressableScale
                scaleTo={0.98}
                onPress={() => handleNavigate('/(app)/church/settings')}
                style={styles.adminRow}
              >
                <View style={[styles.adminIconBox, { backgroundColor: '#F3E8FF' }]}>
                  <Church size={18} color="#7E22CE" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.adminLabel}>Paramètres de la paroisse</Text>
                  <Text style={styles.adminDesc}>Bannière, identité, coordonnées</Text>
                </View>
                <ChevronRight size={18} color={colors.textSecondary} />
              </PressableScale>
            ) : null}

            {canManageMembers ? (
              <PressableScale
                scaleTo={0.98}
                onPress={() => handleNavigate('/(app)/church/members')}
                style={[styles.adminRow, styles.adminRowBorder]}
              >
                <View style={[styles.adminIconBox, { backgroundColor: '#E0F2FE' }]}>
                  <UserPlus size={18} color="#0369A1" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.adminLabel}>Membres & Rôles</Text>
                  <Text style={styles.adminDesc}>Invitations, approbations, statuts</Text>
                </View>
                <ChevronRight size={18} color={colors.textSecondary} />
              </PressableScale>
            ) : null}

            <PressableScale
              scaleTo={0.98}
              onPress={() => handleNavigate('/(app)/calendar')}
              style={[styles.adminRow, styles.adminRowBorder]}
            >
              <View style={[styles.adminIconBox, { backgroundColor: '#FEF3C7' }]}>
                <Calendar size={18} color="#B45309" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.adminLabel}>Calendrier & Présences</Text>
                <Text style={styles.adminDesc}>Cultes, agenda et feuilles d'appel</Text>
              </View>
              <ChevronRight size={18} color={colors.textSecondary} />
            </PressableScale>

            <PressableScale
              scaleTo={0.98}
              onPress={() => handleNavigate('/(app)/(tabs)/dashboard')}
              style={[styles.adminRow, styles.adminRowBorder]}
            >
              <View style={[styles.adminIconBox, { backgroundColor: '#DCFCE7' }]}>
                <Gauge size={18} color="#15803D" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.adminLabel}>Tableau de bord paroissial</Text>
                <Text style={styles.adminDesc}>Statistiques et indicateurs de réveil</Text>
              </View>
              <ChevronRight size={18} color={colors.textSecondary} />
            </PressableScale>
          </View>
        </View>
      ) : null}

      {/* 6. AIDE, CONFIDENTIALITÉ ET RGPD (ACCORDÉON FACEBOOK) */}
      <View style={styles.helpSection}>
        <Text style={styles.sectionTitle}>Aide & Paramètres</Text>
        <View style={styles.helpCardGroup}>
          <PressableScale
            scaleTo={0.98}
            onPress={() => handleNavigate('/(app)/resources-giving')}
            style={styles.adminRow}
          >
            <View style={[styles.adminIconBox, { backgroundColor: '#EFF6FF' }]}>
              <ShieldCheck size={18} color="#2563EB" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.adminLabel}>Protection des données & RGPD</Text>
              <Text style={styles.adminDesc}>Consentement libre et révocable</Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </PressableScale>

          <PressableScale
            scaleTo={0.98}
            onPress={() => handleNavigate('/(app)/evangelized-messages')}
            style={[styles.adminRow, styles.adminRowBorder]}
          >
            <View style={[styles.adminIconBox, { backgroundColor: '#FDF4FF' }]}>
              <MessageCircle size={18} color="#A21CAF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.adminLabel}>Messages d'édification</Text>
              <Text style={styles.adminDesc}>Échanges et encouragements fraternels</Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </PressableScale>
        </View>
      </View>

      {/* 7. BOUTON DÉCONNEXION TYPE FACEBOOK */}
      <View style={styles.logoutWrapper}>
        <PressableScale
          scaleTo={0.97}
          onPress={handleLogout}
          style={styles.fbLogoutBtn}
          accessibilityRole="button"
          accessibilityLabel="Se déconnecter"
        >
          <LogOut size={18} color="#DC2626" />
          <Text style={styles.fbLogoutText}>Se déconnecter</Text>
        </PressableScale>
      </View>
    </View>
  );
};

// --------------------------------------------------------------------
// Tiroir latéral ☰ de l'accueil
// --------------------------------------------------------------------
export const MainMenuDrawer: React.FC<{
  visible: boolean;
  onClose: () => void;
  onOpenCreate?: () => void;
}> = ({ visible, onClose, onOpenCreate }) => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const panelWidth = Math.min(390, Math.round(width * 0.9));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.drawerOverlay}>
        <View style={[styles.drawerPanel, { width: panelWidth, paddingTop: insets.top + 8 }]} accessibilityViewIsModal>
          <View style={styles.drawerHead}>
            <Text style={styles.drawerTitle} accessibilityRole="header">
              Évangile Connect
            </Text>
            <PressableScale
              onPress={onClose}
              scaleTo={0.9}
              style={styles.drawerCloseBtn}
              accessibilityRole="button"
              accessibilityLabel="Fermer le menu"
            >
              <X size={20} color={colors.midnight} />
            </PressableScale>
          </View>
          <ScrollView
            style={styles.drawerScroll}
            contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: insets.bottom + spacing.xl }}
            showsVerticalScrollIndicator={false}
          >
            <MainMenuFacebook onNavigate={onClose} onOpenCreate={onOpenCreate} />
          </ScrollView>
        </View>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer le menu" />
      </View>
    </Modal>
  );
};

// Alias de rétrocompatibilité
export const MainMenuHeader = () => null;
export const MainMenuList = ({ onOpenCreate, onNavigate }: { onOpenCreate?: () => void; onNavigate?: () => void }) => (
  <MainMenuFacebook onOpenCreate={onOpenCreate} onNavigate={onNavigate} />
);

const styles = StyleSheet.create({
  container: {
    paddingBottom: spacing.xl,
  },
  fbHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  fbMenuTitle: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 28,
    color: colors.midnight,
  },
  fbHeaderTools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  fbToolBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E4E6EB',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Carte Profil Facebook
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E4E6EB',
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  profileAvatarWrap: {
    position: 'relative',
  },
  profileAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: '#2563EB',
    backgroundColor: '#E2E8F0',
  },
  verifiedDot: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontFamily: fonts.bold,
    fontSize: 16.5,
    color: colors.midnight,
  },
  affiliationRow: {
    marginTop: 4,
  },
  lambdaBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  lambdaBadgeText: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    color: '#1D4ED8',
  },
  churchBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  churchBadgeText: {
    fontFamily: fonts.semiBold,
    fontSize: 12,
    color: '#047857',
  },

  // Bannière Rattachement Église
  affiliationBoxLambda: {
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  affiliationBoxActive: {
    backgroundColor: '#ECFDF5',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  affiliationHead: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  affiliationIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  affiliationTitle: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: '#1E3A8A',
  },
  affiliationDesc: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
    lineHeight: 16,
  },
  affiliationActions: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  joinPrimaryBtn: {
    backgroundColor: '#2563EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 10,
  },
  joinPrimaryText: {
    fontFamily: fonts.semiBold,
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  joinSecondaryBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 9,
    borderRadius: 10,
  },
  joinSecondaryText: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: '#2563EB',
  },
  affiliationActiveActions: {
    marginTop: spacing.sm,
  },
  leaveChurchBtn: {
    paddingVertical: 6,
    alignItems: 'flex-start',
  },
  leaveChurchText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: '#DC2626',
    textDecorationLine: 'underline',
  },

  // Section Raccourcis
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  quickCreateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
  },
  quickCreateText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.primary,
  },

  // Grille Facebook
  shortcutsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: spacing.lg,
  },
  shortcutCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E4E6EB',
    padding: spacing.md,
    justifyContent: 'space-between',
    minHeight: 105,
    elevation: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  shortcutIconBg: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  shortcutTitle: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.midnight,
  },
  shortcutSub: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },

  // Administration & Aide
  adminSection: {
    marginBottom: spacing.lg,
  },
  adminCardGroup: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E4E6EB',
    overflow: 'hidden',
    marginTop: spacing.xs,
  },
  adminRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
  },
  adminRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E4E6EB',
  },
  adminIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminLabel: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.midnight,
  },
  adminDesc: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 1,
  },

  helpSection: {
    marginBottom: spacing.lg,
  },
  helpCardGroup: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E4E6EB',
    overflow: 'hidden',
    marginTop: spacing.xs,
  },

  // Déconnexion
  logoutWrapper: {
    marginTop: spacing.xs,
    marginBottom: spacing.xl,
  },
  fbLogoutBtn: {
    backgroundColor: '#FEE2E2',
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  fbLogoutText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: '#DC2626',
  },

  // Tiroir
  drawerOverlay: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.overlay,
  },
  drawerPanel: {
    height: '100%',
    backgroundColor: '#F0F2F5',
  },
  drawerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: '#E4E6EB',
  },
  drawerTitle: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 20,
    color: colors.midnight,
  },
  drawerCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E4E6EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerScroll: {
    flex: 1,
    paddingTop: spacing.md,
  },
});
`;

fs.writeFileSync('apps/mobile/src/components/navigation/MainMenu.tsx', fileContent, 'utf8');
console.log('MainMenu.tsx written successfully!');
