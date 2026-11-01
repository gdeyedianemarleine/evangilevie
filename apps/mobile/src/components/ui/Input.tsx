import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TextInputProps,
  StyleSheet,
  TouchableOpacity,
  StyleProp,
  ViewStyle,
} from 'react-native';
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { colors, borderRadius, typography, spacing, fonts } from '../../lib/theme';
import { springs, easings } from '../../lib/motion';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  rightIcon?: React.ReactNode;
  leftIcon?: React.ReactNode;
  isPassword?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  /** Met le label au-dessus du champ (au lieu du label flottant) */
  staticLabel?: boolean;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  helperText,
  rightIcon,
  leftIcon,
  isPassword = false,
  style,
  containerStyle,
  staticLabel = false,
  ...props
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(!isPassword);

  const focusProgress = useSharedValue(0);
  const shake = useSharedValue(0);

  useEffect(() => {
    focusProgress.value = withTiming(isFocused ? 1 : 0, {
      duration: 200,
      easing: easings.standard,
    });
  }, [isFocused, focusProgress]);

  useEffect(() => {
    if (error) {
      shake.value = withSequence(
        withTiming(-5, { duration: 60 }),
        withTiming(5, { duration: 60 }),
        withTiming(-3, { duration: 60 }),
        withTiming(0, { duration: 60 }),
      );
    }
  }, [error, shake]);

  const containerAnimatedStyle = useAnimatedStyle(() => ({
    borderColor: error
      ? colors.error
      : interpolateColor(
          focusProgress.value,
          [0, 1],
          [colors.inputFill, colors.borderFocus],
        ),
    borderWidth: 1 + focusProgress.value * 0.5,
    backgroundColor: interpolateColor(focusProgress.value, [0, 1], [colors.inputFill, colors.surface]),
  }));

  const shakeAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shake.value }],
  }));

  return (
    <Animated.View style={[styles.container, shakeAnimatedStyle, containerStyle]}>
      {label && !staticLabel ? (
        <Animated.Text
          style={[
            styles.floatingLabel,
            isFocused && styles.floatingLabelActive,
            Boolean(error) && styles.floatingLabelError,
          ]}
        >
          {label}
        </Animated.Text>
      ) : null}

      {label && staticLabel ? <Text style={styles.label}>{label}</Text> : null}

      <Animated.View style={[styles.inputContainer, containerAnimatedStyle]}>
        {leftIcon ? <View style={styles.leftIconContainer}>{leftIcon}</View> : null}

        <TextInput
          placeholderTextColor={colors.textMuted}
          secureTextEntry={isPassword && !showPassword}
          style={[styles.input, isPassword && !showPassword && styles.passwordInput, style]}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          {...props}
        />

        {isPassword ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            onPress={() => setShowPassword(!showPassword)}
            style={styles.iconContainer}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.toggleText}>{showPassword ? 'Masquer' : 'Voir'}</Text>
          </TouchableOpacity>
        ) : (
          rightIcon && <View style={styles.iconContainer}>{rightIcon}</View>
        )}
      </Animated.View>

      {Boolean(error) ? (
        <Animated.Text style={styles.errorText}>{error}</Animated.Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.md,
    width: '100%',
  },
  label: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: colors.textPrimary,
    marginBottom: 6,
  },
  // Libellé au-dessus du champ (plus de positionnement absolu : évite le
  // chevauchement avec le champ et respecte l'agrandissement des polices).
  floatingLabel: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: 6,
    marginLeft: 2,
  },
  floatingLabelActive: {
    color: colors.primary,
  },
  floatingLabelError: {
    color: colors.error,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.inputFill,
    borderWidth: 1,
    borderColor: colors.inputFill,
    borderRadius: 12,
    minHeight: 50,
    paddingHorizontal: spacing.md,
  },
  leftIconContainer: {
    marginRight: spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
    paddingVertical: 12,
  },
  passwordInput: {
    letterSpacing: 1.5,
  },
  iconContainer: {
    marginLeft: spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  toggleText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
  },
  errorText: {
    ...typography.caption,
    fontSize: 12,
    color: colors.error,
    marginTop: 6,
  },
  helperText: {
    ...typography.caption,
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 6,
  },
});
