import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Library } from '../../../components/icons';
import { useChurch } from '../../../hooks/useChurch';
import { qk } from '../../../hooks/queries';
import { getMediaCategories, getMediaSeries } from '../../../lib/mediaData';
import { toUserMessage } from '../../../lib/errors';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { ResponsiveGrid } from '../../../components/layout/ResponsiveGrid';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { DetailHeader, ChipGroup } from '../../../components/ui/Controls';
import { PressableScale, SkeletonList } from '../../../components/motion';
import { avatarGradients, colors, spacing, fonts, gradientIndexFor, iconStroke } from '../../../lib/theme';
import { GradientFill } from '../../../components/visuals/Gradient';
import { useResponsive } from '../../../lib/responsive';

export default function TeachingsCatalogScreen() {
  const router = useRouter();
  const { activeChurch } = useChurch();
  const { isPhone } = useResponsive();
  const churchId = activeChurch?.id;
  const [category, setCategory] = useState('all');
  const categories = useQuery({ queryKey: qk.mediaCategories(churchId), queryFn: () => getMediaCategories(churchId), enabled: Boolean(churchId) });
  const series = useQuery({ queryKey: qk.mediaSeries(churchId), queryFn: () => getMediaSeries(churchId), enabled: Boolean(churchId) });
  const list = (series.data ?? []).filter((s) => category === 'all' || s.category_id === category);

  return (
    <ScreenContainer scrollable onRefresh={() => series.refetch()} refreshing={series.isRefetching}>
      <DetailHeader title="Séries & enseignements" fallbackHref="/(app)/(tabs)/media" />
      {(categories.data ?? []).length > 0 && (
        <ChipGroup
          scrollable
          options={[{ value: 'all', label: 'Toutes' }, ...categories.data!.map((c) => ({ value: c.id, label: c.name }))]}
          value={category}
          onChange={setCategory}
          style={{ marginBottom: spacing.md }}
        />
      )}
      {series.isLoading ? (
        <SkeletonList count={3} itemHeight={110} />
      ) : series.isError ? (
        <StateFeedback type="error" message={toUserMessage(series.error)} onRetry={() => series.refetch()} />
      ) : list.length === 0 ? (
        <StateFeedback
          type="empty"
          icon={<Library size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
          title="Aucune série"
          message="Les séries d'enseignement publiées par votre église apparaîtront ici."
        />
      ) : (
        <ResponsiveGrid minItemWidth={isPhone ? 150 : 220} gap={spacing.sm}>
          {list.map((s) => (
            <PressableScale
              key={s.id}
              onPress={() => router.push(`/(app)/media/series/${s.id}`)}
              scaleTo={0.97}
              style={styles.card}
              accessibilityRole="button"
              accessibilityLabel={`${s.title}, ${s.episodes_count} épisodes`}
            >
              <GradientFill colors={avatarGradients[gradientIndexFor(s.title)]} radius={16} />
              <Library size={26} color="#FFFFFF" strokeWidth={1.9} />
              <View>
                <Text style={styles.title} numberOfLines={3}>{s.title}</Text>
                <Text style={styles.meta} numberOfLines={1}>{s.speaker_name || 'Enseignement'} · {s.episodes_count} épisodes</Text>
              </View>
            </PressableScale>
          ))}
        </ResponsiveGrid>
      )}
      <View style={{ height: 90 }} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: { aspectRatio: 1, borderRadius: 16, overflow: 'hidden', padding: spacing.md, justifyContent: 'space-between' },
  title: { fontFamily: fonts.extraBold, fontSize: 15, lineHeight: 19, color: '#FFFFFF' },
  meta: { fontFamily: fonts.medium, fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 4 },
});
