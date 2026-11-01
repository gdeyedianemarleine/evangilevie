import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Mail, Phone, AlertCircle, RefreshCw } from '../../components/icons';
import { signInWithPassword, startDiscoverySession } from '../../lib/auth';
import { toUserMessage } from '../../lib/errors';
import { emailLoginSchema, phoneLoginSchema } from '../../lib/schemas';
import { AuthShell } from '../../components/auth/AuthShell';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { AnimatedEntrance, PressableScale } from '../../components/motion';
import { colors, fonts, typography, spacing, borderRadius } from '../../lib/theme';

export default function LoginScreen() {
  const router = useRouter();
  const [authMode, setAuthMode] = useState<'email' | 'phone'>('email');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const currentSchema = authMode === 'email' ? emailLoginSchema : phoneLoginSchema;

  const {
    control,
    handleSubmit,
    reset,
    getValues,
    formState: { errors },
  } = useForm<{ identifier: string; password: string }>({
    resolver: zodResolver(currentSchema),
    defaultValues: {
      identifier: '',
      password: '',
    },
  });

  const handleModeChange = (mode: 'email' | 'phone') => {
    setAuthMode(mode);
    setErrorMessage(null);
    reset({ identifier: '', password: '' });
  };

  const handleContinueDiscovery = async () => {
    const id = getValues('identifier')?.trim() || 'disciple@evangileconnect.org';
    const isEmail = id.includes('@');
    await startDiscoverySession({
      email: isEmail ? id : undefined,
      phone: isEmail ? undefined : id,
    });
    router.replace('/(auth)/loading-session');
  };

  const onSubmit = async (data: { identifier: string; password: string }) => {
    if (loading) return;
    setLoading(true);
    setErrorMessage(null);

    const credentials =
      authMode === 'email'
        ? { email: data.identifier.trim(), password: data.password }
        : { phone: data.identifier.trim(), password: data.password };

    try {
      await signInWithPassword(credentials);
      router.replace('/(auth)/loading-session');
    } catch (e: any) {
      setErrorMessage(
        authMode === 'phone' && /invalid login/i.test(String(e?.message))
          ? 'Numéro de téléphone ou mot de passe incorrect.'
          : toUserMessage(e),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Heureux de vous revoir"
      subtitle="Connectez-vous pour retrouver votre communauté et poursuivre votre service."
      backLabel="Retour à l'accueil"
    >
        <View style={styles.content}>
          {/* Onglet sélecteur : E-mail ou Téléphone */}
          <AnimatedEntrance direction="up" delay={90}>
            <View style={styles.modeTabs}>
              <PressableScale
                scaleTo={0.97}
                style={[styles.tabButton, authMode === 'email' && styles.activeTab]}
                onPress={() => handleModeChange('email')}
                accessibilityRole="tab"
                accessibilityState={{ selected: authMode === 'email' }}
              >
                <Mail size={18} color={authMode === 'email' ? colors.textPrimary : colors.textMuted} strokeWidth={authMode === 'email' ? 2.2 : 1.8} />
                <Text style={[styles.tabText, authMode === 'email' && styles.activeTabText]} numberOfLines={1}>
                  Adresse e-mail
                </Text>
              </PressableScale>

              <PressableScale
                scaleTo={0.97}
                style={[styles.tabButton, authMode === 'phone' && styles.activeTab]}
                onPress={() => handleModeChange('phone')}
                accessibilityRole="tab"
                accessibilityState={{ selected: authMode === 'phone' }}
              >
                <Phone size={18} color={authMode === 'phone' ? colors.textPrimary : colors.textMuted} strokeWidth={authMode === 'phone' ? 2.2 : 1.8} />
                <Text style={[styles.tabText, authMode === 'phone' && styles.activeTabText]} numberOfLines={1}>
                  Téléphone
                </Text>
              </PressableScale>
            </View>
          </AnimatedEntrance>

          {/* Message d'erreur avec option réessayer */}
          {errorMessage && (
            <AnimatedEntrance direction="up" distance={10}>
              <View style={styles.errorBox}>
                <AlertCircle size={20} color={colors.error} style={{ marginRight: 8, marginTop: 2 }} />
                <View style={styles.errorContent}>
                  <Text style={styles.errorText}>{errorMessage}</Text>
                  <View style={styles.errorActions}>
                    <PressableScale
                      scaleTo={0.94}
                      style={styles.retryBtn}
                      onPress={handleSubmit(onSubmit)}
                      accessibilityRole="button"
                      accessibilityLabel="Réessayer la connexion"
                    >
                      <RefreshCw size={14} color={colors.error} style={{ marginRight: 4 }} />
                      <Text style={styles.retryText}>Réessayer</Text>
                    </PressableScale>
                    <PressableScale
                      scaleTo={0.94}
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

          {/* Formulaire de connexion */}
          <AnimatedEntrance direction="up" delay={170} distance={16}>
            <View style={styles.card}>
              <Controller
                control={control}
                name="identifier"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input
                    label={authMode === 'email' ? 'Adresse e-mail' : 'Numéro de téléphone'}
                    placeholder={authMode === 'email' ? 'pasteur@mon-eglise.org' : '+225 07 00 00 00 00'}
                    keyboardType={authMode === 'email' ? 'email-address' : 'phone-pad'}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete={authMode === 'email' ? 'email' : 'tel'}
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
                    label="Mot de passe"
                    placeholder="••••••••"
                    isPassword
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    error={errors.password?.message}
                  />
                )}
              />

              {/* Mot de passe oublié */}
              <PressableScale
                scaleTo={0.95}
                onPress={() => router.push('/(auth)/forgot-password')}
                style={styles.forgotPasswordContainer}
                accessibilityRole="button"
                accessibilityLabel="Mot de passe oublié"
              >
                <Text style={styles.forgotPasswordText}>Mot de passe oublié ?</Text>
              </PressableScale>

              <Button
                title="Se connecter"
                onPress={handleSubmit(onSubmit)}
                loading={loading}
                variant="gold"
                size="lg"
                style={styles.submitBtn}
              />

              <View style={styles.orRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <View style={styles.orLine} />
                <Text style={styles.orText}>OU</Text>
                <View style={styles.orLine} />
              </View>

              <View style={styles.footerLink}>
                <Text style={styles.footerText}>Pas encore de compte ? </Text>
                <PressableScale
                  scaleTo={0.94}
                  onPress={() => router.push('/(auth)/register')}
                  accessibilityRole="button"
                  accessibilityLabel="Créer un compte"
                >
                  <Text style={styles.linkText}>Créer un compte</Text>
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
    justifyContent: 'center',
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
    height: 152,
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
  headerArea: {
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  wordmark: {
    ...typography.brand,
    fontSize: 22,
    color: colors.textWhite,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.textPrimary,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xl },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  orText: { fontFamily: fonts.bold, fontSize: 13, color: colors.textSecondary },
  subtitle: {
    ...typography.bodySecondary,
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: spacing.md,
  },
  modeTabs: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    marginBottom: spacing.md,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    gap: 8,
    borderBottomWidth: 1.5,
    borderBottomColor: 'transparent',
    marginBottom: -1,
  },
  activeTab: {
    borderBottomColor: colors.textPrimary,
  },
  tabText: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.textMuted,
  },
  activeTabText: {
    color: colors.textPrimary,
    fontFamily: fonts.bold,
  },
  errorBox: {
    flexDirection: 'row',
    backgroundColor: colors.errorLight,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorContent: {
    flex: 1,
  },
  errorText: {
    ...typography.caption,
    color: colors.error,
    fontSize: 13,
    lineHeight: 18,
  },
  errorActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    marginTop: 6,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  retryText: {
    ...typography.caption,
    color: colors.error,
    fontWeight: '700',
    textDecorationLine: 'underline',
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
  card: {
    paddingVertical: spacing.sm,
  },
  forgotPasswordContainer: {
    alignSelf: 'flex-end',
    marginBottom: spacing.md,
    minHeight: 44,
    justifyContent: 'center',
  },
  forgotPasswordText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.primary,
  },
  submitBtn: {
    marginTop: spacing.xs,
  },
  footerLink: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.md,
    minHeight: 44,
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
