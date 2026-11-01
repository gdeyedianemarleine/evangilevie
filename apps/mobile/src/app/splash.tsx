// ====================================================================
// ÉVANGILE CONNECT — DÉMARRAGE (maquette 3)
// Logo + nom + slogan, chargeur animé croix • Bible • couronne,
// « Préparation de votre espace… », église illuminée au crépuscule,
// vague or et verset Psaume 28:7. Durée minimale : 10 secondes.
// ====================================================================

import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing, StatusBar, Image, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark, BrandWordmark, GoldWave, SPLASH_BACKGROUND_STOPS } from '../components/visuals/BrandMark';
import { SymbolLoader } from '../components/visuals/SymbolLoader';
import { GradientFill } from '../components/visuals/Gradient';
import { BRAND_IMAGES } from '../lib/brandImages';
import { colors, fonts } from '../lib/theme';
import { initAuth } from '../lib/auth';
import { isFirstLaunch, markAsLaunched, hasCompletedOnboarding } from '../lib/onboardingStorage';

const SPLASH_MIN_DURATION_MS = 10_000;
const NIGHT = '#0B1630';

export default function SplashScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const logoScale = useRef(new Animated.Value(0.82)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const textFade = useRef(new Animated.Value(0)).current;
  const loaderFade = useRef(new Animated.Value(0)).current;
  const verseFade = useRef(new Animated.Value(0)).current;
  const containerFade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let isMounted = true;
    const startTime = Date.now();

    Animated.sequence([
      Animated.parallel([
        Animated.timing(logoOpacity, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(logoScale, { toValue: 1, duration: 800, easing: Easing.out(Easing.back(1.2)), useNativeDriver: true }),
      ]),
      Animated.timing(textFade, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(loaderFade, { toValue: 1, duration: 450, useNativeDriver: true }),
      Animated.timing(verseFade, { toValue: 1, duration: 700, useNativeDriver: true }),
    ]).start();

    const prepareApp = async () => {
      try {
        const firstLaunch = await isFirstLaunch();
        const session = await initAuth();
        const completedOnboarding = await hasCompletedOnboarding();

        const remainingTime = Math.max(0, SPLASH_MIN_DURATION_MS - (Date.now() - startTime));
        if (remainingTime > 0) await new Promise((resolve) => setTimeout(resolve, remainingTime));
        if (firstLaunch) await markAsLaunched();
        if (!isMounted) return;

        Animated.timing(containerFade, {
          toValue: 0,
          duration: 450,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }).start(() => {
          if (!isMounted) return;
          if (session?.user) {
            router.replace('/(auth)/loading-session');
          } else if (completedOnboarding) {
            router.replace('/public');
          } else {
            router.replace('/(onboarding)/intro');
          }
        });
      } catch {
        if (isMounted) router.replace('/public');
      }
    };

    prepareApp();
    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const compact = height < 680;
  const markSize = compact ? 84 : Math.min(120, width * 0.3);
  const photoHeight = Math.max(170, Math.min(height * 0.34, width * 0.72));

  return (
    <Animated.View style={[styles.container, { opacity: containerFade }]}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <GradientFill stops={SPLASH_BACKGROUND_STOPS} direction="vertical" />

      {/* Église illuminée au crépuscule (bas de l'écran) */}
      <View style={[styles.photoWrap, { height: photoHeight + 120 + insets.bottom }]} pointerEvents="none">
        <Image
          source={BRAND_IMAGES.splashChurchDusk}
          style={{ width, height: photoHeight }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
        <View style={[StyleSheet.absoluteFill, { height: photoHeight }]}>
          <GradientFill
            direction="vertical"
            stops={[
              { offset: 0, color: colors.midnight, opacity: 1 },
              { offset: 0.4, color: colors.midnight, opacity: 0.1 },
              { offset: 1, color: NIGHT, opacity: 0.25 },
            ]}
          />
        </View>
        <View style={{ marginTop: -30 }}>
          <GoldWave height={44} fill={NIGHT} />
        </View>
        <View style={{ flex: 1, backgroundColor: NIGHT }} />
      </View>

      <View style={[styles.top, { paddingTop: insets.top + (compact ? 18 : 42) }]}>
        <Animated.View style={{ opacity: logoOpacity, transform: [{ scale: logoScale }] }}>
          <BrandMark size={markSize} />
        </Animated.View>

        <Animated.View style={[styles.wordmark, { opacity: textFade }]}>
          <BrandWordmark tone="light" size={compact ? 36 : 44} showSlogan />
        </Animated.View>

        <Animated.View style={[styles.loader, { opacity: loaderFade }]}>
          <SymbolLoader size={compact ? 76 : 88} accessibilityLabel="Préparation de votre espace" />
          <Text style={styles.loaderTitle} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            Préparation de votre espace…
          </Text>
          <Text style={styles.loaderSub} maxFontSizeMultiplier={1.2}>
            Merci de patienter
          </Text>
        </Animated.View>
      </View>

      <Animated.View style={[styles.verseBlock, { paddingBottom: insets.bottom + 22, opacity: verseFade }]}>
        <Text style={styles.verse} maxFontSizeMultiplier={1.25}>
          « L’Éternel est ma force et mon bouclier ; mon cœur se confie en lui, et il m’aide. »
        </Text>
        <Text style={styles.reference}>Psaume 28:7</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.midnight,
  },
  photoWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  top: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  wordmark: {
    marginTop: 10,
    alignItems: 'center',
    maxWidth: '100%',
  },
  loader: {
    alignItems: 'center',
    marginTop: 26,
  },
  loaderTitle: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.textWhite,
    marginTop: 14,
  },
  loaderSub: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 4,
  },
  verseBlock: {
    paddingHorizontal: 28,
    alignItems: 'center',
  },
  verse: {
    fontFamily: fonts.regular,
    fontStyle: 'italic',
    fontSize: 14,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.95)',
    textAlign: 'center',
  },
  reference: {
    fontFamily: fonts.semiBold,
    fontSize: 12,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 6,
  },
});
