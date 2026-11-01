import {
  View,
  ScrollView,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VerseCard } from '../../components/visuals/VerseCard';
import { OnboardingProgressDots } from '../../components/visuals/OnboardingProgressDots';
import { Button } from '../../components/ui/Button';
import { colors, typography, spacing, borderRadius, shadows } from '../../lib/theme';
import { useResponsive } from '../../lib/responsive';
import { AnimatedEntrance } from '../../components/motion/AnimatedEntrance';
import { PressableScale } from '../../components/motion/PressableScale';
import { markOnboardingCompleted } from '../../lib/onboardingStorage';

export default function WordOfGodScreen() {
  const router = useRouter();

  const handleSkip = async () => {
    await markOnboardingCompleted();
    router.replace('/public');
  };

  const handleNext = () => {
    router.push('/(onboarding)/grow-together');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.canvas} />

      <View style={styles.topBar}>
        <View style={styles.stepBadge}>
          <Text style={styles.stepText}>La Parole Vivante</Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Passer l'introduction"
          onPress={handleSkip}
          style={styles.skipBtn}
        >
          <Text style={styles.skipText}>Passer</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <View style={styles.content}>
        {/* Photographie HD d'une personne africaine en prière devant la Sainte Bible */}
        <View style={styles.imageContainer}>
          <Image
            source={require('../../../assets/images/prayer_bible.jpg')}
            style={styles.heroImage}
            resizeMode="cover"
          />
        </View>

        <View style={styles.verseWrapper}>
          <VerseCard
            verse="Ta parole est une lampe à mes pieds, et une lumière sur mon sentier."
            reference="Psaume 119:105"
            animated
            canShare={false}
          />
        </View>

        <Text style={styles.explanationText}>
          Nourrissez votre foi chaque jour grâce aux méditations, aux versets quotidiens et à la Bible intégrée.
        </Text>
      </View>

      </ScrollView>

      <View style={styles.footer}>
        <OnboardingProgressDots currentStep={2} totalSteps={5} />

        <View style={styles.buttonRow}>
          <Button
            title="Continuer"
            onPress={handleNext}
            variant="primary"
            size="lg"
            style={styles.mainBtn}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center', paddingVertical: spacing.sm },
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  topBar: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  stepBadge: {
    backgroundColor: colors.goldLight,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
  },
  stepText: {
    ...typography.caption,
    color: colors.goldDark,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  skipBtn: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: {
    ...typography.bodySecondary,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageContainer: {
    width: '100%',
    height: 220,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  verseWrapper: {
    width: '100%',
    marginTop: spacing.md,
  },
  explanationText: {
    ...typography.bodySecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    lineHeight: 20,
  },
  footer: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
  },
  buttonRow: {
    width: '100%',
    marginTop: spacing.xs,
  },
  mainBtn: {
    width: '100%',
  },
});

