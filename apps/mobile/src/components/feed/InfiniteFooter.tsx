// ====================================================================
// ÉVANGILE CONNECT — PIED DE LISTE À DÉFILEMENT INFINI
// La page suivante se charge seule en approchant du bas (ScreenContainer
// onEndReached) ; ce pied affiche le chargement, un lien de secours si
// la liste est trop courte pour défiler, puis « Vous êtes à jour ».
// ====================================================================

import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { CheckCircle2 } from '../icons';
import { colors, fonts, spacing, typography } from '../../lib/theme';
import { PressableScale } from '../motion/PressableScale';

export const InfiniteFooter: React.FC<{
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onLoadMore: () => void;
  endLabel?: string;
}> = ({ hasNextPage, isFetchingNextPage, onLoadMore, endLabel = 'Vous êtes à jour' }) => {
  if (isFetchingNextPage) {
    return (
      <View style={styles.row} accessibilityLabel="Chargement de la suite">
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (hasNextPage) {
    return (
      <PressableScale onPress={onLoadMore} style={styles.row} accessibilityRole="button" accessibilityLabel="Afficher la suite">
        <Text style={styles.link}>Afficher la suite</Text>
      </PressableScale>
    );
  }
  return (
    <View style={styles.row}>
      <CheckCircle2 size={16} color={colors.textMuted} />
      <Text style={styles.end}>{endLabel}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: spacing.lg, minHeight: 56 },
  link: { fontFamily: fonts.bold, fontSize: 14, color: colors.primary },
  end: { ...typography.caption },
});
