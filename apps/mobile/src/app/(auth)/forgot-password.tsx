import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { KeyRound, ArrowLeft, CheckCircle2 } from '../../components/icons';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { requestPasswordReset } from '../../lib/auth';
import { toUserMessage } from '../../lib/errors';
import { forgotPasswordSchema } from '../../lib/schemas';
import { AuthShell } from '../../components/auth/AuthShell';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { AnimatedEntrance, PressableScale } from '../../components/motion';
import { colors, fonts, typography, spacing, borderRadius, iconStroke } from '../../lib/theme';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState: { errors } } = useForm<{ email: string }>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const handleReset = async ({ email }: { email: string }) => {
    if (loading) return;
    try {
      setLoading(true);
      setError(null);
      await requestPasswordReset(email);
      setSentTo(email.trim());
      setIsSent(true);
    } catch (e) {
      setError(toUserMessage(e, "Impossible d'envoyer l'e-mail de réinitialisation."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Mot de passe oublié ?"
      subtitle="Saisissez l'adresse e-mail associée à votre compte. Nous vous enverrons un lien sécurisé pour créer un nouveau mot de passe."
      backLabel="Retour à la connexion"
    >
        <View style={styles.content}>
          {isSent ? (
            <AnimatedEntrance direction="up" delay={220} distance={16}>
              <View style={styles.successCard}>
                <CheckCircle2 size={44} color={colors.success} strokeWidth={iconStroke.thin} style={{ marginBottom: 12 }} />
                <Text style={styles.successTitle}>E-mail de réinitialisation envoyé !</Text>
                <Text style={styles.successDesc}>
                  Consultez votre boîte de réception à l'adresse <Text style={styles.successEmail}>{sentTo}</Text> et suivez les instructions.
                </Text>
                <Button
                  title="Retourner à la connexion"
                  onPress={() => router.replace('/(auth)/login')}
                  variant="primary"
                  size="md"
                  style={styles.successBtn}
                />
              </View>
            </AnimatedEntrance>
          ) : (
            <AnimatedEntrance direction="up" delay={220} distance={16}>
              <View style={styles.card}>
                <Controller
                  control={control}
                  name="email"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <Input
                      label="Adresse e-mail"
                      placeholder="pasteur@mon-eglise.org"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoComplete="email"
                      value={value}
                      onBlur={onBlur}
                      onChangeText={onChange}
                      error={errors.email?.message ?? error ?? undefined}
                    />
                  )}
                />

                <Button
                  title="Envoyer le lien"
                  onPress={handleSubmit(handleReset)}
                  loading={loading}
                  variant="gold"
                  size="lg"
                  style={styles.submitBtn}
                />
              </View>
            </AnimatedEntrance>
          )}
        </View>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.lg,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  heroBlock: {
    alignItems: 'center',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginBottom: spacing.lg,
    gap: 8,
    minHeight: 44,
  },
  backText: {
    ...typography.bodySecondary,
    fontWeight: '600',
    color: colors.midnight,
  },
  iconContainer: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    borderColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    ...typography.brand,
    fontSize: 24,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.bodySecondary,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: spacing.xl,
    paddingHorizontal: spacing.md,
    lineHeight: 20,
  },
  card: {
    paddingVertical: spacing.sm,
  },
  submitBtn: {
    marginTop: spacing.sm,
  },
  successCard: {
    backgroundColor: colors.surface,
    padding: spacing.xl,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    alignItems: 'center',
  },
  successTitle: {
    fontFamily: fonts.semiBold,
    fontSize: 16,
    color: '#15803D',
    textAlign: 'center',
  },
  successDesc: {
    ...typography.bodySecondary,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
  successEmail: {
    fontWeight: '700',
  },
  successBtn: {
    marginTop: spacing.md,
    width: '100%',
  },
});
