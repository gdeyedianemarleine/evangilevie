// ====================================================================
// ÉVANGILE CONNECT — BIENVENUE (avant connexion, maquette 9)
// Photo plein écran, logo + slogan, titre blanc, vague or, bloc bleu
// nuit : « Se connecter », « Créer un compte », « Découvrir l'application ».
// ====================================================================

import React from 'react';
import { View, Text, StyleSheet, ScrollView, Image, StatusBar, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, ChevronDown } from '../../components/icons';
import { PressableScale } from '../../components/motion/PressableScale';
import { AnimatedEntrance } from '../../components/motion/AnimatedEntrance';
import { GradientFill } from '../../components/visuals/Gradient';
import { BrandMark, BrandWordmark, BRAND_SLOGAN, GoldWave } from '../../components/visuals/BrandMark';
import { BRAND_IMAGES } from '../../lib/brandImages';
import { colors, fonts } from '../../lib/theme';

const NIGHT = '#0F1B36';

export default function PublicWelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const photoHeight = Math.max(height * 0.72, width * 0.95);
  const contentWidth = Math.min(width - 40, 520);
  const compact = width < 360;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <Image
        source={BRAND_IMAGES.welcomeHero}
        style={{ position: 'absolute', top: 0, left: 0, width, height: photoHeight }}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
      {/* Voile haut (logo lisible) et voile bas (titre lisible) */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + 190 }}>
        <GradientFill
          direction="vertical"
          stops={[
            { offset: 0, color: NIGHT, opacity: 0.78 },
            { offset: 0.65, color: NIGHT, opacity: 0.35 },
            { offset: 1, color: NIGHT, opacity: 0 },
          ]}
        />
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: photoHeight * 0.35, height: photoHeight * 0.65 + 2 }}>
        <GradientFill
          direction="vertical"
          stops={[
            { offset: 0, color: NIGHT, opacity: 0 },
            { offset: 0.55, color: NIGHT, opacity: 0.6 },
            { offset: 1, color: NIGHT, opacity: 0.96 },
          ]}
        />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { minHeight: height }]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <AnimatedEntrance direction="down" distance={10}>
          <View style={[styles.header, { paddingTop: insets.top + 18 }]}>
            <View style={styles.brandRow}>
              <BrandMark size={compact ? 54 : 66} />
              <BrandWordmark tone="light" size={compact ? 28 : 34} align="left" />
            </View>
            <Text style={styles.slogan} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
              {BRAND_SLOGAN}
            </Text>
          </View>
        </AnimatedEntrance>

        <View style={{ flex: 1, minHeight: 80 }} />

        <AnimatedEntrance direction="up" distance={16} delay={120}>
          <View style={[styles.titleBlock, { width: contentWidth }]}>
            <Text style={[styles.title, compact && { fontSize: 30, lineHeight: 35 }]} accessibilityRole="header" maxFontSizeMultiplier={1.2}>
              Votre église connectée,
            </Text>
            <Text style={styles.subtitle} maxFontSizeMultiplier={1.25}>
              votre communauté unie,{'\n'}
              <Text style={styles.subtitleStrong}>l’Évangile au cœur de chaque vie.</Text>
            </Text>
          </View>
        </AnimatedEntrance>

        <GoldWave fill={NIGHT} />
        <View style={[styles.actions, { paddingBottom: insets.bottom + 18 }]}>
          <View style={{ width: contentWidth, alignSelf: 'center' }}>
            <PressableScale
              onPress={() => router.push('/(auth)/login')}
              scaleTo={0.97}
              style={styles.primaryBtn}
              accessibilityRole="button"
              accessibilityLabel="Se connecter"
            >
              <Text style={styles.primaryText} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                Se connecter
              </Text>
              <ArrowRight size={20} color={colors.midnight} />
            </PressableScale>

            <PressableScale
              onPress={() => router.push('/(auth)/register')}
              scaleTo={0.97}
              style={styles.outlineBtn}
              accessibilityRole="button"
              accessibilityLabel="Créer un compte"
            >
              <Text style={styles.outlineText} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                Créer un compte
              </Text>
            </PressableScale>

            <PressableScale
              onPress={() => router.push('/(onboarding)/intro')}
              scaleTo={0.96}
              style={styles.discover}
              accessibilityRole="link"
              accessibilityLabel="Découvrir l’application"
            >
              <Text style={styles.discoverText} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                Découvrir l’application
              </Text>
              <ChevronDown size={16} color="rgba(255,255,255,0.9)" />
            </PressableScale>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: NIGHT },
  scroll: { flexGrow: 1 },
  header: { alignItems: 'center', paddingHorizontal: 20 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: '100%' },
  slogan: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: 'rgba(255,255,255,0.95)',
    marginTop: 8,
    letterSpacing: 0.2,
  },
  titleBlock: { alignSelf: 'center', marginBottom: 10 },
  title: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 34,
    lineHeight: 40,
    color: colors.textWhite,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontFamily: fonts.semiBold,
    fontSize: 18,
    lineHeight: 26,
    color: 'rgba(255,255,255,0.95)',
    marginTop: 4,
  },
  subtitleStrong: { fontFamily: fonts.extraBold, color: colors.textWhite },
  actions: { backgroundColor: NIGHT, paddingTop: 6, paddingHorizontal: 0 },
  primaryBtn: {
    minHeight: 56,
    borderRadius: 28,
    backgroundColor: colors.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 20,
  },
  primaryText: { fontFamily: fonts.extraBold, fontSize: 17, color: colors.midnight },
  outlineBtn: {
    minHeight: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    paddingHorizontal: 20,
  },
  outlineText: { fontFamily: fonts.bold, fontSize: 16, color: colors.textWhite },
  discover: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    marginTop: 10,
    alignSelf: 'center',
    paddingHorizontal: 12,
  },
  discoverText: { fontFamily: fonts.semiBold, fontSize: 14, color: 'rgba(255,255,255,0.9)' },
});
