import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useChurch } from '../../../../hooks/useChurch';
import { qk } from '../../../../hooks/queries';
import { getSeries, getMediaItems } from '../../../../lib/mediaData';
import { toUserMessage } from '../../../../lib/errors';
import { ScreenContainer } from '../../../../components/layout/ScreenContainer';
import { StateFeedback } from '../../../../components/ui/StateFeedback';
import { DetailHeader, SectionTitle } from '../../../../components/ui/Controls';
import { MediaItemRow } from '../../../../components/media/MediaItemRow';
import { Skeleton, SkeletonList } from '../../../../components/motion';
import { GradientFill } from '../../../../components/visuals/Gradient';
import { Library } from '../../../../components/icons';
import { avatarGradients, colors, fonts, gradientIndexFor, iconStroke, typography, spacing } from '../../../../lib/theme';

export default function SeriesDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { activeChurch } = useChurch();
  const churchId = activeChurch?.id;
  const series = useQuery({ queryKey: qk.series(churchId, id), queryFn: () => getSeries(churchId!, id!), enabled: Boolean(churchId && id) });
  const episodes = useQuery({
    queryKey: qk.mediaItems(churchId, { seriesId: id }),
    queryFn: () => getMediaItems(churchId, { seriesId: id }),
    enabled: Boolean(churchId && id),
  });

  return (
    <ScreenContainer scrollable onRefresh={() => { series.refetch(); episodes.refetch(); }} refreshing={episodes.isRefetching}>
      <DetailHeader title={series.data?.title ?? 'Série'} subtitle={series.data?.speaker_name ?? undefined} fallbackHref="/(app)/media/teachings" />
      {series.isError ? (
        <StateFeedback type="error" message={toUserMessage(series.error)} onRetry={() => series.refetch()} />
      ) : !series.isLoading && !series.data ? (
        <StateFeedback type="error" title="Série introuvable" message="Cette série n'existe pas dans votre église." />
      ) : (
        <>
          {series.data ? (
            <View style={styles.cover}>
              <GradientFill colors={avatarGradients[gradientIndexFor(series.data.title)]} radius={20} />
              <Library size={30} color="#FFFFFF" strokeWidth={1.9} />
              <View>
                <Text style={styles.coverTitle} numberOfLines={3}>{series.data.title}</Text>
                <Text style={styles.coverMeta} numberOfLines={1}>
                  {[series.data.speaker_name, `${episodes.data?.length ?? 0} épisode(s)`].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </View>
          ) : (
            <Skeleton height={180} borderRadius={20} />
          )}
          {series.data?.description ? <Text style={styles.desc}>{series.data.description}</Text> : null}
          <SectionTitle title={`Épisodes (${episodes.data?.length ?? 0})`} />
          {episodes.isLoading ? (
            <SkeletonList count={4} itemHeight={68} />
          ) : episodes.isError ? (
            <StateFeedback type="error" message={toUserMessage(episodes.error)} onRetry={() => episodes.refetch()} />
          ) : (episodes.data ?? []).length === 0 ? (
            <StateFeedback type="empty" icon={<Library size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />} title="Aucun épisode publié" />
          ) : (
            episodes.data!.map((item, i) => <MediaItemRow key={item.id} item={item} subtitle={`Épisode ${i + 1}`} />)
          )}
        </>
      )}
      <View style={{ height: 90 }} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  cover: { height: 180, borderRadius: 20, overflow: 'hidden', padding: spacing.lg, justifyContent: 'space-between' },
  coverTitle: { fontFamily: fonts.headingExtraBold, fontSize: 22, lineHeight: 27, color: '#FFFFFF' },
  coverMeta: { fontFamily: fonts.semiBold, fontSize: 13, color: 'rgba(255,255,255,0.88)', marginTop: 4 },
  desc: { ...typography.body, fontSize: 15, color: colors.textSecondary, marginTop: spacing.md },
});
