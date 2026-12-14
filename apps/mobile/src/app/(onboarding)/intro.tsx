// ====================================================================
// ÉVANGILE CONNECT — ONBOARDING EN 4 ÉCRANS (maquettes 5 → 8)
// Photo en haut, carte blanche à bord bombé, pastille bleue, titre
// avec mots mis en valeur, texte, verset (Louis Segond 1910), points,
// « Passer » et flèche ronde ; « Commencer → » sur le dernier écran.
// ====================================================================

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  ScrollView,
  Platform,
  Image,
  ImageSourcePropType,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { ArrowRight, BookOpen, CalendarDays, Heart, Users } from '../../components/icons';
import { PressableScale } from '../../components/motion/PressableScale';
import { GradientFill } from '../../components/visuals/Gradient';
import { BRAND_IMAGES } from '../../lib/brandImages';
import { markOnboardingCompleted } from '../../lib/onboardingStorage';
import { colors, fonts } from '../../lib/theme';

type IconComponent = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

interface Slide {
  key: string;
  image: ImageSourcePropType;
  Icon: IconComponent;
  /** Segments du titre ; `true` = mot mis en valeur (bleu). */
  title: [string, boolean][];
  body: string;
  verse: string;
  reference: string;
}

const SLIDES: Slide[] = [
  {
    key: 'parole',
    image: BRAND_IMAGES.onboardingWord,
    Icon: BookOpen,
    title: [['La Parole de Dieu\ntoujours ', false], ['avec vous', true]],
    body: 'Accédez à la Bible, écoutez des prédications et découvrez des enseignements pour grandir dans la foi.',
    verse: 'Ta parole est une lampe à mes pieds, et une lumière sur mon sentier.',
    reference: 'Psaume 119:105',
  },
  {
    key: 'communaute',
    image: BRAND_IMAGES.onboardingCommunity,
    Icon: Users,
    title: [['Une ', false], ['communauté', true], ['\nqui vous ', false], ['soutient', true]],
    body: 'Rejoignez votre église, échangez avec vos frères et sœurs et priez les uns pour les autres.',
    verse: 'Car là où deux ou trois sont assemblés en mon nom, je suis au milieu d’eux.',
    reference: 'Matthieu 18:20',
  },
  {
    key: 'evenements',
    image: BRAND_IMAGES.onboardingEvents,
    Icon: CalendarDays,
    title: [['Restez informé\nde vos ', false], ['événements', true]],
    body: 'Cultes, réunions, sorties d’évangélisation : recevez les annonces et ne manquez aucun rendez-vous.',
    verse: 'Il y a un temps pour tout, un temps pour toute chose sous les cieux.',
    reference: 'Ecclésiaste 3:1',
  },
  {
    key: 'impact',
    image: BRAND_IMAGES.onboardingImpact,
    Icon: Heart,
    title: [['Un impact ', false], ['au-delà', true], ['\ndes ', false], ['murs', true], [' de l’église', false]],
    body: 'Ensemble, faisons rayonner l’Évangile et transformons des vies, dans nos familles, nos quartiers et toute l’Afrique.',
    verse: 'Allez, faites de toutes les nations des disciples.',
    reference: 'Matthieu 28:19',
  },
];

const CURVE = 34;

