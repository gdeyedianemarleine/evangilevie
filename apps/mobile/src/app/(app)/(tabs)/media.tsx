import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Radio, Calendar, Heart, History, Headphones, Library, Tv, ChevronRight, Download, Film } from '../../../components/icons';
import { useChurch } from '../../../hooks/useChurch';
import { qk } from '../../../hooks/queries';
import { getLiveStreams, getMediaItems, getMediaSeries } from '../../../lib/mediaData';
import { formatDateTime, relativeDay } from '../../../lib/dates';
import { toUserMessage } from '../../../lib/errors';
import { useMediaPlayer } from '../../../context/MediaPlayerContext';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { Header } from '../../../components/layout/Header';
import { Badge } from '../../../components/ui/Badge';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { SearchBar, ChipGroup } from '../../../components/ui/Controls';
import { FeedSectionHeader } from '../../../components/feed/FeedCard';
import { StoryRail, StoryItem } from '../../../components/feed/Stories';
import { MediaGrid } from '../../../components/media/MediaGrid';
import { GradientFill } from '../../../components/visuals/Gradient';
import { AnimatedEntrance, PressableScale, Skeleton } from '../../../components/motion';
import { avatarGradients, colors, typography, spacing, fonts, gradientIndexFor, iconStroke } from '../../../lib/theme';

type TypeFilter = 'all' | 'audio' | 'video';

const W = '#FFFFFF';

