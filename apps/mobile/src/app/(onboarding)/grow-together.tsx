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
import { Users, Calendar, Radio } from '../../components/icons';
import { VerseCard } from '../../components/visuals/VerseCard';
import { OnboardingProgressDots } from '../../components/visuals/OnboardingProgressDots';
import { Button } from '../../components/ui/Button';
import { colors, typography, spacing, borderRadius, shadows } from '../../lib/theme';
import { useResponsive } from '../../lib/responsive';
import { AnimatedEntrance } from '../../components/motion/AnimatedEntrance';
import { PressableScale } from '../../components/motion/PressableScale';
import { markOnboardingCompleted } from '../../lib/onboardingStorage';

export default function GrowTogetherScreen() {
  const router = useRouter();

  const handleSkip = async () => {
    await markOnboardingCompleted();
    router.replace('/public');
  };

  const handleNext = () => {
    router.push('/(onboarding)/share-hope');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.canvas} />

      <View style={styles.topBar}>
        <View style={styles.stepBadge}>
          <Text style={styles.stepText}>Communion Fraternelle</Text>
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
        {/* Photographie HD d'une assemblée africaine en louange */}
        <View style={styles.imageContainer}>
          <Image
            source={require('../../../assets/images/worship_assembly.jpg')}
            style={styles.heroImage}
            resizeMode="cover"
          />
        </View>

        <View style={styles.verseWrapper}>
          <VerseCard
            verse="Car là où deux ou trois sont assemblés en mon nom, je suis au milieu d'eux."
            reference="Matthieu 18:20"
            animated
            canShare={false}
          />
        </View>

        {/* Mini badges des fonctionnalités communautaires */}
        <View style={styles.featurePillsContainer}>
          <View style={styles.featurePill}>
            <Users size={16} color={colors.primary} />
            <Text style={styles.featurePillText}>Groupes & Cellules</Text>
          </View>
          <View style={styles.featurePill}>
            <Calendar size={16} color={colors.goldDark} />
            <Text style={styles.featurePillText}>Cultes & Activités</Text>
          </View>
          <View style={styles.featurePill}>
            <Radio size={16} color="#DC2626" />
            <Text style={styles.featurePillText}>Directs</Text>
          </View>
        </View>
      </View>

      </ScrollView>

      <View style={styles.footer}>
        <OnboardingProgressDots currentStep={3} totalSteps={5} />

        <Button
          title="Continuer"
          onPress={handleNext}
          variant="primary"
          size="lg"
          style={styles.mainBtn}
        />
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
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
  },
  stepText: {
    ...typography.caption,
    color: colors.primaryDark,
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
    marginTop: spacing.sm,
  },
  featurePillsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: spacing.md,
  },
  featurePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 6,
  },
  featurePillText: {
    ...typography.caption,
    fontSize: 12,
    color: colors.midnight,
    fontWeight: '600',
  },
  footer: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
  },
  mainBtn: {
    width: '100%',
    marginTop: spacing.xs,
  },
});