export default function OnboardingIntroScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: viewport, height } = useWindowDimensions();
  const width = Math.min(600, viewport);
  const listRef = useRef<FlatList<Slide>>(null);
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;

  const photoHeight = Math.max(156, Math.min(width, Math.round(height * 0.48), height - insets.bottom - 390));
  const navigate = (next: number) => {
    setIndex(next);
    listRef.current?.scrollToOffset({ offset: next * width, animated: true });
  };

  // Après rotation, conserver la page et recalculer sa position.
  const current = useRef(index);
  current.current = index;
  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      listRef.current?.scrollToOffset({ offset: current.current * width, animated: false }),
    );
    return () => cancelAnimationFrame(frame);
  }, [width]);
  const compact = height < 700;

  const finish = useCallback(async () => {
    await markOnboardingCompleted();
    router.replace('/public');
  }, [router]);

  const goNext = () => {
    if (last) {
      finish();
      return;
    }
    navigate(index + 1);
  };

  const onMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(e.nativeEvent.contentOffset.x / width);
    if (next >= 0 && next < SLIDES.length && next !== index) setIndex(next);
  };

  const renderSlide = ({ item, index: i }: { item: Slide; index: number }) => {
    const { Icon } = item;
    return (
      <ScrollView style={{ width }} contentContainerStyle={{ paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        <Image source={item.image} style={{ width, height: photoHeight }} resizeMode="cover" accessibilityIgnoresInvertColors />
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + 70 }} pointerEvents="none">
          <GradientFill
            direction="vertical"
            stops={[
              { offset: 0, color: '#000000', opacity: 0.35 },
              { offset: 1, color: '#000000', opacity: 0 },
            ]}
          />
        </View>
        <Text style={[styles.counter, { top: insets.top + 12 }]} accessibilityLabel={`Écran ${i + 1} sur ${SLIDES.length}`}>
          {i + 1} / {SLIDES.length}
        </Text>

        {/* Carte blanche au bord supérieur bombé */}
        <View style={{ marginTop: -CURVE }}>
          <Svg width={width} height={CURVE + 1} viewBox={`0 0 ${width} ${CURVE + 1}`} style={styles.curve}>
            <Path d={`M0 ${CURVE} C${width * 0.3} ${CURVE} ${width * 0.32} 0 ${width / 2} 0 C${width * 0.68} 0 ${width * 0.7} ${CURVE} ${width} ${CURVE} L${width} ${CURVE + 1} L0 ${CURVE + 1} Z`} fill={colors.canvas} />
          </Svg>
          <View style={styles.cardBody}>
            <View style={styles.iconBubble}>
              <Icon size={30} color="#FFFFFF" strokeWidth={2} />
            </View>
            <Text style={[styles.title, compact && { fontSize: 22, lineHeight: 28 }]} accessibilityRole="header" maxFontSizeMultiplier={1.2}>
              {item.title.map(([text, strong], k) => (
                <Text key={k} style={strong ? styles.titleStrong : undefined}>
                  {text}
                </Text>
              ))}
            </Text>
            <Text style={[styles.body, compact && { fontSize: 14, lineHeight: 20 }]} maxFontSizeMultiplier={1.25}>
              {item.body}
            </Text>
            <View style={styles.verseCard}>
              <Text style={styles.quoteMark} accessibilityElementsHidden importantForAccessibility="no">
                “
              </Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.verse} maxFontSizeMultiplier={1.25}>
                  « {item.verse} »
                </Text>
                <Text style={styles.reference}>{item.reference}</Text>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    );
  };

  return (
    <View style={[styles.root, { width, alignSelf: 'center' }]}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(s) => s.key}
        renderItem={renderSlide}
        style={{ flex: 1 }}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumEnd}
        onScroll={Platform.OS === 'web' ? onMomentumEnd : undefined}
        scrollEventThrottle={32}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
      />

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <PressableScale onPress={finish} accessibilityRole="button" accessibilityLabel="Passer l’introduction" hitSlop={12}>
          <Text style={styles.skip}>Passer</Text>
        </PressableScale>

        {index > 0 && (
          <PressableScale onPress={() => navigate(index - 1)} accessibilityRole="button" accessibilityLabel="Écran précédent" style={styles.previous}>
            <ArrowRight size={20} color={colors.primary} style={{ transform: [{ rotate: '180deg' }] }} />
          </PressableScale>
        )}
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {SLIDES.map((s, i) => (
            <View key={s.key} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>

        {last ? (
          <PressableScale onPress={goNext} scaleTo={0.96} style={styles.startBtn} accessibilityRole="button" accessibilityLabel="Commencer">
            <Text style={styles.startText}>Commencer</Text>
            <ArrowRight size={18} color="#FFFFFF" />
          </PressableScale>
        ) : (
          <PressableScale onPress={goNext} scaleTo={0.94} style={styles.nextBtn} accessibilityRole="button" accessibilityLabel="Écran suivant">
            <ArrowRight size={22} color="#FFFFFF" />
          </PressableScale>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  counter: {
    position: 'absolute',
    right: 18,
    fontFamily: fonts.bold,
    fontSize: 14,
    color: '#FFFFFF',
    backgroundColor: 'rgba(0,0,0,0.25)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    overflow: 'hidden',
  },
  previous: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  curve: { marginBottom: -1 },
  cardBody: {
    flex: 1,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  iconBubble: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -44,
    borderWidth: 4,
    borderColor: colors.canvas,
    shadowColor: colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  title: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 25,
    lineHeight: 31,
    color: colors.midnight,
    textAlign: 'center',
    marginTop: 12,
  },
  titleStrong: { color: colors.primary },
  body: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textPrimary,
    textAlign: 'center',
    marginTop: 10,
  },
  verseCard: {
    flexDirection: 'row',
    gap: 8,
    alignSelf: 'stretch',
    backgroundColor: '#FDF8EC',
    borderWidth: 1,
    borderColor: '#F1E3BE',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginTop: 16,
  },
  quoteMark: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 38,
    lineHeight: 40,
    color: colors.gold,
  },
  verse: {
    fontFamily: fonts.regular,
    fontStyle: 'italic',
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.midnight,
  },
  reference: {
    fontFamily: fonts.semiBold,
    fontSize: 12,
    color: colors.midnight,
    textAlign: 'center',
    marginTop: 4,
  },
  footer: {
    paddingTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  skip: { fontFamily: fonts.semiBold, fontSize: 15, color: colors.primary },
  dots: { flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#CBD2DE' },
  dotActive: { backgroundColor: colors.gold, width: 9, height: 9, borderRadius: 5 },
  nextBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 52,
    paddingHorizontal: 12,
    borderRadius: 26,
    backgroundColor: colors.primary,
    elevation: 4,
  },
  startText: { fontFamily: fonts.bold, fontSize: 16, color: '#FFFFFF' },
});
