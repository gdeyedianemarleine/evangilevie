import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Headphones, SearchX } from '../../components/icons';
import { qk } from '../../hooks/queries';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { feedItemToMedia, getPublicFeed, nextFeedCursor, SERMONS_PAGE_SIZE } from '../../lib/spaceData';
import { relativeDay } from '../../lib/dates';
import { toUserMessage } from '../../lib/errors';
import { useMediaPlayer } from '../../context/MediaPlayerContext';
import { ScreenContainer } from '../../components/layout/ScreenContainer';
import { StateFeedback } from '../../components/ui/StateFeedback';
import { InfiniteFooter } from '../../components/feed/InfiniteFooter';
import { ChipGroup, DetailHeader, SearchBar } from '../../components/ui/Controls';
import { MediaItemRow } from '../../components/media/MediaItemRow';
import { AnimatedEntrance, SkeletonList } from '../../components/motion';
import { colors, typography, spacing, borderRadius } from '../../lib/theme';

type TypeFilter = 'all' | 'audio' | 'video';

/** Prédications et enseignements audio / vidéo publiés en public par les églises. */
export default function SermonsScreen() {
  const { playerError } = useMediaPlayer();
  const [type, setType] = useState<TypeFilter>('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), 400);

  const feed = useInfiniteQuery({
    queryKey: [...qk.publicFeed(), 'media', debouncedSearch],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => getPublicFeed({ limit: SERMONS_PAGE_SIZE, before: pageParam, search: debouncedSearch, source: 'media' }),
    getNextPageParam: nextFeedCursor(SERMONS_PAGE_SIZE),
    placeholderData: (prev) => prev,
  });

  const unavailable = feed.data?.pages[0] === null;
  const items = useMemo(
    () =>
      (feed.data?.pages ?? [])
        .flatMap((p) => p ?? [])
        .filter((i) => i.source === 'media' && (type === 'all' || i.media_type === type)),
    [feed.data, type],
  );

  return (
    <ScreenContainer scrollable onRefresh={() => feed.refetch()} refreshing={feed.isRefetching && !feed.isFetchingNextPage}
      onEndReached={() => {
        if (feed.hasNextPage && !feed.isFetchingNextPage) feed.fetchNextPage();
      }}
    >
      <DetailHeader title="Prédications" subtitle="Messages audio et vidéo des églises" fallbackHref="/(space)" />
      <SearchBar value={search} onChangeText={setSearch} placeholder="Titre, orateur, église…" style={{ marginTop: spacing.md }} />
      <ChipGroup
        options={[
          { value: 'all', label: 'Tout' },
          { value: 'audio', label: 'Audio' },
          { value: 'video', label: 'Vidéo' },
        ]}
        value={type}
        onChange={setType}
        scrollable
        style={{ marginVertical: spacing.sm }}
        accessibilityLabel="Format"
      />
      {playerError ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{playerError}</Text>
        </View>
      ) : null}

      {feed.isLoading ? (
        <SkeletonList count={5} itemHeight={64} />
      ) : feed.isError ? (
        <StateFeedback type="error" message={toUserMessage(feed.error)} onRetry={() => feed.refetch()} />
      ) : unavailable ? (
        <StateFeedback
          type="empty"
          icon={<Headphones size={28} color={colors.primary} />}
          title="Prédications en cours d'activation"
          message="Le serveur n'a pas encore reçu la mise à jour qui publie les médias des églises."
        />
      ) : items.length === 0 ? (
        <StateFeedback
          type="empty"
          icon={debouncedSearch ? <SearchX size={28} color={colors.primary} /> : <Headphones size={28} color={colors.primary} />}
          title={debouncedSearch ? 'Aucun résultat' : 'Aucune prédication publique'}
          message={
            debouncedSearch
              ? `Aucune prédication ne correspond à « ${debouncedSearch} ».`
              : 'Les prédications que les églises rendent publiques apparaîtront ici.'
          }
        />
      ) : (
        <>
          {items.map((item, index) => {
            const media = feedItemToMedia(item);
            if (!media) return null;
            return (
              <AnimatedEntrance key={item.id} direction="up" delay={Math.min(index, 8) * 30} distance={6}>
                <MediaItemRow item={media} subtitle={[item.speaker_name, item.church_name, relativeDay(item.published_at)].filter(Boolean).join(' · ')} />
              </AnimatedEntrance>
            );
          })}
          <InfiniteFooter
            hasNextPage={feed.hasNextPage}
            isFetchingNextPage={feed.isFetchingNextPage}
            onLoadMore={() => feed.fetchNextPage()}
          />
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  notice: { backgroundColor: colors.warningLight, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.sm },
  noticeText: { ...typography.bodySecondary, color: colors.textPrimary },
});