export default function MediaScreen() {
  const router = useRouter();
  const { activeChurch } = useChurch();
  const { supportsInlinePlayback, playerError } = useMediaPlayer();
  const targetChurchId = activeChurch?.id || '00000000-0000-0000-0000-000000000001';
  const [type, setType] = useState<TypeFilter>('all');
  const [search, setSearch] = useState('');

  const live = useQuery({ queryKey: qk.liveStreams(targetChurchId), queryFn: () => getLiveStreams(targetChurchId), enabled: true, refetchInterval: 60000 });
  const items = useQuery({
    queryKey: qk.mediaItems(targetChurchId, { type, search }),
    queryFn: () => getMediaItems(targetChurchId, { type: type === 'all' ? undefined : type, search, limit: 30 }),
    enabled: true,
    placeholderData: (prev) => prev,
  });
  const series = useQuery({ queryKey: qk.mediaSeries(targetChurchId), queryFn: () => getMediaSeries(targetChurchId), enabled: true });

  const liveNow = useMemo(() => (live.data ?? []).find((s) => s.status === 'live'), [live.data]);
  const upcoming = useMemo(() => (live.data ?? []).filter((s) => s.status === 'upcoming' && new Date(s.scheduled_start).getTime() > Date.now() - 3600000), [live.data]);

  const iconW = { size: 24, color: W, strokeWidth: 1.9 };
  const shortcuts: StoryItem[] = [
    ...(liveNow
      ? [{ key: 'live', label: 'Direct', live: true, icon: <Radio {...iconW} />, palette: ['#E1306C', '#8B3FD1'], onPress: () => router.push(`/(app)/media/live/${liveNow.id}`), accessibilityLabel: `Rejoindre le direct : ${liveNow.title}` }]
      : []),
    { key: 'audio', label: 'Audio', icon: <Headphones {...iconW} />, palette: ['#2563EB', '#8B3FD1'], onPress: () => router.push('/(app)/media/audio-library'), accessibilityLabel: 'Prédications audio' },
    { key: 'teachings', label: 'Séries', icon: <Library {...iconW} />, palette: ['#D4A84F', '#F08A3C'], onPress: () => router.push('/(app)/media/teachings'), accessibilityLabel: 'Séries et enseignements' },
    { key: 'schedule', label: 'Programme', icon: <Calendar {...iconW} />, palette: ['#14213D', '#2563EB'], onPress: () => router.push('/(app)/media/schedule'), accessibilityLabel: 'Programme des cultes' },
    { key: 'favorites', label: 'Favoris', icon: <Heart {...iconW} />, palette: ['#E1306C', '#F08A3C'], onPress: () => router.push('/(app)/media/favorites'), accessibilityLabel: 'Mes favoris média' },
    { key: 'history', label: 'Reprendre', icon: <History {...iconW} />, palette: ['#0EA5E9', '#2563EB'], onPress: () => router.push('/(app)/media/history'), accessibilityLabel: 'Reprendre l’écoute' },
    { key: 'downloads', label: 'À télécharger', icon: <Download {...iconW} />, palette: ['#15803D', '#0EA5E9'], onPress: () => router.push('/(app)/media/downloads'), accessibilityLabel: 'Médias téléchargeables' },
  ];

  return (
    <ScreenContainer
      scrollable
      onRefresh={() => {
        live.refetch();
        items.refetch();
        series.refetch();
      }}
      refreshing={items.isRefetching}
    >
      <View style={styles.page}>
        <Header title="Média" subtitle="Cultes, prédications et enseignements" churchName={activeChurch?.name} />

        <StoryRail items={shortcuts} contentPadding={4} style={{ marginHorizontal: -4 }} />

        {liveNow ? (
          <AnimatedEntrance direction="up" distance={10}>
            <PressableScale onPress={() => router.push(`/(app)/media/live/${liveNow.id}`)} scaleTo={0.98} style={styles.liveCard} accessibilityRole="button" accessibilityLabel={`Rejoindre le direct : ${liveNow.title}`}>
              <GradientFill colors="night" radius={20} />
              <View style={styles.liveIcon}>
                <GradientFill colors={['#E1306C', '#8B3FD1']} radius={26} />
                <Radio size={24} color={W} strokeWidth={iconStroke.active} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Badge label="EN DIRECT" variant="error" pulse />
                <Text style={styles.liveTitle} numberOfLines={2}>{liveNow.title}</Text>
                {liveNow.description ? <Text style={styles.liveDesc} numberOfLines={2}>{liveNow.description}</Text> : null}
              </View>
              <ChevronRight size={22} color={colors.gold} strokeWidth={iconStroke.regular} />
            </PressableScale>
          </AnimatedEntrance>
        ) : upcoming[0] ? (
          <PressableScale onPress={() => router.push(`/(app)/media/live/${upcoming[0].id}`)} scaleTo={0.98} style={styles.nextCard} accessibilityRole="button" accessibilityLabel={`Prochain direct : ${upcoming[0].title}`}>
            <View style={styles.nextIcon}>
              <Tv size={22} color={colors.goldDark} strokeWidth={iconStroke.regular} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.nextLabel}>Prochain direct · {relativeDay(upcoming[0].scheduled_start)}</Text>
              <Text style={styles.nextTitle} numberOfLines={1}>{upcoming[0].title}</Text>
              <Text style={styles.nextDate}>{formatDateTime(upcoming[0].scheduled_start)}</Text>
            </View>
            <ChevronRight size={20} color={colors.textMuted} strokeWidth={iconStroke.regular} />
          </PressableScale>
        ) : null}

        {!supportsInlinePlayback && <Text style={styles.hint}>Sur mobile, les médias s’ouvrent dans le lecteur de votre appareil.</Text>}
        {playerError ? <Text style={[styles.hint, { color: colors.error }]}>{playerError}</Text> : null}

        {(series.data ?? []).length > 0 && (
          <>
            <FeedSectionHeader title="Séries d’enseignement" onAction={() => router.push('/(app)/media/teachings')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.seriesRow}>
              {series.data!.slice(0, 8).map((s) => (
                <PressableScale key={s.id} onPress={() => router.push(`/(app)/media/series/${s.id}`)} scaleTo={0.96} style={styles.seriesCard} accessibilityRole="button" accessibilityLabel={`${s.title}, ${s.episodes_count} épisodes`}>
                  <GradientFill colors={avatarGradients[gradientIndexFor(s.title)]} radius={16} />
                  <Library size={24} color={W} strokeWidth={1.9} />
                  <View>
                    <Text style={styles.seriesTitle} numberOfLines={2}>{s.title}</Text>
                    <Text style={styles.seriesMeta} numberOfLines={1}>{s.speaker_name || 'Enseignement'} · {s.episodes_count} épisodes</Text>
                  </View>
                </PressableScale>
              ))}
            </ScrollView>
          </>
        )}

        <FeedSectionHeader title="Explorer" />
        <SearchBar value={search} onChangeText={setSearch} placeholder="Titre ou orateur…" />
        <ChipGroup
          scrollable
          options={[
            { value: 'all', label: 'Tous' },
            { value: 'audio', label: 'Audio', icon: <Headphones size={16} color={type === 'audio' ? W : colors.textPrimary} strokeWidth={iconStroke.regular} /> },
            { value: 'video', label: 'Vidéo', icon: <Film size={16} color={type === 'video' ? W : colors.textPrimary} strokeWidth={iconStroke.regular} /> },
          ]}
          value={type}
          onChange={setType}
          style={{ marginVertical: spacing.md }}
          accessibilityLabel="Type de média"
        />
        {items.isLoading ? (
          <View style={styles.skeletonGrid}>
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} height={150} width="48%" borderRadius={16} />
            ))}
          </View>
        ) : items.isError ? (
          <StateFeedback type="error" message={toUserMessage(items.error)} onRetry={() => items.refetch()} />
        ) : (items.data ?? []).length === 0 ? (
          <StateFeedback
            type="empty"
            icon={<Film size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
            title={search ? 'Aucun résultat' : 'Aucun média'}
            message={search ? 'Aucun média ne correspond à votre recherche.' : 'Votre église n’a pas encore publié de média.'}
          />
        ) : (
          <MediaGrid items={items.data!} />
        )}
        <View style={{ height: 90 }} />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 1080, alignSelf: 'center' },
  liveCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: 20,
    overflow: 'hidden',
    padding: spacing.lg,
    marginTop: spacing.md,
  },
  liveIcon: { width: 52, height: 52, borderRadius: 26, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  liveTitle: { fontFamily: fonts.bold, fontSize: 16, color: W, marginTop: 6 },
  liveDesc: { ...typography.bodySecondary, color: 'rgba(255,255,255,0.75)', marginTop: 2 },
  nextCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.separator,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  nextIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.goldLight, alignItems: 'center', justifyContent: 'center' },
  nextLabel: { ...typography.caption, fontSize: 12, color: colors.goldDark },
  nextTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary, marginTop: 2 },
  nextDate: { ...typography.bodySecondary, marginTop: 2 },
  hint: { ...typography.caption, fontSize: 12, marginTop: spacing.sm },
  seriesRow: { gap: spacing.sm, paddingRight: spacing.lg, paddingVertical: spacing.xs },
  seriesCard: {
    width: 168,
    height: 168,
    borderRadius: 16,
    overflow: 'hidden',
    padding: spacing.md,
    justifyContent: 'space-between',
  },
  seriesTitle: { fontFamily: fonts.extraBold, fontSize: 15, lineHeight: 19, color: W },
  seriesMeta: { fontFamily: fonts.medium, fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 4 },
  skeletonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' },
});
