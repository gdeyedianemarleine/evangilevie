import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Info, Download } from '../../../components/icons';
import { useChurch } from '../../../hooks/useChurch';
import { qk } from '../../../hooks/queries';
import { getMediaItems } from '../../../lib/mediaData';
import { toUserMessage } from '../../../lib/errors';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { DetailHeader } from '../../../components/ui/Controls';
import { MediaItemRow } from '../../../components/media/MediaItemRow';
import { SkeletonList } from '../../../components/motion';
import { colors, typography, spacing, borderRadius, iconStroke } from '../../../lib/theme';

/** Médias dont le téléchargement est autorisé par l'église (ouverture du fichier source). */
export default function DownloadsScreen() {
  const { activeChurch } = useChurch();
  const churchId = activeChurch?.id;
  const query = useQuery({
    queryKey: qk.mediaItems(churchId, { downloads: true }),
    queryFn: async () => (await getMediaItems(churchId, { limit: 200 })).filter((m) => m.is_download_allowed),
    enabled: Boolean(churchId),
  });

  return (
    <ScreenContainer scrollable onRefresh={() => query.refetch()} refreshing={query.isRefetching}>
      <DetailHeader title="Médias téléchargeables" subtitle="Autorisés par votre église" fallbackHref="/(app)/(tabs)/media" />
      <View style={styles.notice}>
        <Info size={20} color={colors.primary} strokeWidth={iconStroke.regular} />
        <Text style={styles.noticeText}>
          Le bouton de téléchargement ouvre le fichier original : enregistrez-le depuis votre navigateur ou votre lecteur.
        </Text>
      </View>
      {query.isLoading ? (
        <SkeletonList count={4} itemHeight={68} />
      ) : query.isError ? (
        <StateFeedback type="error" message={toUserMessage(query.error)} onRetry={() => query.refetch()} />
      ) : (query.data ?? []).length === 0 ? (
        <StateFeedback
          type="empty"
          icon={<Download size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
          title="Aucun média téléchargeable"
          message="Votre église n'a pas autorisé de téléchargement pour le moment."
        />
      ) : (
        query.data!.map((item) => <MediaItemRow key={item.id} item={item} showDownload />)
      )}
      <View style={{ height: 90 }} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  notice: { flexDirection: 'row', gap: spacing.sm, backgroundColor: colors.inputFill, borderRadius: borderRadius.lg, padding: spacing.md, marginBottom: spacing.sm },
  noticeText: { ...typography.bodySecondary, color: colors.textPrimary, flex: 1 },
});
