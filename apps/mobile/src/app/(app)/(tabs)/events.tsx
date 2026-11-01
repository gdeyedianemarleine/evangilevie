// ====================================================================
// ÉVANGILE CONNECT — ONGLET « ÉVÉNEMENTS »
// Campagnes / sorties planifiées ou en cours (table campaigns) et
// cultes / directs programmés (table live_streams) de l'église active.
// ====================================================================

import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { CalendarPlus, Tv, Megaphone, Plus } from '../../../components/icons';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { Button } from '../../../components/ui/Button';
import { EventCard } from '../../../components/events/EventCard';
import { AnimatedEntrance, PressableScale, SkeletonList } from '../../../components/motion';
import { useChurch } from '../../../hooks/useChurch';
import { usePermissions } from '../../../hooks/usePermissions';
import { qk } from '../../../hooks/queries';
import { ChurchEvent, getUpcomingChurchEvents } from '../../../lib/memberHome';
import { toUserMessage } from '../../../lib/errors';
import { colors, fonts, spacing } from '../../../lib/theme';

function monthTitle(iso: string): string {
  const d = new Date(iso);
  const label = d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export default function EventsScreen() {
  const router = useRouter();
  const { activeChurch } = useChurch();
  const { can } = usePermissions();
  // « Créer » uniquement pour les rôles autorisés (admin / pasteur / responsable).
  const canCreateCampaign = can('events.create') && can('campaigns.create');
  const canSeeCampaigns = can('campaigns.view');
  const churchId = activeChurch?.id;

  const query = useQuery({
    queryKey: qk.churchEvents(churchId || 'public'),
    queryFn: () => getUpcomingChurchEvents(churchId || '00000000-0000-0000-0000-000000000001'),
    enabled: true,
  });

  const sections = useMemo(() => {
    const list = query.data ?? [];
    const now = list.filter((e) => e.isNow);
    const groups = new Map<string, ChurchEvent[]>();
    for (const e of list.filter((x) => !x.isNow)) {
      const key = monthTitle(e.start);
      groups.set(key, [...(groups.get(key) ?? []), e]);
    }
    const result: Array<{ title: string; items: ChurchEvent[] }> = [];
    if (now.length) result.push({ title: 'En ce moment', items: now });
    groups.forEach((items, title) => result.push({ title, items }));
    return result;
  }, [query.data]);

  return (
    <ScreenContainer
      scrollable
      style={{ backgroundColor: colors.background }}
      refreshing={query.isRefetching}
      onRefresh={() => query.refetch()}
    >
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.2}>
            Événements
          </Text>
          <Text style={styles.subtitle} maxFontSizeMultiplier={1.25}>
            Cultes, sorties et activités de {activeChurch?.name ?? 'votre église'}
          </Text>
        </View>
        {canCreateCampaign ? (
          <PressableScale
            onPress={() => router.push(`/(app)/(tabs)/campaigns?new=${Date.now()}` as any)}
            scaleTo={0.95}
            style={styles.createBtn}
            accessibilityRole="button"
            accessibilityLabel="Créer un événement ou une sortie"
          >
            <Plus size={18} color={colors.textWhite} />
            <Text style={styles.createBtnText} maxFontSizeMultiplier={1.2}>Créer</Text>
          </PressableScale>
        ) : null}
      </View>

      <View style={styles.shortcuts}>
        <PressableScale
          onPress={() => router.push('/(app)/media/schedule')}
          scaleTo={0.97}
          style={styles.shortcut}
          accessibilityRole="button"
          accessibilityLabel="Programme des cultes et directs"
        >
          <Tv size={20} color={colors.primary} />
          <Text style={styles.shortcutText} numberOfLines={2} maxFontSizeMultiplier={1.2}>
            Programme des directs
          </Text>
        </PressableScale>
        {canSeeCampaigns ? (
        <PressableScale
          onPress={() => router.push('/(app)/(tabs)/campaigns')}
          scaleTo={0.97}
          style={styles.shortcut}
          accessibilityRole="button"
          accessibilityLabel="Toutes les campagnes"
        >
          <Megaphone size={20} color={colors.primary} />
          <Text style={styles.shortcutText} numberOfLines={2} maxFontSizeMultiplier={1.2}>
            Toutes les campagnes
          </Text>
        </PressableScale>
        ) : null}
      </View>

      {query.isLoading ? (
        <SkeletonList count={4} />
      ) : query.isError ? (
        <StateFeedback type="error" title="Chargement impossible" message={toUserMessage(query.error)} onRetry={() => query.refetch()} />
      ) : sections.length === 0 ? (
        <StateFeedback
          type="empty"
          title="Aucun événement à venir"
          message="Les prochains cultes, sorties et activités de votre église apparaîtront ici."
          actionTitle={canCreateCampaign ? 'Planifier une sortie' : undefined}
          onAction={canCreateCampaign ? () => router.push(`/(app)/(tabs)/campaigns?new=${Date.now()}` as any) : undefined}
        />
      ) : (
        sections.map((section, sIndex) => (
          <AnimatedEntrance key={section.title} direction="up" distance={10} delay={Math.min(sIndex * 60, 240)}>
            <Text style={styles.sectionTitle} accessibilityRole="header" maxFontSizeMultiplier={1.2}>
              {section.title}
            </Text>
            <View style={{ gap: spacing.sm }}>
              {section.items.map((event) => (
                <EventCard
                  key={`${event.kind}-${event.id}`}
                  event={event}
                  onPress={() => router.push(event.href as any)}
                  onBellPress={() => router.push('/(app)/notifications')}
                />
              ))}
            </View>
          </AnimatedEntrance>
        ))
      )}

      {canCreateCampaign && sections.length > 0 ? (
        <Button
          title="Planifier une sortie"
          icon={<CalendarPlus size={18} color={colors.textWhite} />}
          onPress={() => router.push(`/(app)/(tabs)/campaigns?new=${Date.now()}` as any)}
          variant="secondary"
          style={{ marginTop: spacing.xl }}
        />
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.md },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: 22,
    backgroundColor: colors.primary,
  },
  createBtnText: { fontFamily: fonts.bold, fontSize: 14, color: colors.textWhite },
  title: { fontFamily: fonts.headingExtraBold, fontSize: 28, color: colors.midnight },
  subtitle: { fontFamily: fonts.medium, fontSize: 14, color: colors.primary, marginTop: 2 },
  shortcuts: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  shortcut: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 14,
    backgroundColor: '#EEF3FE',
  },
  shortcutText: { flex: 1, fontFamily: fonts.bold, fontSize: 13.5, color: colors.midnight },
  sectionTitle: {
    fontFamily: fonts.extraBold,
    fontSize: 16,
    color: colors.midnight,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
});
