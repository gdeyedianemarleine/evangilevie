import React, { useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useChurch } from '../../../hooks/useChurch';
import { qk } from '../../../hooks/queries';
import { getMediaItems } from '../../../lib/mediaData';
import { toUserMessage } from '../../../lib/errors';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { DetailHeader, SearchBar } from '../../../components/ui/Controls';
import { MediaItemRow } from '../../../components/media/MediaItemRow';
import { AnimatedEntrance, SkeletonList } from '../../../components/motion';
import { Headphones } from '../../../components/icons';
import { colors, iconStroke, spacing } from '../../../lib/theme';

export default function AudioLibraryScreen() {
  const { activeChurch } = useChurch();
  const churchId = activeChurch?.id;
  const [search, setSearch] = useState('');
  const query = useQuery({
    queryKey: qk.mediaItems(churchId, { type: 'audio', search }),
    queryFn: () => getMediaItems(churchId, { type: 'audio', search }),
    enabled: Boolean(churchId),
    placeholderData: (prev) => prev,
  });

  return (
    <ScreenContainer scrollable onRefresh={() => query.refetch()} refreshing={query.isRefetching}>
      <DetailHeader title="Prédications audio" subtitle="Bibliothèque de votre église" fallbackHref="/(app)/(tabs)/media" />
      <SearchBar value={search} onChangeText={setSearch} placeholder="Titre ou orateur…" style={{ marginBottom: spacing.sm }} />
      {query.isLoading ? (
        <SkeletonList count={5} itemHeight={68} />
      ) : query.isError ? (
        <StateFeedback type="error" message={toUserMessage(query.error)} onRetry={() => query.refetch()} />
      ) : (query.data ?? []).length === 0 ? (
        <StateFeedback
          type="empty"
          icon={<Headphones size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
          title="Aucune prédication audio"
          message={search ? 'Aucun résultat pour cette recherche.' : 'Les prédications publiées par votre église apparaîtront ici.'}
        />
      ) : (
        query.data!.map((item, i) => (
          <AnimatedEntrance key={item.id} direction="up" distance={8} delay={Math.min(i, 8) * 30}>
            <MediaItemRow item={item} />
          </AnimatedEntrance>
        ))
      )}
      <View style={{ height: 90 }} />
    </ScreenContainer>
  );
}
