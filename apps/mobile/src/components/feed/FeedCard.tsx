// ====================================================================
// ÉVANGILE CONNECT — ÉLÉMENTS DU FIL D'ACCUEIL
// Publication (en-tête avatar + contenu + barre d'actions), ligne de liste
// avec avatar rond, en-tête de section avec lien « Tout voir ».
// ====================================================================

import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors, fonts, spacing, typography } from '../../lib/theme';
import { PressableScale } from '../motion/PressableScale';

export const FeedPost: React.FC<{
  avatar: React.ReactNode;
  title: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  onHeaderPress?: () => void;
  children: React.ReactNode;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}> = ({ avatar, title, subtitle, headerRight, onHeaderPress, children, actions, footer, style }) => {
  const header = (
    <>
      {avatar}
      <View style={{ flex: 1 }}>
        <Text style={styles.postTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.postSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </>
  );
  return (
    <View style={[styles.post, style]}>
      <View style={styles.postHeader}>
        {onHeaderPress ? (
          <PressableScale onPress={onHeaderPress} scaleTo={0.98} style={styles.postHeaderMain} accessibilityRole="button" accessibilityLabel={title}>
            {header}
          </PressableScale>
        ) : (
          <View style={styles.postHeaderMain}>{header}</View>
        )}
        {headerRight}
      </View>
      {children}
      {actions ? <View style={styles.actions}>{actions}</View> : null}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
};

export const FeedSectionHeader: React.FC<{
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}> = ({ title, actionLabel = 'Tout voir', onAction, style }) => (
  <View style={[styles.sectionHeader, style]}>
    <Text style={styles.sectionTitle} accessibilityRole="header">
      {title}
    </Text>
    {onAction ? (
      <PressableScale onPress={onAction} scaleTo={0.94} style={styles.sectionLink} accessibilityRole="link" accessibilityLabel={`${actionLabel} : ${title}`}>
        <Text style={styles.sectionLinkText}>{actionLabel}</Text>
      </PressableScale>
    ) : null}
  </View>
);

export const ListRow: React.FC<{
  leading: React.ReactNode;
  title: string;
  subtitle?: string;
  meta?: React.ReactNode;
  trailing?: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  /** Séparateur fin sous la ligne */
  divider?: boolean;
  style?: StyleProp<ViewStyle>;
}> = ({ leading, title, subtitle, meta, trailing, onPress, onLongPress, accessibilityLabel, divider = false, style }) => {
  const content = (
    <>
      {leading}
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.rowSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
        {meta}
      </View>
      {trailing}
    </>
  );
  const rowStyle = [styles.row, divider && styles.rowDivider, style];
  if (!onPress) return <View style={rowStyle}>{content}</View>;
  return (
    <PressableScale
      onPress={onPress}
      onLongPress={onLongPress}
      scaleTo={0.985}
      style={rowStyle}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
    >
      {content}
    </PressableScale>
  );
};

const styles = StyleSheet.create({
  post: {
    backgroundColor: colors.canvas,
    paddingBottom: spacing.md,
  },
  postHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 56, gap: spacing.sm },
  postHeaderMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  postTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.textPrimary },
  postSubtitle: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginLeft: -8 },
  footer: { marginTop: 2 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.lg, marginBottom: 2, minHeight: 44 },
  sectionTitle: { fontFamily: fonts.extraBold, fontSize: 16, color: colors.textPrimary, letterSpacing: -0.1, flex: 1 },
  sectionLink: { minHeight: 44, justifyContent: 'center', paddingLeft: 12 },
  sectionLinkText: { fontFamily: fonts.bold, fontSize: 14, color: colors.primary },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10, minHeight: 64 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  rowSubtitle: { ...typography.bodySecondary, marginTop: 1 },
});
