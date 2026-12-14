// ====================================================================
// ÉVANGILE CONNECT — GABARIT DES ÉCRANS D'AUTHENTIFICATION
// Identité de l'écran de bienvenue : en-tête photo + voile bleu nuit,
// logo, titre blanc, puis carte blanche arrondie qui porte le formulaire.
// ====================================================================

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
  ImageSourcePropType,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from '../icons';
import { PressableScale } from '../motion/PressableScale';
import { AnimatedEntrance } from '../motion/AnimatedEntrance';
import { GradientFill } from '../visuals/Gradient';
import { BrandMark, BrandWordmark } from '../visuals/BrandMark';
import { BRAND_IMAGES } from '../../lib/brandImages';
import { colors, fonts } from '../../lib/theme';

const NIGHT = '#0F1B36';

interface AuthShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  /** Retour : par défaut, écran précédent ou écran de bienvenue. */
  onBack?: () => void;
  backLabel?: string;
  /** Masque le bouton retour (ex. écran atteint par remplacement). */
  hideBack?: boolean;
  image?: ImageSourcePropType;
}

export const AuthShell: React.FC<AuthShellProps> = ({
  title,
  subtitle,
  children,
  onBack,
  backLabel = 'Retour',
  hideBack = false,
  image = BRAND_IMAGES.welcomeHero,
}) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = height < 680 || width < 360;
  const heroHeight = insets.top + (compact ? 210 : 260);

  const handleBack = () => {
    if (onBack) return onBack();
    if (router.canGoBack()) router.back();
    else router.replace('/public');
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {/* En-tête photo */}
          <View style={[styles.hero, { minHeight: heroHeight }]}>
            <Image source={image} style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} resizeMode="cover" accessibilityIgnoresInvertColors />
            <GradientFill
              direction="vertical"
              stops={[
                { offset: 0, color: NIGHT, opacity: 0.8 },
                { offset: 0.45, color: NIGHT, opacity: 0.55 },
                { offset: 1, color: NIGHT, opacity: 0.92 },
              ]}
            />
            <View style={[styles.heroInner, { paddingTop: insets.top + 8 }]}>
              <View style={styles.heroTop}>
                {hideBack ? (
                  <View style={[styles.backBtn, { backgroundColor: "transparent" }]} />
                ) : (
                  <PressableScale
                    onPress={handleBack}
                    scaleTo={0.92}
                    style={styles.backBtn}
                    accessibilityRole="button"
                    accessibilityLabel={backLabel}
                  >
                    <ArrowLeft size={22} color={colors.textWhite} />
                  </PressableScale>
                )}
                <View style={styles.brandRow}>
                  <BrandMark size={compact ? 38 : 44} />
                  <BrandWordmark tone="light" size={compact ? 20 : 22} layout="inline" align="left" />
                </View>
                <View style={[styles.backBtn, { backgroundColor: "transparent" }]} />
              </View>

              <AnimatedEntrance direction="up" distance={12}>
                <View style={styles.heroText}>
                  <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.2}>
                    {title}
                  </Text>
                  {subtitle ? (
                    <Text style={styles.subtitle} maxFontSizeMultiplier={1.25}>
                      {subtitle}
                    </Text>
                  ) : null}
                </View>
              </AnimatedEntrance>
            </View>
          </View>

          {/* Carte blanche arrondie */}
          <View style={[styles.card, { paddingBottom: insets.bottom + 28 }]}>
            <View style={styles.cardInner}>{children}</View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  scroll: { flexGrow: 1, backgroundColor: colors.canvas },
  hero: { width: '100%', backgroundColor: NIGHT, overflow: 'hidden' },
  heroInner: { flexGrow: 1, gap: 12, paddingHorizontal: 16, paddingBottom: 40, justifyContent: 'space-between' },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  heroText: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 4 },
  title: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 28,
    lineHeight: 34,
    color: colors.textWhite,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontFamily: fonts.medium,
    fontSize: 15,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.92)',
    marginTop: 4,
  },
  card: {
    flexGrow: 1,
    marginTop: -26,
    backgroundColor: colors.canvas,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 22,
  },
  cardInner: { width: '100%', maxWidth: 520, alignSelf: 'center' },
});
