import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, RotateCw, MailCheck } from '../../components/icons';
import { AuthShell } from '../../components/auth/AuthShell';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { AnimatedEntrance, PressableScale } from '../../components/motion';
import { colors, fonts, typography, spacing, borderRadius, iconStroke } from '../../lib/theme';
import { verifyOtp, resendSignupCode } from '../../lib/auth';
import { toUserMessage } from '../../lib/errors';
import { verifyCodeSchema } from '../../lib/schemas';

/**
 * Vérification du compte après inscription.
 * - Code à 6 chiffres reçu par e-mail (ou SMS) : vérifié auprès de Supabase Auth.
 * - Si le projet envoie un lien de confirmation, l'utilisateur peut cliquer
 *   le lien puis se connecter normalement.
 */
export default function VerifyCodeScreen() {
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ identifier?: string; mode?: string }>();
  const identifier = params.identifier ?? '';
  const isEmail = params.mode !== 'phone';
  const [countdown, setCountdown] = useState(45);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { control, handleSubmit, formState: { errors } } = useForm<{ code: string }>({
    resolver: zodResolver(verifyCodeSchema),
    defaultValues: { code: '' },
  });

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const onVerify = async ({ code }: { code: string }) => {
    if (loading || !identifier) return;
    setLoading(true);
    setError(null);
    try {
      await verifyOtp(isEmail ? { email: identifier, token: code } : { phone: identifier, token: code });
      toast.success('Compte vérifié', 'Bienvenue dans Évangile Connect !');
      router.replace('/(auth)/select-profile');
    } catch (e) {
      setError(toUserMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const onResend = async () => {
    if (resending || !identifier) return;
    setResending(true);
    try {
      await resendSignupCode(isEmail ? { email: identifier } : { phone: identifier });
      setCountdown(45);
      toast.info('Nouveau code envoyé', identifier);
    } catch (e) {
      toast.error('Envoi impossible', toUserMessage(e));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthShell
      title="Vérification du compte"
      subtitle={`Un message de confirmation a été envoyé à ${identifier || 'votre adresse'}.`}
      backLabel="Retour"
    >
      <View style={styles.content}>
        <AnimatedEntrance direction="up" delay={120} distance={16}>
          <View style={styles.card}>
            <Controller
              control={control}
              name="code"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input
                  label="Code à 6 chiffres"
                  placeholder="123456"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={value}
                  onBlur={onBlur}
                  onChangeText={(t) => onChange(t.replace(/[^0-9]/g, ''))}
                  error={errors.code?.message ?? error ?? undefined}
                  textContentType="oneTimeCode"
                  style={{ fontSize: 22, letterSpacing: 8, textAlign: 'center' }}
                  autoComplete="one-time-code"
                />
              )}
            />

            <Button
              title="Confirmer mon compte"
              onPress={handleSubmit(onVerify)}
              loading={loading}
              disabled={!identifier}
              variant="gold"
              size="lg"
              fullWidth
            />

            <View style={styles.resendRow}>
              {countdown > 0 ? (
                <Text style={styles.countdown}>Renvoyer un code dans {countdown} s</Text>
              ) : (
                <PressableScale
                  onPress={onResend}
                  style={styles.resendBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Renvoyer le code"
                  disabled={resending}
                >
                  <RotateCw size={18} color={colors.primary} strokeWidth={iconStroke.regular} />
                  <Text style={styles.resendText}>{resending ? 'Envoi…' : 'Renvoyer le code'}</Text>
                </PressableScale>
              )}
            </View>

            <View style={styles.linkHint}>
              <MailCheck size={20} color={colors.textSecondary} strokeWidth={iconStroke.regular} />
              <Text style={styles.linkHintText}>
                Vous avez reçu un lien plutôt qu'un code ? Cliquez-le pour confirmer votre adresse, puis connectez-vous.
              </Text>
            </View>
            <Button
              title="J'ai confirmé via le lien — me connecter"
              onPress={() => router.replace('/(auth)/login')}
              variant="ghost"
              size="sm"
              fullWidth
            />
          </View>
        </AnimatedEntrance>
      </View>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingBottom: spacing.xl },
  hero: { alignItems: 'center', marginBottom: spacing.lg },
  iconBox: {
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
  title: { ...typography.brand, fontSize: 24, textAlign: 'center' },
  subtitle: { ...typography.bodySecondary, textAlign: 'center', marginTop: 6, fontSize: 14, lineHeight: 20 },
  highlight: { fontFamily: fonts.bold, color: colors.midnight },
  card: {
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  resendRow: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  countdown: { ...typography.bodySecondary },
  resendBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12 },
  resendText: { fontFamily: fonts.bold, color: colors.primary, fontSize: 14 },
  linkHint: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: colors.inputFill,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
  },
  linkHintText: { ...typography.bodySecondary, flex: 1 },
});
