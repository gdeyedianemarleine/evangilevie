import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckSquare, Square, AlertCircle, RefreshCw } from '../../components/icons';
import { signUp, startDiscoverySession } from '../../lib/auth';
import { toUserMessage } from '../../lib/errors';
import { registerSchema, RegisterFormData } from '../../lib/schemas';
import { AuthShell } from '../../components/auth/AuthShell';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { AnimatedEntrance, PressableScale } from '../../components/motion';
import { colors, fonts, typography, spacing, borderRadius } from '../../lib/theme';

export default function RegisterScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    getValues,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      identifier: '',
      password: '',
      confirmPassword: '',
      termsAccepted: false as unknown as true,
    },
  });

  const termsAccepted = watch('termsAccepted');

  const handleContinueDiscovery = async () => {
    const values = getValues();
    const id = values.identifier?.trim() || 'disciple@evangileconnect.org';
    const isEmail = id.includes('@');
    await startDiscoverySession({
      email: isEmail ? id : undefined,
      phone: isEmail ? undefined : id,
      fullName: values.fullName?.trim() || 'Disciple Évangile',
    });
    router.replace('/(auth)/select-profile');
  };

  const onSubmit = async (data: RegisterFormData) => {
    if (loading) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const identifier = data.identifier.trim();
      const isEmail = identifier.includes('@');
      const result = await signUp({
        email: isEmail ? identifier : undefined,
        phone: isEmail ? undefined : identifier,
        password: data.password,
        fullName: data.fullName.trim(),
      });

      if (result.session) {
        // Confirmation désactivée côté serveur : session ouverte immédiatement.
        router.replace('/(auth)/select-profile');
      } else {
        router.replace({
          pathname: '/(auth)/verify-code',
          params: { identifier, mode: isEmail ? 'email' : 'phone', name: data.fullName.trim() },
        });
      }
    } catch (e) {
      setErrorMessage(toUserMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Rejoindre Évangile Connect"
      subtitle="Créez votre compte pour rejoindre votre assemblée et participer à la mission."
      backLabel="Retour"
    >
        <View style={styles.content}>
          {/* Message d'erreur avec option réessayer et mode découverte */}
          {errorMessage && (
            <AnimatedEntrance direction="up" distance={10}>
              <View style={styles.errorBox}>
                <AlertCircle size={20} color={colors.error} style={{ marginRight: 8, marginTop: 2 }} />
                <View style={styles.errorContent}>
                  <Text style={styles.errorBoxText}>{errorMessage}</Text>
                  <View style={styles.errorActions}>
                    <PressableScale
                      scaleTo={0.95}
                      style={styles.retryBtn}
                      onPress={handleSubmit(onSubmit)}
                      accessibilityRole="button"
                      accessibilityLabel="Réessayer l'inscription"
                    >
                      <RefreshCw size={14} color={colors.error} style={{ marginRight: 4 }} />
                      <Text style={styles.retryText}>Réessayer</Text>
                    </PressableScale>

                    <PressableScale
                      scaleTo={0.95}
                      style={styles.discoveryBtn}
                      onPress={handleContinueDiscovery}
                      accessibilityRole="button"
                      accessibilityLabel="Continuer en mode découverte"
                    >
                      <Text style={styles.discoveryText}>Continuer en mode découverte</Text>
                    </PressableScale>
                  </View>
                </View>
              </View>
            </AnimatedEntrance>
          )}

          <AnimatedEntrance direction="up" delay={120} distance={16}>
            <View style={styles.card}>
              <Controller
                control={control}
                name="fullName"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input
                    label="Nom et prénom *"
                    placeholder="Pasteur Jean Kouamé"
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    error={errors.fullName?.message}
                  />
                )}
              />

              <Controller
                control={control}
                name="identifier"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input
                    label="Adresse e-mail ou Téléphone *"
                    placeholder="jean.kouame@eglise.org ou +225 07..."
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    error={errors.identifier?.message}
                  />
                )}
              />

              <Controller
                control={control}
                name="password"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input
                    label="Mot de passe (8 caractères minimum) *"
                    placeholder="••••••••"
                    isPassword
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    error={errors.password?.message}
                  />
                )}
              />

              <Controller
                control={control}
                name="confirmPassword"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input
                    label="Confirmez le mot de passe *"
                    placeholder="••••••••"
                    isPassword
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    error={errors.confirmPassword?.message}
                  />
                )}
              />

              {/* Case à cocher : CGU et Confidentialité */}
              <PressableScale
                scaleTo={0.99}
                style={styles.termsRow}
                onPress={() => setValue('termsAccepted', !termsAccepted as true, { shouldValidate: true })}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: termsAccepted }}
                accessibilityLabel="Accepter les conditions d'utilisation et la politique de confidentialité"
              >
                {termsAccepted ? (
                  <CheckSquare size={20} color={colors.primary} style={{ marginTop: 2 }} />
                ) : (
                  <Square size={20} color={colors.textSecondary} style={{ marginTop: 2 }} />
                )}
                <Text style={styles.termsText}>
                  J'accepte les <Text style={styles.termsLink}>conditions d'utilisation</Text> et la{' '}
                  <Text style={styles.termsLink}>politique de confidentialité</Text> d'Évangile Connect.
                </Text>
              </PressableScale>
              {errors.termsAccepted && (
                <Text style={styles.errorText}>{errors.termsAccepted.message}</Text>
              )}

              <Button
                title="Créer mon compte"
                onPress={handleSubmit(onSubmit)}
                loading={loading}
                variant="gold"
                size="lg"
                style={styles.submitBtn}
              />

              <View style={styles.footerLink}>
                <Text style={styles.footerText}>Déjà un compte ? </Text>
                <PressableScale
                  scaleTo={0.94}
                  onPress={() => router.push('/(auth)/login')}
                  accessibilityRole="button"
                  accessibilityLabel="Se connecter"
                >
                  <Text style={styles.linkText}>Se connecter</Text>
                </PressableScale>
              </View>
            </View>
          </AnimatedEntrance>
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
  heroCard: {
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
  },
  heroBanner: {
    width: '100%',
    height: 148,
    justifyContent: 'flex-end',
    backgroundColor: colors.midnight,
  },
  heroBannerImg: {
    width: '100%',
    height: '100%',
  },
  heroOverlay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    backgroundColor: 'rgba(20,33,61,0.68)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(212,168,79,0.35)',
  },
  heroTextCol: {
    flex: 1,
  },
  heroBadge: {
    fontFamily: fonts.bold,
    fontSize: 10,
    letterSpacing: 1,
    color: colors.gold,
  },
  heroTitle: {
    ...typography.brand,
    fontSize: 20,
    color: colors.textWhite,
  },
  headerArea: {
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  title: {
    ...typography.brand,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  subtitle: {
    ...typography.bodySecondary,
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: spacing.md,
  },
  card: {
    paddingVertical: spacing.sm,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginVertical: spacing.sm,
    gap: 10,
  },
  termsText: {
    ...typography.caption,
    fontSize: 12,
    color: colors.textSecondary,
    flex: 1,
    lineHeight: 18,
  },
  termsLink: {
    color: colors.primary,
    fontWeight: '600',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FEF2F2',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    marginBottom: spacing.md,
  },
  errorContent: {
    flex: 1,
  },
  errorBoxText: {
    fontSize: 12,
    color: colors.error,
    lineHeight: 18,
  },
  errorActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: '#FEE2E2',
    borderRadius: 6,
  },
  retryText: {
    fontSize: 12,
    color: colors.error,
    fontWeight: '600',
  },
  discoveryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: '#EFF6FF',
    borderRadius: 6,
  },
  discoveryText: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: '600',
  },
  errorText: {
    ...typography.caption,
    color: colors.error,
    marginBottom: spacing.xs,
  },
  submitBtn: {
    marginTop: spacing.md,
  },
  footerLink: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: spacing.lg,
  },
  footerText: {
    ...typography.bodySecondary,
  },
  linkText: {
    ...typography.bodySecondary,
    color: colors.primary,
    fontWeight: '600',
  },
});
