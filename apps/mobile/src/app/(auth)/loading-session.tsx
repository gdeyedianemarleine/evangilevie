import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { BrandMark, BrandWordmark, SPLASH_BACKGROUND_STOPS } from '../../components/visuals/BrandMark';
import { SymbolLoader } from '../../components/visuals/SymbolLoader';
import { GradientFill, GradientAvatar, GradientRing } from '../../components/visuals/Gradient';
import { AnimatedEntrance, PressableScale } from '../../components/motion';
import { Church as ChurchIcon, ChevronRight, CheckCircle2, UserCheck, Heart } from '../../components/icons';
import { colors, fonts, typography, spacing, borderRadius } from '../../lib/theme';
import { useAuth } from '../../hooks/useAuth';
import { useChurch } from '../../hooks/useChurch';
import { getRoleLabel } from '../../lib/permissions';
import { formatCountryLabel } from '../../lib/geo';
import { Button } from '../../components/ui/Button';
import { Church } from '../../types/database.types';

export default function LoadingSessionScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { activeChurch, memberships, loading: churchLoading, error, refreshChurches, switchChurch } = useChurch();
  const [startedAt] = useState(() => Date.now());

  const activeMemberships = useMemo(
    () => memberships.filter((m) => m.status === 'active' && m.church && m.church.is_active !== false),
    [memberships],
  );

  const hasMultipleChurches = activeMemberships.length > 1;

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace('/(auth)/login');
      return;
    }
    if (churchLoading || error) return;

    // Si l'utilisateur appartient à plusieurs églises, on lui présente le sélecteur d'organisation (Section 8)
    if (hasMultipleChurches) return;

    // Accueil unique : Réseau social chrétien style Facebook
    const target = '/(app)/(tabs)';
    const wait = Math.max(0, 300 - (Date.now() - startedAt));
    const timer = setTimeout(() => router.replace(target as any), wait);
    return () => clearTimeout(timer);
  }, [authLoading, user, churchLoading, error, activeChurch, hasMultipleChurches, router, startedAt]);

  const handleSelectChurch = (church: Church) => {
    switchChurch(church);
    router.replace('/(app)/(tabs)');
  };

  const handleContinuePersonalSpace = () => {
    router.replace('/(app)/(tabs)');
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <GradientFill stops={SPLASH_BACKGROUND_STOPS} direction="vertical" />

      {hasMultipleChurches ? (
        <ScrollView contentContainerStyle={styles.selectorScroll} showsVerticalScrollIndicator={false}>
          <AnimatedEntrance direction="down" distance={12}>
            <View style={{ alignItems: 'center', marginBottom: spacing.md }}>
              <BrandMark size={72} />
              <View style={{ marginTop: spacing.xs }}>
                <BrandWordmark tone="light" size={24} layout="inline" />
              </View>
            </View>
          </AnimatedEntrance>

          <AnimatedEntrance direction="up" delay={80}>
            <Text style={styles.selectorTitle}>Choisissez votre assemblée</Text>
            <Text style={styles.selectorSubtitle}>
              Vous appartenez à plusieurs églises. Sélectionnez l’espace avec lequel vous souhaitez interagir aujourd’hui.
            </Text>
          </AnimatedEntrance>

          <View style={styles.churchList}>
            {activeMemberships.map((m, index) => {
              const church = m.church!;
              const isCurrent = church.id === activeChurch?.id;
              const roleText = getRoleLabel(m.role);
              const location = [church.city, church.country ? formatCountryLabel(church.country) : null]
                .filter(Boolean)
                .join(', ');

              return (
                <AnimatedEntrance key={m.id} direction="up" delay={120 + index * 60} distance={10}>
                  <PressableScale
                    onPress={() => handleSelectChurch(church)}
                    scaleTo={0.97}
                    style={[styles.churchCard, isCurrent && styles.churchCardActive]}
                    accessibilityRole="button"
                    accessibilityLabel={`Ouvrir ${church.name}, rôle : ${roleText}`}
                  >
                    <GradientRing size={52} thickness={2.2} gap={2}>
                      <GradientAvatar name={church.name} size={42} icon={<ChurchIcon size={20} color="#FFFFFF" strokeWidth={1.9} />} />
                    </GradientRing>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.churchName} numberOfLines={1}>{church.name}</Text>
                      {location ? <Text style={styles.churchLocation} numberOfLines={1}>{location}</Text> : null}
                      <View style={styles.roleBadge}>
                        <UserCheck size={12} color={colors.gold} strokeWidth={2} />
                        <Text style={styles.roleBadgeText}>{roleText}</Text>
                      </View>
                    </View>
                    <ChevronRight size={20} color={colors.goldLight} />
                  </PressableScale>
                </AnimatedEntrance>
              );
            })}
          </View>

          <AnimatedEntrance direction="up" delay={260} distance={10}>
            <PressableScale
              onPress={handleContinuePersonalSpace}
              scaleTo={0.96}
              style={styles.personalSpaceButton}
              accessibilityRole="button"
              accessibilityLabel="Continuer dans mon espace personnel"
            >
              <Heart size={18} color="#FFFFFF" strokeWidth={2} />
              <Text style={styles.personalSpaceText}>Continuer dans l’espace personnel (méditation & foi)</Text>
            </PressableScale>
          </AnimatedEntrance>
        </ScrollView>
      ) : (
        <View style={styles.loadingArea}>
          <AnimatedEntrance direction="scale" distance={14}>
            <BrandMark size={104} />
          </AnimatedEntrance>

          <AnimatedEntrance direction="up" delay={80}>
            <View style={{ marginTop: spacing.md }}>
              <BrandWordmark tone="light" size={30} layout="inline" />
            </View>
          </AnimatedEntrance>

          <AnimatedEntrance direction="up" delay={160}>
            <Text style={styles.title} maxFontSizeMultiplier={1.2}>Préparation de votre espace</Text>
          </AnimatedEntrance>

          <AnimatedEntrance direction="up" delay={220} distance={12}>
            <Text style={styles.verse} maxFontSizeMultiplier={1.25}>
              « Que la grâce du Seigneur Jésus-Christ, l'amour de Dieu, et la communication du Saint-Esprit, soient avec vous tous ! »
            </Text>
            <Text style={styles.reference}>2 Corinthiens 13:13</Text>
          </AnimatedEntrance>

          {error ? (
            <AnimatedEntrance direction="up" distance={10}>
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
                <Button title="Réessayer" onPress={() => refreshChurches()} variant="gold" size="sm" />
              </View>
            </AnimatedEntrance>
          ) : (
            <AnimatedEntrance direction="up" delay={320} distance={10}>
              <View style={styles.loaderArea}>
                <SymbolLoader size={84} accessibilityLabel="Connexion à votre assemblée" />
                <Text style={styles.loaderText} maxFontSizeMultiplier={1.2}>Merci de patienter…</Text>
              </View>
            </AnimatedEntrance>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.midnight,
  },
  loadingArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  selectorScroll: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl + spacing.lg,
    paddingBottom: spacing.xxl,
    alignItems: 'center',
  },
  selectorTitle: {
    fontFamily: fonts.extraBold,
    fontSize: 22,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  selectorSubtitle: {
    ...typography.bodySecondary,
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 340,
    lineHeight: 19,
    marginBottom: spacing.lg,
  },
  churchList: {
    width: '100%',
    maxWidth: 420,
    gap: spacing.sm,
  },
  churchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  churchCardActive: {
    borderColor: colors.gold,
    backgroundColor: 'rgba(212, 168, 79, 0.12)',
  },
  churchName: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: '#FFFFFF',
  },
  churchLocation: {
    ...typography.caption,
    color: 'rgba(255, 255, 255, 0.72)',
    marginTop: 2,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(20, 33, 61, 0.65)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: borderRadius.full,
    marginTop: 6,
    borderWidth: 1,
    borderColor: 'rgba(212, 168, 79, 0.4)',
  },
  roleBadgeText: {
    fontFamily: fonts.semiBold,
    fontSize: 11,
    color: colors.goldLight,
  },
  personalSpaceButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: spacing.xl,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  personalSpaceText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: '#FFFFFF',
  },
  errorBox: {
    marginTop: spacing.xxl,
    alignItems: 'center',
    gap: spacing.md,
    maxWidth: 360,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    padding: spacing.lg,
  },
  errorText: { ...typography.bodySecondary, color: '#FECACA', textAlign: 'center' },
  title: {
    ...typography.titleMedium,
    color: colors.textWhite,
    marginTop: spacing.lg,
    textAlign: 'center',
  },
  verse: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
    marginTop: spacing.md,
    maxWidth: 420,
    lineHeight: 22,
    fontStyle: 'italic',
  },
  reference: {
    fontFamily: fonts.semiBold,
    fontSize: 12,
    color: colors.gold,
    marginTop: 6,
    textAlign: 'center',
  },
  loaderArea: {
    alignItems: 'center',
    marginTop: spacing.xxl,
    gap: 10,
  },
  loaderText: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.9)',
    fontSize: 13,
  },
});
