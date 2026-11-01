import React from 'react';
import { View, Text, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { Inbox, AlertTriangle, Loader2, RefreshCw } from '../icons';
import { colors, typography, spacing, borderRadius, fonts } from '../../lib/theme';
import { Button } from './Button';
import { AnimatedEntrance } from '../motion/AnimatedEntrance';
import { SkeletonList } from '../motion/Skeleton';

interface StateFeedbackProps {
  type: 'loading' | 'empty' | 'error';
  title?: string;
  message?: string;
  onRetry?: () => void;
  actionTitle?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
  /** Nombre de squelettes affichés en mode chargement */
  skeletonCount?: number;
  /** Icône personnalisée de l'état vide (trait fin) */
  icon?: React.ReactNode;
}

export const StateFeedback: React.FC<StateFeedbackProps> = ({
  type,
  title,
  message,
  onRetry,
  actionTitle,
  onAction,
  style,
  skeletonCount = 3,
  icon,
}) => {
  if (type === 'loading') {
    if (!message) {
      return (
        <View style={[styles.skeletonContainer, style]}>
          <SkeletonList count={skeletonCount} variant="row" />
        </View>
      );
    }

    return (
      <AnimatedEntrance direction="up" distance={10} style={[styles.container, style]}>
        <View style={styles.spinnerBox}>
          <Loader2 size={22} color={colors.primary} />
        </View>
        <Text style={styles.loadingText}>{message}</Text>
      </AnimatedEntrance>
    );
  }

  if (type === 'error') {
    return (
      <AnimatedEntrance direction="up" distance={12} style={[styles.container, style]}>
        <View style={[styles.iconBox, styles.iconBoxError]}>
          <AlertTriangle size={32} color={colors.error} strokeWidth={1.6} />
        </View>
        <Text style={styles.errorTitle}>{title || 'Une erreur est survenue'}</Text>
        <Text style={styles.message}>
          {message || 'Impossible de charger les informations. Vérifiez votre connexion.'}
        </Text>
        {onRetry && (
          <Button
            title="Réessayer"
            onPress={onRetry}
            variant="outline"
            size="sm"
            icon={<RefreshCw size={15} color={colors.primary} />}
            style={styles.actionBtn}
          />
        )}
      </AnimatedEntrance>
    );
  }

  return (
    <AnimatedEntrance direction="up" distance={12} style={[styles.container, style]}>
      <View style={styles.iconBox}>
        {icon ?? <Inbox size={32} color={colors.textPrimary} strokeWidth={1.6} />}
      </View>
      <Text style={styles.emptyTitle}>{title || 'Aucun élément disponible'}</Text>
      {message && <Text style={styles.message}>{message}</Text>}
      {onAction && actionTitle && (
        <Button
          title={actionTitle}
          onPress={onAction}
          variant="primary"
          size="sm"
          style={styles.actionBtn}
        />
      )}
    </AnimatedEntrance>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 180,
  },
  skeletonContainer: {
    paddingVertical: spacing.sm,
    width: '100%',
  },
  spinnerBox: {
    width: 46,
    height: 46,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBox: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 2,
    borderColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  iconBoxError: {
    borderColor: colors.error,
  },
  loadingText: {
    ...typography.bodySecondary,
    marginTop: spacing.md,
  },
  errorTitle: {
    ...typography.titleSmall,
    color: colors.error,
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  emptyTitle: {
    fontFamily: fonts.extraBold,
    fontSize: 19,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  message: {
    ...typography.bodySecondary,
    textAlign: 'center',
    marginBottom: spacing.md,
    maxWidth: 380,
  },
  actionBtn: {
    marginTop: spacing.xs,
  },
});
