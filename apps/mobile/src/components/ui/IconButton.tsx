import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { PressableScale } from '../motion/PressableScale';
import { colors, fonts, touchTarget } from '../../lib/theme';

interface IconButtonProps {
  /** Icône (UIcons) déjà dimensionnée */
  icon: React.ReactNode;
  onPress: () => void;
  /** Libellé lu par les lecteurs d'écran (obligatoire : bouton sans texte) */
  accessibilityLabel: string;
  accessibilityHint?: string;
  /** Pastille de compteur (ex. suivis à faire) */
  badgeCount?: number;
  /** Simple point de notification */
  dot?: boolean;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}

/**
 * Bouton icône seul, cible tactile ≥ 44 px, sans fond (style épuré),
 * avec pastille de notification optionnelle.
 */
export const IconButton: React.FC<IconButtonProps> = ({
  icon,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  badgeCount,
  dot,
  style,
  disabled,
}) => {
  const count = badgeCount ?? 0;
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.88}
      disabled={disabled}
      style={[styles.btn, style]}
      accessibilityRole="button"
      accessibilityLabel={count > 0 ? `${accessibilityLabel} (${count})` : accessibilityLabel}
      accessibilityHint={accessibilityHint}
      hitSlop={4}
    >
      {icon}
      {count > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count > 99 ? '99+' : count}</Text>
        </View>
      ) : dot ? (
        <View style={styles.dot} />
      ) : null}
    </PressableScale>
  );
};

const styles = StyleSheet.create({
  btn: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.like,
    borderWidth: 2,
    borderColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.textWhite, fontFamily: fonts.extraBold, fontSize: 9 },
  dot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.like,
    borderWidth: 1.5,
    borderColor: colors.canvas,
  },
});
