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
import { HeartHandshake, ShieldCheck, MapPin } from '../../components/icons';
import { VerseCard } from '../../components/visuals/VerseCard';
import { OnboardingProgressDots } from '../../components/visuals/OnboardingProgressDots';
import { Button } from '../../components/ui/Button';
import { colors, typography, spacing, borderRadius, shadows } from '../../lib/theme';
import { useResponsive } from '../../lib/responsive';
import { AnimatedEntrance } from '../../components/motion/AnimatedEntrance';
import { PressableScale } from '../../components/motion/PressableScale';
import { markOnboardingCompleted } from '../../lib/onboardingStorage';

export default function ShareHopeScreen() {
  const router = useRouter();

  const handleSkip = async () => {
    await markOnboardingCompleted();
    router.replace('/public');
  };

  const handleNext = () => {
    router.push('/(onboarding)/features');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.canvas} />

      <View style={styles.topBar}>
        <View style={styles.stepBadge}>
          <Text style={styles.stepText}>La Grande Mission</Text>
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
        {/* Photographie HD d'évangélisation fraternelle et mission */}
        <View style={styles.imageContainer}>
          <Image
            source={require('../../../assets/images/evangelism_mission.jpg')}
            style={styles.heroImage}
            resizeMode="cover"
          />
        </View>

        <View style={styles.verseWrapper}>
          <VerseCard
            verse="Allez, faites de toutes les nations des disciples."
            reference="Matthieu 28:19"
            animated
            canShare={false}
          />
        </View>

        {/* 3 piliers du suivi chrétien bienveillant */}
        <View style={styles.missionGrid}>
          <View style={styles.missionCard}>
            <MapPin size={18} color={colors.primary} />
            <Text style={styles.missionCardText}>Campagnes de proximité</Text>
          </View>
          <View style={styles.missionCard}>
            <ShieldCheck size={18} color="#15803D" />
            <Text style={styles.missionCardText}>Consentement respecté</Text>
          </View>
          <View style={styles.missionCard}>
            <HeartHandshake size={18} color={colors.goldDark} />
            <Text style={styles.missionCardText}>Suivi spirituel fraternel</Text>
          </View>
        </View>
      </View>

      </ScrollView>

      <View style={styles.footer}>
        <OnboardingProgressDots currentStep={4} totalSteps={5} />

        <Button
          title="Découvrir les fonctionnalités"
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
    marginTop: spacing.sm,
  },
  missionGrid: {
    width: '100%',
    gap: 8,
    marginTop: spacing.md,
  },
  missionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  missionCardText: {
    ...typography.caption,
    fontSize: 13,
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

