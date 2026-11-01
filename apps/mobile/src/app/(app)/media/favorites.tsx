import React from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useChurch } from '../../../hooks/useChurch';
import { useMediaPlayer } from '../../../context/MediaPlayerContext';
import { getMediaItemsByIds } from '../../../lib/mediaData';
import { toUserMessage } from '../../../lib/errors';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { DetailHeader } from '../../../components/ui/Controls';
import { MediaGrid } from '../../../components/media/MediaGrid';
import { SkeletonList } from '../../../components/motion';
import { Heart } from '../../../components/icons';
import { colors, iconStroke } from '../../../lib/theme';

export default function MediaFavoritesScreen() {
  const { activeChurch } = useChurch();
  const { favorites } = useMediaPlayer();
  const churchId = activeChurch?.id;
  const ids = [...favorites].sort();
  const query = useQuery({
    queryKey: ['media-items', churchId, { favorites: ids }],
    queryFn: () => getMediaItemsByIds(churchId, ids),
    enabled: Boolean(churchId),
    placeholderData: (prev) => prev,
  });
  const items = (query.data ?? []).filter((m) => favorites.includes(m.id));

  return (
    <ScreenContainer scrollable onRefresh={() => query.refetch()} refreshing={query.isRefetching}>
      <DetailHeader title="Mes favoris média" subtitle={items.length ? `${items.length} média(s)` : undefined} fallbackHref="/(app)/(tabs)/media" />
      {query.isLoading ? (
        <SkeletonList count={3} itemHeight={68} />
      ) : query.isError ? (
        <StateFeedback type="error" message={toUserMessage(query.error)} onRetry={() => query.refetch()} />
      ) : items.length === 0 ? (
        <StateFeedback
          type="empty"
          icon={<Heart size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
          title="Aucun favori"
          message="Touchez le cœur d'un média (ou touchez deux fois sa vignette) pour le retrouver ici."
        />
      ) : (
        <MediaGrid items={items} />
      )}
      <View style={{ height: 90 }} />
    </ScreenContainer>
  );
}
