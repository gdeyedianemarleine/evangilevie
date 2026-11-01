import React, { useEffect, useRef } from 'react';
import {
  Animated,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Pressable,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from '../icons';
import { colors, fonts, spacing, borderRadius, typography } from '../../lib/theme';
import { useResponsive } from '../../lib/responsive';
import { PressableScale } from '../motion/PressableScale';
import { Portal } from './Portal';
import { useScreenFocused } from './AppModal';

interface FormSheetProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Pied fixe (boutons d'action) */
  footer?: React.ReactNode;
  /** Empêche la fermeture pendant un envoi */
  busy?: boolean;
}

/**
 * Feuille modale de formulaire : glisse depuis le bas sur téléphone,
 * boîte centrée sur tablette/web. Gère clavier, SafeArea et défilement.
 *
 * Affichée par un portail (pas de <Modal> natif) : sur Android, le
 * conteneur natif d'une Modal peut rester à 0 × 0 (contenu invisible,
 * seul le ✕ visible, écran bloqué). La feuille est masquée quand son
 * écran n'est plus affiché, et le bouton Retour d'Android la ferme.
 */
export const FormSheet: React.FC<FormSheetProps> = ({ visible, title, subtitle, onClose, children, footer, busy }) => {
  const insets = useSafeAreaInsets();
  const { isPhone } = useResponsive();
  const focused = useScreenFocused();
  const shown = visible && focused;
  const progress = useRef(new Animated.Value(0)).current;
  const close = () => {
    if (!busy) onClose();
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    if (!shown) {
      progress.setValue(0);
      return;
    }
    Animated.timing(progress, { toValue: 1, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start();
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeRef.current();
      return true;
    });
    return () => sub.remove();
  }, [shown, progress]);

  if (!shown) return null;

  return (
    <Portal>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.overlay, !isPhone && styles.overlayCentered]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: progress }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Fermer" accessibilityRole="button" />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheet,
            isPhone ? styles.sheetPhone : styles.sheetWide,
            { paddingBottom: Math.max(insets.bottom, spacing.lg) },
            {
              opacity: progress,
              transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [isPhone ? 60 : 16, 0] }) }],
            },
          ]}
          accessibilityViewIsModal
        >
          {isPhone && <View style={styles.handle} />}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} accessibilityRole="header">
                {title}
              </Text>
              {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            </View>
            <PressableScale
              onPress={close}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Fermer le formulaire"
              disabled={busy}
            >
              <X size={20} color={colors.textSecondary} />
            </PressableScale>
          </View>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Portal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    backgroundColor: 'rgba(20, 33, 61, 0.55)',
  },
  overlayCentered: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  sheet: {
    backgroundColor: colors.surface,
    maxHeight: '92%',
  },
  sheetPhone: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    width: '100%',
  },
  sheetWide: {
    borderRadius: 20,
    width: '100%',
    maxWidth: 600,
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    marginTop: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.md,
  },
  title: { ...typography.titleMedium, color: colors.midnight },
  subtitle: { ...typography.bodySecondary, marginTop: 2 },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.full,
    backgroundColor: colors.surfaceHover,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flexGrow: 0 },
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.lg, paddingTop: spacing.sm },
  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: 'row',
    gap: spacing.md,
  },
});

export const sheetFieldLabel = StyleSheet.create({
  label: { fontFamily: fonts.semiBold, fontSize: 13, color: colors.textPrimary, marginBottom: 8, marginTop: 4 },
});
