import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { colors, typography, spacing, fonts } from '../../lib/theme';
import { AnimatedEntrance } from '../motion/AnimatedEntrance';
import { useResponsive } from '../../lib/responsive';

interface HeaderProps {
  title: string;
  subtitle?: string;
  churchName?: string;
  rightAction?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Affiche un badge discret sous le titre (ex. rôle utilisateur) */
  meta?: string;
}

/**
 * En-tête d'écran responsive et animé.
 * Le titre apparaît en fondu et l'action se réaligne sur les grands écrans.
 */
export const Header: React.FC<HeaderProps> = ({
  title,
  subtitle,
  churchName,
  rightAction,
  style,
  meta,
}) => {
  const { isPhone, isDesktop } = useResponsive();

  return (
    <AnimatedEntrance direction="down" distance={10} duration={260}>
      <View style={[styles.container, style]}>
        <View style={styles.titleArea}>
          {churchName ? (
            <View style={styles.churchRow}>
              <View style={styles.churchDot} />
              <Text style={styles.churchName} numberOfLines={1}>{churchName}</Text>
            </View>
          ) : null}
          <Text
            style={[styles.title, !isPhone && styles.titleLarge]}
            numberOfLines={2}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
          {meta && <Text style={styles.meta}>{meta}</Text>}
        </View>
        {rightAction && (
          <View style={[styles.actionArea, isDesktop && styles.actionAreaDesktop]}>
            {rightAction}
          </View>
        )}
      </View>
    </AnimatedEntrance>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    marginBottom: spacing.xs,
    gap: spacing.md,
  },
  titleArea: {
    flex: 1,
  },
  churchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  churchDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.gold,
  },
  churchName: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.goldDark,
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  title: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 25,
    color: colors.textPrimary,
    letterSpacing: -0.4,
  },
  titleLarge: {
    fontSize: 29,
  },
  subtitle: {
    ...typography.bodySecondary,
    marginTop: 2,
  },
  meta: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 4,
  },
  actionArea: {
    marginLeft: spacing.sm,
    justifyContent: 'center',
  },
  actionAreaDesktop: {
    marginLeft: spacing.lg,
  },
});
