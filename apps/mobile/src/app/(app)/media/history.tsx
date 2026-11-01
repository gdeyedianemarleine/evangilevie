import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { RotateCcw, CheckCircle2, History } from '../../../components/icons';
import { GradientFill } from '../../../components/visuals/Gradient';
import { useChurch } from '../../../hooks/useChurch';
import { useMediaPlayer } from '../../../context/MediaPlayerContext';
import { getMediaItemsByIds, formatDuration } from '../../../lib/mediaData';
import { relativeDay } from '../../../lib/dates';
import { toUserMessage } from '../../../lib/errors';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { DetailHeader } from '../../../components/ui/Controls';
import { PressableScale, SkeletonList } from '../../../components/motion';
import { avatarGradients, colors, typography, spacing, fonts, gradientIndexFor, iconStroke } from '../../../lib/theme';

export default function MediaHistoryScreen() {
  const { activeChurch } = useChurch();
  const { history, playMedia } = useMediaPlayer();
  const churchId = activeChurch?.id;
  const ids = useMemo(() => history.map((h) => h.media_id).sort(), [history]);
  const query = useQuery({
    queryKey: ['media-items', churchId, { history: ids }],
    queryFn: () => getMediaItemsByIds(churchId, ids),
    enabled: Boolean(churchId) && ids.length > 0,
  });
  const byId = new Map((query.data ?? []).map((m) => [m.id, m]));
  const entries = history.filter((h) => byId.has(h.media_id));

  return (
    <ScreenContainer scrollable onRefresh={() => query.refetch()} refreshing={query.isRefetching}>
      <DetailHeader title="Reprendre l'écoute" subtitle="Votre historique personnel" fallbackHref="/(app)/(tabs)/media" />
      {query.isLoading && ids.length > 0 ? (
        <SkeletonList count={3} itemHeight={68} />
      ) : query.isError ? (
        <StateFeedback type="error" message={toUserMessage(query.error)} onRetry={() => query.refetch()} />
      ) : entries.length === 0 ? (
        <StateFeedback
          type="empty"
          icon={<History size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
          title="Aucun historique"
          message="Les médias que vous écoutez apparaîtront ici."
        />
      ) : (
        entries.map((h) => {
          const media = byId.get(h.media_id)!;
          const pct = media.duration_seconds ? Math.min(100, Math.round((h.position_seconds / media.duration_seconds) * 100)) : 0;
          return (
            <PressableScale
              key={h.id}
              onPress={() => playMedia(media, h.completed ? 0 : h.position_seconds)}
              scaleTo={0.985}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel={`Reprendre ${media.title}`}
            >
              <View style={styles.thumb}>
                <GradientFill colors={avatarGradients[gradientIndexFor(media.title)]} radius={12} />
                {h.completed ? (
                  <CheckCircle2 size={24} color="#FFFFFF" strokeWidth={iconStroke.active} />
                ) : (
                  <RotateCcw size={24} color="#FFFFFF" strokeWidth={iconStroke.active} />
                )}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.title} numberOfLines={2}>{media.title}</Text>
                <Text style={styles.meta}>
                  {h.completed ? 'Terminé' : `Reprendre à ${formatDuration(h.position_seconds)}`} · {relativeDay(h.last_played_at)}
                </Text>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${h.completed ? 100 : pct}%` }]} />
                </View>
              </View>
            </PressableScale>
          );
        })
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
    minHeight: 72,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  thumb: { width: 56, height: 56, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  meta: { ...typography.bodySecondary, marginTop: 2 },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.inputFill, marginTop: 8, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, backgroundColor: colors.primary },
});
