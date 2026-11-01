import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Megaphone, UserCheck, Users, ClipboardList, ChevronRight, UserPlus, CalendarPlus, CalendarClock, Sparkles } from '../../../components/icons';
import { useAuth } from '../../../hooks/useAuth';
import { useChurch } from '../../../hooks/useChurch';
import { usePermissions } from '../../../hooks/usePermissions';
import { qk } from '../../../hooks/queries';
import { getChurchDashboardStats, personDisplayName } from '../../../lib/supabaseData';
import { formatDateTime, relativeDay } from '../../../lib/dates';
import { CAMPAIGN_STATUS_LABELS, CAMPAIGN_STATUS_VARIANTS, FOLLOW_UP_ACTION_LABELS } from '../../../lib/labels';
import { toUserMessage } from '../../../lib/errors';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { Header } from '../../../components/layout/Header';
import { ResponsiveGrid } from '../../../components/layout/ResponsiveGrid';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { ListRow } from '../../../components/feed/FeedCard';
import { GradientAvatar } from '../../../components/visuals/Gradient';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { SectionTitle, Avatar } from '../../../components/ui/Controls';
import { AnimatedEntrance, PressableScale, Skeleton } from '../../../components/motion';
import { colors, typography, spacing, fonts, iconStroke } from '../../../lib/theme';
import { useResponsive } from '../../../lib/responsive';
import { RequirePermission } from '../../../components/layout/RequirePermission';

function ActivitiesScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { activeChurch } = useChurch();
  const { canCreateCampaign, canRecordEncounter } = usePermissions();
  const { isPhone } = useResponsive();

  const stats = useQuery({
    queryKey: qk.stats(activeChurch?.id, user?.id),
    queryFn: () => getChurchDashboardStats(activeChurch?.id, user?.id),
    enabled: Boolean(activeChurch?.id),
  });
  const s = stats.data;

  const iconW = { size: 24, color: '#FFFFFF', strokeWidth: 1.9 };
  const modules = [
    {
      key: 'campaigns',
      title: 'Campagnes & sorties',
      description: 'Planification, participants, comptes rendus',
      icon: <Megaphone {...iconW} />,
      palette: ['#D4A84F', '#F08A3C'] as const,
      count: s?.upcomingCampaigns,
      countLabel: 'à venir',
      route: '/(app)/(tabs)/campaigns',
    },
    {
      key: 'people',
      title: 'Personnes rencontrées',
      description: 'Fiches, consentement, accompagnement',
      icon: <UserCheck {...iconW} />,
      palette: ['#2563EB', '#8B3FD1'] as const,
      count: s?.encounters,
      countLabel: 'enregistrées',
      route: '/(app)/(tabs)/people',
    },
    {
      key: 'followups',
      title: 'Mes suivis',
      description: 'Appels, visites et prières planifiés',
      icon: <ClipboardList {...iconW} />,
      palette: ['#15803D', '#0EA5E9'] as const,
      count: s?.myPendingFollowUps,
      countLabel: 'à faire',
      route: '/(app)/follow-ups',
    },
    {
      key: 'groups',
      title: "Équipes d'évangélisation",
      description: 'Membres, responsables, zones',
      icon: <Users {...iconW} />,
      palette: ['#14213D', '#2563EB'] as const,
      count: s?.groups,
      countLabel: 'actives',
      route: '/(app)/(tabs)/groups',
    },
    {
      key: 'calendar',
      title: 'Calendrier & Présences',
      description: 'Agenda des cultes et feuilles d’appel',
      icon: <CalendarClock {...iconW} />,
      palette: ['#2563EB', '#0EA5E9'] as const,
      route: '/(app)/calendar',
    },
    {
      key: 'pastoral',
      title: 'Prière & Soin pastoral',
      description: 'Requêtes de prière et accueil visiteurs',
      icon: <Sparkles {...iconW} />,
      palette: ['#D4A84F', '#8B3FD1'] as const,
      route: '/(app)/pastoral-care',
    },
  ];

  return (
    <ScreenContainer scrollable onRefresh={() => stats.refetch()} refreshing={stats.isRefetching}>
      <View style={styles.page}>
      <Header title="Activités du terrain" subtitle="Missions, rencontres et accompagnement" churchName={activeChurch?.name} />

      <View style={styles.quickRow}>
        {canRecordEncounter && (
          <Button
            title="Nouvelle rencontre"
            size="sm"
            icon={<UserPlus size={18} color={colors.textWhite} strokeWidth={iconStroke.regular} />}
            onPress={() => router.push('/(app)/(tabs)/people?new=1')}
            style={{ flexGrow: 1, flexBasis: 150 }}
          />
        )}
        {canCreateCampaign && (
          <Button
            title="Planifier une sortie"
            size="sm"
            variant="outline"
            icon={<CalendarPlus size={18} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
            onPress={() => router.push('/(app)/(tabs)/campaigns?new=1')}
            style={{ flexGrow: 1, flexBasis: 150 }}
          />
        )}
      </View>

      <ResponsiveGrid minItemWidth={isPhone ? 999 : 300} gap={spacing.md}>
        {modules.map((m, index) => (
          <AnimatedEntrance key={m.key} direction="up" distance={10} delay={index * 50}>
            <PressableScale onPress={() => router.push(m.route as any)} style={styles.moduleCard} accessibilityRole="button" accessibilityLabel={m.title}>
              <GradientAvatar name={m.title} size={52} palette={m.palette} icon={m.icon} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.moduleTitle}>{m.title}</Text>
                <Text style={styles.moduleDesc}>{m.description}</Text>
              </View>
              <View style={styles.moduleCount}>
                {stats.isLoading ? (
                  <Skeleton width={28} height={22} />
                ) : (
                  <>
                    <Text style={styles.countValue}>{m.count ?? 0}</Text>
                    <Text style={styles.countLabel}>{m.countLabel}</Text>
                  </>
                )}
              </View>
              <ChevronRight size={20} color={colors.textMuted} strokeWidth={iconStroke.regular} />
            </PressableScale>
          </AnimatedEntrance>
        ))}
      </ResponsiveGrid>

      {stats.isError && !s ? (
        <StateFeedback type="error" message={toUserMessage(stats.error)} onRetry={() => stats.refetch()} />
      ) : (
        <ResponsiveGrid minItemWidth={isPhone ? 999 : 360} gap={spacing.md}>
          <View>
            <SectionTitle title="À faire prochainement" />
            {(s?.myNextFollowUps ?? []).length === 0 ? (
              stats.isLoading ? (
                <View style={{ gap: 10 }}><Skeleton height={56} /><Skeleton height={56} /></View>
              ) : (
                <Text style={styles.emptyLine}>Aucun suivi en attente.</Text>
              )
            ) : (
              s!.myNextFollowUps.map((f) => (
                <ListRow
                  key={f.id}
                  divider
                  onPress={() => router.push(`/(app)/person/${f.person_id}`)}
                  leading={<Avatar name={personDisplayName(f.person)} size={44} ring="seen" />}
                  title={personDisplayName(f.person)}
                  subtitle={`${FOLLOW_UP_ACTION_LABELS[f.action_type]} · ${formatDateTime(f.scheduled_date)}`}
                  trailing={<Badge label={relativeDay(f.scheduled_date)} variant={new Date(f.scheduled_date).getTime() < Date.now() ? 'error' : 'info'} />}
                />
              ))
            )}
          </View>
          <View>
            <SectionTitle title="Campagnes à venir" />
            {(s?.nextCampaigns ?? []).length === 0 ? (
              stats.isLoading ? (
                <View style={{ gap: 10 }}><Skeleton height={56} /><Skeleton height={56} /></View>
              ) : (
                <Text style={styles.emptyLine}>Aucune campagne planifiée.</Text>
              )
            ) : (
              s!.nextCampaigns.map((c) => (
                <ListRow
                  key={c.id}
                  divider
                  onPress={() => router.push(`/(app)/campaign/${c.id}`)}
                  leading={<GradientAvatar name={c.title} size={44} palette={['#D4A84F', '#F08A3C']} icon={<Megaphone size={20} color="#FFFFFF" strokeWidth={1.9} />} />}
                  title={c.title}
                  subtitle={formatDateTime(c.start_date)}
                  trailing={<Badge label={CAMPAIGN_STATUS_LABELS[c.status]} variant={CAMPAIGN_STATUS_VARIANTS[c.status]} />}
                />
              ))
            )}
          </View>
        </ResponsiveGrid>
      )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 1080, alignSelf: 'center', paddingBottom: spacing.xxl },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
  moduleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.separator,
    padding: spacing.md,
    minHeight: 80,
  },
  moduleTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  moduleDesc: { ...typography.bodySecondary, marginTop: 2 },
  moduleCount: { alignItems: 'flex-end', minWidth: 52 },
  countValue: { fontFamily: fonts.extraBold, fontSize: 20, color: colors.textPrimary },
  countLabel: { ...typography.caption, fontSize: 11 },
  emptyLine: { ...typography.bodySecondary, paddingVertical: spacing.lg },
});

export default function GuardedActivitiesScreen() {
  return (
    <RequirePermission perm="campaigns.view">
      <ActivitiesScreen />
    </RequirePermission>
  );
}
