import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Radio, Calendar, ChevronRight } from '../../../components/icons';
import { useChurch } from '../../../hooks/useChurch';
import { qk } from '../../../hooks/queries';
import { getLiveStreams } from '../../../lib/mediaData';
import { formatDateTime, relativeDay } from '../../../lib/dates';
import { toUserMessage } from '../../../lib/errors';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { Badge } from '../../../components/ui/Badge';
import { DetailHeader, SectionTitle } from '../../../components/ui/Controls';
import { PressableScale, SkeletonList } from '../../../components/motion';
import { colors, typography, spacing, fonts, iconStroke } from '../../../lib/theme';
import { GradientAvatar, GradientRing } from '../../../components/visuals/Gradient';
import { LiveStream } from '../../../types/database.types';

export default function ScheduleScreen() {
  const router = useRouter();
  const { activeChurch } = useChurch();
  const churchId = activeChurch?.id;
  const query = useQuery({ queryKey: qk.liveStreams(churchId), queryFn: () => getLiveStreams(churchId), enabled: Boolean(churchId) });
  const all = query.data ?? [];
  const live = all.filter((s) => s.status === 'live');
  const upcoming = all.filter((s) => s.status === 'upcoming');
  const past = all.filter((s) => s.status === 'ended').reverse().slice(0, 10);

  const renderRow = (s: LiveStream) => (
    <PressableScale key={s.id} onPress={() => router.push(`/(app)/media/live/${s.id}`)} scaleTo={0.985} style={styles.row} accessibilityRole="button" accessibilityLabel={s.title}>
      {s.status === 'live' ? (
        <GradientRing size={52} thickness={2} gap={2} colors={['#E1306C', '#F08A3C', '#E1306C']}>
          <GradientAvatar name={s.title} size={44} palette={['#E1306C', '#8B3FD1']} icon={<Radio size={20} color="#FFFFFF" strokeWidth={1.9} />} />
        </GradientRing>
      ) : (
        <View style={[styles.icon, s.status === 'ended' && { backgroundColor: colors.inputFill }]}>
          <Calendar size={22} color={s.status === 'ended' ? colors.textSecondary : colors.primary} strokeWidth={iconStroke.regular} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.title} numberOfLines={2}>{s.title}</Text>
        <Text style={styles.meta}>{formatDateTime(s.scheduled_start)} · {relativeDay(s.scheduled_start)}</Text>
      </View>
      {s.status === 'live' ? <Badge label="En direct" variant="error" pulse /> : <ChevronRight size={20} color={colors.textMuted} strokeWidth={iconStroke.regular} />}
    </PressableScale>
  );

  return (
    <ScreenContainer scrollable onRefresh={() => query.refetch()} refreshing={query.isRefetching}>
      <DetailHeader title="Programme des cultes" subtitle="Directs de votre église" fallbackHref="/(app)/(tabs)/media" />
      {query.isLoading ? (
        <SkeletonList count={4} itemHeight={68} />
      ) : query.isError ? (
        <StateFeedback type="error" message={toUserMessage(query.error)} onRetry={() => query.refetch()} />
      ) : all.length === 0 ? (
        <StateFeedback
          type="empty"
          icon={<Calendar size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
          title="Aucun direct programmé"
          message="Les cultes diffusés par votre église apparaîtront ici."
        />
      ) : (
        <>
          {live.length > 0 && (<><SectionTitle title="En ce moment" />{live.map(renderRow)}</>)}
          {upcoming.length > 0 && (<><SectionTitle title="À venir" />{upcoming.map(renderRow)}</>)}
          {past.length > 0 && (<><SectionTitle title="Passés" />{past.map(renderRow)}</>)}
        </>
      )}
      <View style={{ height: 90 }} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 68,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  icon: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  meta: { ...typography.bodySecondary, marginTop: 2 },
});
