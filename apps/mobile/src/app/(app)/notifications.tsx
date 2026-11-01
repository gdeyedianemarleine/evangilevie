import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  Megaphone,
  Search,
  Settings2,
  Users,
} from '../../components/icons';
import { useChurch } from '../../hooks/useChurch';
import { useAuth } from '../../hooks/useAuth';
import { colors, borderRadius as radius, shadows, spacing } from '../../lib/theme';
import {
  getChurchAnnouncements,
  getMyNotifications,
  getNotificationPreferences,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  NotificationPreferencesRow,
  AppNotificationItem,
  saveNotificationPreferences,
} from '../../lib/communityModules';
import { supabase } from '../../lib/supabase';
import { RequirePermission } from '../../components/layout/RequirePermission';

function GlobalSearchAndNotificationsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { activeChurch } = useChurch();
  const { user } = useAuth();

  const churchId = activeChurch?.id ?? '';
  const userId = user?.id ?? '';

  const [mode, setMode] = useState<'notifications' | 'search' | 'preferences'>(
    'notifications'
  );
  const [searchQuery, setSearchQuery] = useState('');

  // Notifications (Écran 10)
  const {
    data: notifications = [],
    refetch: refetchNotifications,
    isRefetching,
  } = useQuery({
    queryKey: ['my-notifications', userId, churchId],
    queryFn: () => getMyNotifications(churchId, userId),
    enabled: Boolean(userId),
  });

  // Préférences de notifications (Écran 10 & 37)
  const { data: preferences } = useQuery({
    queryKey: ['notification-preferences', userId, churchId],
    queryFn: () => getNotificationPreferences(churchId, userId),
    enabled: Boolean(userId && churchId),
  });

  // Données pour la recherche globale (Écran 9)
  const { data: announcements = [] } = useQuery({
    queryKey: ['church-announcements', churchId],
    queryFn: () => getChurchAnnouncements(churchId),
    enabled: Boolean(churchId),
  });

  const { data: groups = [] } = useQuery({
    queryKey: ['global-search-groups', churchId],
    queryFn: async () => {
      if (!churchId) return [];
      const { data } = await supabase
        .from('evangelism_groups')
        .select('id, name, description, meeting_day, meeting_location')
        .eq('church_id', churchId)
        .limit(30);
      return data ?? [];
    },
    enabled: Boolean(churchId),
  });

  const { data: campaigns = [] } = useQuery({
    queryKey: ['global-search-campaigns', churchId],
    queryFn: async () => {
      if (!churchId) return [];
      const { data } = await supabase
        .from('campaigns')
        .select('id, title, location, start_date, status')
        .eq('church_id', churchId)
        .limit(30);
      return data ?? [];
    },
    enabled: Boolean(churchId),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => markNotificationAsRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['my-notifications', userId, churchId],
      });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => markAllNotificationsAsRead(churchId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['my-notifications', userId, churchId],
      });
    },
  });

  const savePrefsMutation = useMutation({
    mutationFn: (nextPrefs: NotificationPreferencesRow) => saveNotificationPreferences(nextPrefs),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['notification-preferences', userId, churchId],
      });
    },
  });

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read_at).length,
    [notifications]
  );

  // Résultats de recherche globale multi-modules (Écran 9)
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return {
        announcements: announcements.slice(0, 3),
        groups: groups.slice(0, 3),
        campaigns: campaigns.slice(0, 3),
      };
    }
    return {
      announcements: announcements.filter(
        (a) =>
          a.title.toLowerCase().includes(q) || a.body.toLowerCase().includes(q)
      ),
      groups: groups.filter(
        (g: any) =>
          g.name?.toLowerCase().includes(q) ||
          g.description?.toLowerCase().includes(q) ||
          g.meeting_location?.toLowerCase().includes(q)
      ),
      campaigns: campaigns.filter(
        (c: any) =>
          c.title?.toLowerCase().includes(q) ||
          c.location?.toLowerCase().includes(q)
      ),
    };
  }, [searchQuery, announcements, groups, campaigns]);

  /** Préférences réelles (table notification_preferences) : une case par catégorie. */
  const PREF_FIELDS: Array<{ field: keyof Pick<NotificationPreferencesRow, 'announcements' | 'follow_up_reminders' | 'group_updates' | 'campaign_updates'>; label: string }> = [
    { field: 'announcements', label: 'Annonces officielles de l’église' },
    { field: 'follow_up_reminders', label: 'Rappels de suivi & accompagnement' },
    { field: 'group_updates', label: 'Vie des groupes & cellules' },
    { field: 'campaign_updates', label: 'Campagnes & sorties d’évangélisation' },
  ];

  const togglePref = (field: keyof NotificationPreferencesRow) => {
    if (!preferences) return;
    savePrefsMutation.mutate({ ...preferences, [field]: !preferences[field] });
  };

  const categoryLabels: Partial<Record<AppNotificationItem['type'], string>> = {
    announcement: 'Annonce de l’église',
    follow_up_assigned: 'Suivi & accompagnement',
    task_reminder: 'Rappel',
    group_invitation: 'Groupe',
    new_activity: 'Activité',
    campaign_update: 'Campagne',
    report_due: 'Compte rendu',
    invitation_expiring: 'Invitation',
    system: 'Système',
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* En-tête */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <ArrowLeft size={20} color={colors.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>
            {mode === 'search'
              ? 'Recherche globale'
              : mode === 'preferences'
              ? 'Préférences d’alertes'
              : 'Centre de notifications'}
          </Text>
          <Text style={styles.headerSubtitle}>
            {activeChurch?.name ?? 'Évangile Connect'}
          </Text>
        </View>
        {mode === 'notifications' && unreadCount > 0 ? (
          <Pressable
            onPress={() => markAllMutation.mutate()}
            style={styles.markAllBtn}
          >
            <CheckCircle2 size={15} color={colors.primary} />
            <Text style={styles.markAllText}>Tout lire</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Onglets internes : Notifications (Écran 10) / Recherche (Écran 9) / Réglages */}
      <View style={styles.modeTabs}>
        <Pressable
          onPress={() => setMode('notifications')}
          style={[
            styles.modeTab,
            mode === 'notifications' && styles.modeTabActive,
          ]}
        >
          <Bell
            size={15}
            color={mode === 'notifications' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.modeTabText,
              mode === 'notifications' && styles.modeTabTextActive,
            ]}
          >
            Alertes {unreadCount > 0 ? `(${unreadCount})` : ''}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setMode('search')}
          style={[styles.modeTab, mode === 'search' && styles.modeTabActive]}
        >
          <Search
            size={15}
            color={mode === 'search' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.modeTabText,
              mode === 'search' && styles.modeTabTextActive,
            ]}
          >
            Recherche
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setMode('preferences')}
          style={[
            styles.modeTab,
            mode === 'preferences' && styles.modeTabActive,
          ]}
        >
          <Settings2
            size={15}
            color={mode === 'preferences' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.modeTabText,
              mode === 'preferences' && styles.modeTabTextActive,
            ]}
          >
            Canaux
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetchNotifications}
            tintColor={colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {mode === 'notifications' ? (
          notifications.length === 0 ? (
            <View style={styles.emptyCard}>
              <Bell size={30} color={colors.primary} />
              <Text style={styles.emptyTitle}>Aucune notification</Text>
              <Text style={styles.emptySubtitle}>
                Vous êtes à jour sur toutes les activités de votre église.
              </Text>
            </View>
          ) : (
            notifications.map((item) => {
              const isUnread = !item.read_at;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    if (isUnread) {
                      markReadMutation.mutate(item.id);
                    }
                    if (item.type === 'announcement') {
                      router.push('/(app)/announcements');
                    } else if (item.type === 'follow_up_assigned' || item.type === 'task_reminder') {
                      router.push('/(app)/follow-ups');
                    } else if (item.type === 'campaign_update' || item.type === 'new_activity' || item.type === 'report_due') {
                      router.push('/(app)/(tabs)/campaigns');
                    }
                  }}
                  style={[
                    styles.notificationCard,
                    isUnread && styles.notificationCardUnread,
                  ]}
                >
                  <View style={styles.notifHeaderRow}>
                    <View style={styles.notifCategoryBadge}>
                      <Text style={styles.notifCategoryText}>
                        {categoryLabels[item.type] ?? 'Information'}
                      </Text>
                    </View>
                    {isUnread ? <View style={styles.unreadDot} /> : null}
                  </View>
                  <Text style={styles.notifTitle}>{item.title}</Text>
                  <Text style={styles.notifBody}>{item.body}</Text>
                </Pressable>
              );
            })
          )
        ) : mode === 'search' ? (
          /* Écran 9 — Recherche globale multi-modules */
          <View style={styles.searchSection}>
            <View style={styles.searchBox}>
              <Search size={18} color={colors.textMuted} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Rechercher une annonce, un groupe, une campagne..."
                placeholderTextColor={colors.textMuted}
                style={styles.searchInput}
                autoFocus
              />
            </View>

            {/* Résultats : Annonces */}
            <View style={styles.resultGroup}>
              <View style={styles.resultGroupHeader}>
                <Megaphone size={16} color={colors.primary} />
                <Text style={styles.resultGroupTitle}>
                  Annonces ({searchResults.announcements.length})
                </Text>
              </View>
              {searchResults.announcements.map((a) => (
                <Pressable
                  key={a.id}
                  onPress={() => router.push('/(app)/announcements')}
                  style={styles.resultItem}
                >
                  <Text style={styles.resultItemTitle}>{a.title}</Text>
                  <Text style={styles.resultItemSubtitle} numberOfLines={2}>
                    {a.body}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Résultats : Groupes & Ministères */}
            <View style={styles.resultGroup}>
              <View style={styles.resultGroupHeader}>
                <Users size={16} color="#0D9488" />
                <Text style={styles.resultGroupTitle}>
                  Groupes & Départements ({searchResults.groups.length})
                </Text>
              </View>
              {searchResults.groups.map((g: any) => (
                <Pressable
                  key={g.id}
                  onPress={() => router.push(`/(app)/group/${g.id}`)}
                  style={styles.resultItem}
                >
                  <Text style={styles.resultItemTitle}>{g.name}</Text>
                  <Text style={styles.resultItemSubtitle} numberOfLines={1}>
                    {g.description || g.meeting_location || 'Groupe communautaire'}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Résultats : Campagnes & Événements */}
            <View style={styles.resultGroup}>
              <View style={styles.resultGroupHeader}>
                <Calendar size={16} color="#D97706" />
                <Text style={styles.resultGroupTitle}>
                  Campagnes & Sorties ({searchResults.campaigns.length})
                </Text>
              </View>
              {searchResults.campaigns.map((c: any) => (
                <Pressable
                  key={c.id}
                  onPress={() => router.push(`/(app)/campaign/${c.id}`)}
                  style={styles.resultItem}
                >
                  <Text style={styles.resultItemTitle}>{c.title}</Text>
                  <Text style={styles.resultItemSubtitle}>
                    {c.location || 'Lieu précisé dans la fiche'} • {c.start_date}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Raccourci Bible */}
            <Pressable
              onPress={() => router.push('/(app)/(tabs)/bible')}
              style={styles.bibleShortcutCard}
            >
              <BookOpen size={20} color="#D4A84F" />
              <View style={{ flex: 1 }}>
                <Text style={styles.bibleShortcutTitle}>
                  Rechercher un verset dans la Bible
                </Text>
                <Text style={styles.bibleShortcutSubtitle}>
                  Accéder à la concordance et aux recueils thématiques
                </Text>
              </View>
            </Pressable>
          </View>
        ) : (
          /* Préférences de notifications par catégorie */
          <View style={styles.prefsList}>
            <Text style={styles.prefsIntro}>
              Choisissez les notifications que vous souhaitez recevoir pour votre église active.
            </Text>
            {preferences ? (
              <>
                <View style={styles.prefCard}>
                  <Text style={styles.prefCategoryTitle}>Canaux</Text>
                  <View style={styles.prefRow}>
                    <Text style={styles.prefLabel}>Dans l&apos;application</Text>
                    <Switch
                      value={preferences.in_app_enabled}
                      onValueChange={() => togglePref('in_app_enabled')}
                      trackColor={{ false: '#CBD5E1', true: colors.primary }}
                    />
                  </View>
                  <View style={styles.prefRow}>
                    <Text style={styles.prefLabel}>Notifications mobiles (Push)</Text>
                    <Switch
                      value={preferences.push_enabled}
                      onValueChange={() => togglePref('push_enabled')}
                      trackColor={{ false: '#CBD5E1', true: colors.primary }}
                    />
                  </View>
                </View>
                {PREF_FIELDS.map(({ field, label }) => (
                  <View key={field} style={styles.prefCard}>
                    <View style={styles.prefRow}>
                      <Text style={styles.prefLabel}>{label}</Text>
                      <Switch
                        value={preferences[field]}
                        onValueChange={() => togglePref(field)}
                        disabled={!preferences.in_app_enabled}
                        trackColor={{ false: '#CBD5E1', true: colors.primary }}
                      />
                    </View>
                  </View>
                ))}
              </>
            ) : null}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: colors.inputFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  markAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  modeTabs: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    gap: spacing.xs,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radius.md,
    backgroundColor: colors.inputFill,
  },
  modeTabActive: {
    backgroundColor: '#14213D',
  },
  modeTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  modeTabTextActive: {
    color: '#FFFFFF',
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  emptySubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  notificationCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 6,
    ...shadows.hairline,
  },
  notificationCardUnread: {
    borderColor: colors.primary,
    backgroundColor: '#F8FAFF',
  },
  notifHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  notifCategoryBadge: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  notifCategoryText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  notifTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  notifBody: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
  },
  searchSection: {
    gap: spacing.md,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
  },
  searchInput: {
    flex: 1,
    height: 44,
    fontSize: 14,
    color: colors.textPrimary,
  },
  resultGroup: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.xs,
  },
  resultGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  resultGroupTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  resultItem: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  resultItemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  resultItemSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  bibleShortcutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: '#14213D',
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  bibleShortcutTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  bibleShortcutSubtitle: {
    fontSize: 12,
    color: '#CBD5E1',
    marginTop: 2,
  },
  prefsList: {
    gap: spacing.md,
  },
  prefsIntro: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
  },
  prefCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  prefCategoryTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  prefLabel: {
    fontSize: 13,
    color: colors.textSecondary,
  },
});

export default function GuardedGlobalSearchAndNotificationsScreen() {
  return (
    <RequirePermission perm="notifications.view">
      <GlobalSearchAndNotificationsScreen />
    </RequirePermission>
  );
}
