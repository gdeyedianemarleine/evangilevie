import React from 'react';
import {
  Text,
  ActivityIndicator,
  StyleSheet,
  ViewStyle,
  TextStyle,
  StyleProp,
  View,
  GestureResponderEvent,
  AccessibilityProps,
} from 'react-native';
import { colors, borderRadius, typography, shadows } from '../../lib/theme';
import { PressableScale } from '../motion/PressableScale';

export type ButtonVariant = 'primary' | 'secondary' | 'gold' | 'outline' | 'destructive' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends AccessibilityProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  icon?: React.ReactNode;
  /** Occupe toute la largeur disponible */
  fullWidth?: boolean;
  testID?: string;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  style,
  textStyle,
  icon,
  fullWidth = false,
  testID,
  ...accessibility
}) => {
  const isDisabled = disabled || loading;

  const getContainerStyle = (): ViewStyle => {
    let base: ViewStyle = { ...styles.base };

    if (size === 'sm') base = { ...base, paddingVertical: 9, paddingHorizontal: 14, minHeight: 40 };
    if (size === 'md') base = { ...base, paddingVertical: 13, paddingHorizontal: 18, minHeight: 48 };
    if (size === 'lg') base = { ...base, paddingVertical: 17, paddingHorizontal: 24, minHeight: 56 };

    switch (variant) {
      case 'primary':
        base.backgroundColor = colors.primary;
        break;
      case 'secondary':
        base.backgroundColor = colors.midnight;
        break;
      case 'gold':
        base.backgroundColor = colors.gold;
        break;
      case 'outline':
        base.backgroundColor = colors.inputFill;
        base.borderWidth = 0;
        break;
      case 'destructive':
        base.backgroundColor = colors.error;
        break;
      case 'ghost':
        base.backgroundColor = 'transparent';
        break;
    }

    // Style épuré : aplats francs, sans ombre portée lourde.

    if (fullWidth) base.alignSelf = 'stretch';

    if (isDisabled) base.opacity = 0.55;

    return base;
  };

  const getTextStyle = (): TextStyle => {
    let base: TextStyle = { ...typography.button };

    switch (variant) {
      case 'primary':
      case 'secondary':
      case 'destructive':
        base.color = colors.textWhite;
        break;
      case 'gold':
        base.color = colors.midnight;
        break;
      case 'outline':
        base.color = colors.textPrimary;
        break;
      case 'ghost':
        base.color = colors.primary;
        break;
    }

    if (size === 'sm') base.fontSize = 13;
    if (size === 'lg') base.fontSize = 17;

    return base;
  };

  const spinnerColor =
    variant === 'outline' ? colors.textPrimary : variant === 'ghost' ? colors.primary : colors.textWhite;

  return (
    <PressableScale
      testID={testID}
      onPress={onPress as (e: GestureResponderEvent) => void}
      disabled={isDisabled}
      scaleTo={0.96}
      style={[getContainerStyle(), style]}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      accessibilityLabel={title}
      {...accessibility}
    >
      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={spinnerColor} />
          <Text style={[getTextStyle(), styles.loadingText]}>{title}</Text>
        </View>
      ) : (
        <View style={styles.contentRow}>
          {icon ? <View style={styles.iconWrapper}>{icon}</View> : null}
          <Text style={[getTextStyle(), textStyle]} numberOfLines={1}>
            {title}
          </Text>
        </View>
      )}
    </PressableScale>
  );
};

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    overflow: 'hidden',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingText: {
    opacity: 0.9,
  },
  iconWrapper: {
    marginRight: 8,
  },
});
