// ====================================================================
// ÉVANGILE CONNECT — GARDE DE ROUTE PAR PERMISSION
// <RequirePermission perm="people.view_own"> … </RequirePermission>
// Affiche un écran sobre « Accès réservé » (avec retour vers le menu)
// si la permission n'est pas accordée. La RLS Supabase reste l'autorité :
// cette garde évite seulement d'exposer des écrans et actions non permis.
// ====================================================================

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Lock } from '../icons';
import { Button } from '../ui/Button';
import { StateFeedback } from '../ui/StateFeedback';
import { AnimatedEntrance } from '../motion/AnimatedEntrance';
import { useAuth } from '../../hooks/useAuth';
import { useChurch } from '../../hooks/useChurch';
import { usePermissions } from '../../hooks/usePermissions';
import type { Permission } from '../../lib/permissions';
import { colors, fonts, spacing } from '../../lib/theme';

export interface RequirePermissionProps {
  /** Permission exigée. */
  perm?: Permission;
  /** Au moins une de ces permissions (alternative à `perm`). */
  anyOf?: Permission[];
  children: React.ReactNode;
  /** Route de repli du bouton « Retour » (par défaut : onglet Menu). */
  fallbackRoute?: string;
  /** Titre personnalisé de l'écran d'accès refusé. */
  deniedTitle?: string;
  deniedMessage?: string;
}

export const AccessDenied: React.FC<{
  title?: string;
  message: string;
  actionLabel: string;
  onAction: () => void;
}> = ({ title = 'Accès réservé', message, actionLabel, onAction }) => (
  <View style={styles.wrap} accessibilityRole="alert">
    <AnimatedEntrance direction="up" distance={12} style={styles.card}>
      <View style={styles.iconCircle}>
        <Lock size={26} color={colors.midnight} />
      </View>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.message}>{message}</Text>
      <Button title={actionLabel} onPress={onAction} variant="outline" style={styles.button} />
    </AnimatedEntrance>
  </View>
);

export const RequirePermission: React.FC<RequirePermissionProps> = ({
  perm,
  anyOf,
  children,
  fallbackRoute = '/(app)/(tabs)/menu',
  deniedTitle,
  deniedMessage,
}) => {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { loading: churchLoading } = useChurch();
  const { can, hasChurch, roleBadge } = usePermissions();

  const required = anyOf ?? (perm ? [perm] : []);
  const allowed = required.length === 0 || required.some((p) => can(p));

  if (authLoading || (user && churchLoading)) {
    return (
      <View style={styles.wrap}>
        <StateFeedback type="loading" message="Vérification de vos droits…" />
      </View>
    );
  }

  if (!user) {
    return (
      <AccessDenied
        title="Connexion requise"
        message="Connectez-vous à votre compte Évangile Connect pour accéder à cette section."
        actionLabel="Se connecter"
        onAction={() => router.replace('/(auth)/login' as any)}
      />
    );
  }

  if (!allowed) {
    const message =
      deniedMessage ??
      (!hasChurch
        ? 'Cette section est réservée aux membres d’une église. Rejoignez votre assemblée depuis le menu pour y accéder.'
        : `Cette section n’est pas disponible pour votre rôle (${roleBadge}). Rapprochez-vous de votre pasteur ou d’un administrateur si vous pensez en avoir besoin.`);
    return (
      <AccessDenied
        title={deniedTitle}
        message={message}
        actionLabel="Retour au menu"
        onAction={() => {
          if (router.canGoBack()) router.back();
          else router.replace(fallbackRoute as any);
        }}
      />
    );
  }

  return <>{children}</>;
};

/** Variante HOC pour protéger l'export par défaut d'un écran. */
export function withPermission<P extends object>(
  Screen: React.ComponentType<P>,
  guard: Omit<RequirePermissionProps, 'children'>,
): React.FC<P> {
  const Guarded: React.FC<P> = (props) => (
    <RequirePermission {...guard}>
      <Screen {...props} />
    </RequirePermission>
  );
  Guarded.displayName = `withPermission(${Screen.displayName || Screen.name || 'Screen'})`;
  return Guarded;
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.background,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    alignItems: 'center',
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.goldLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 20,
    color: colors.midnight,
    textAlign: 'center',
  },
  message: {
    fontFamily: fonts.regular,
    fontSize: 14.5,
    lineHeight: 21,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  button: {
    marginTop: spacing.lg,
    alignSelf: 'stretch',
  },
});
