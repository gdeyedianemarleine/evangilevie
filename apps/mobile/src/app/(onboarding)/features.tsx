import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  StatusBar,
  ImageBackground,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Church,
  CalendarDays,
  Radio,
  Headphones,
  Video,
  BookOpen,
  Users,
} from '../../components/icons';
import { FeatureCard } from '../../components/visuals/FeatureCard';
import { OnboardingProgressDots } from '../../components/visuals/OnboardingProgressDots';
import { Button } from '../../components/ui/Button';
import { colors, typography, spacing, borderRadius } from '../../lib/theme';
import { useResponsive } from '../../lib/responsive';
import { AnimatedEntrance } from '../../components/motion/AnimatedEntrance';
import { PressableScale } from '../../components/motion/PressableScale';
import { markOnboardingCompleted } from '../../lib/onboardingStorage';
import { SCREEN_HD_IMAGES } from '../../lib/churchBranding';

export default function FeaturesOverviewScreen() {
  const router = useRouter();

  const handleNext = async () => {
    // Propose l'étape d'autorisations (notifications) au moment opportun
    router.push('/(onboarding)/permissions');
  };

  const handleSkip = async () => {
    await markOnboardingCompleted();
    router.replace('/public');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.canvas} />

      <View style={styles.header}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>Évangile Connect</Text>
        </View>
        <Text style={styles.title}>Tout pour édifier votre foi</Text>
        <Text style={styles.subtitle}>
          Découvrez une suite complète d'outils pensés pour l'Église et la mission.
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <AnimatedEntrance direction="up" distance={14}>
          <View style={styles.heroCard}>
            <ImageBackground
              source={SCREEN_HD_IMAGES.features}
              style={styles.heroImage}
              imageStyle={styles.heroImageInner}
              resizeMode="cover"
            >
              <View style={styles.heroScrim}>
                <View style={styles.heroGoldAccent} />
                <Text style={styles.heroCaption}>
                  Une plateforme unifiée pour chaque assemblée locale
                </Text>
              </View>
            </ImageBackground>
          </View>
        </AnimatedEntrance>

        <FeatureCard
          icon={<Church size={22} color={colors.primary} />}
          title="Églises, groupes & communautés"
          description="Rejoignez votre assemblée locale, vos cellules de maison et vos groupes de prière."
          tag="Communauté"
        />

        <FeatureCard
          icon={<CalendarDays size={22} color={colors.goldDark} />}
          title="Cultes, événements & activités"
          description="Consultez le calendrier spirituel de votre église et participez aux rencontres."
        />

        <FeatureCard
          icon={<Radio size={22} color="#DC2626" />}
          title="Cultes diffusés en direct"
          description="Participez à la louange et à l'adoration en temps réel où que vous soyez."
          tag="Direct"
        />

        <FeatureCard
          icon={<Headphones size={22} color="#7C3AED" />}
          title="Prédications audio"
          description="Écoutez des messages inspirants, sermons et louanges en streaming ou hors-ligne."
        />

        <FeatureCard
          icon={<Video size={22} color="#EA580C" />}
          title="Enseignements vidéo"
          description="Formations bibliques, exhortations pastorales et témoignages édifiants."
        />

        <FeatureCard
          icon={<BookOpen size={22} color={colors.primary} />}
          title="Bible & ressources spirituelles"
          description="Lisez les Écritures avec plans de lecture, versets du jour et cartes à partager."
          tag="Parole"
        />

        <FeatureCard
          icon={<Users size={22} color="#15803D" />}
          title="Évangélisation & suivi"
          description="Organisez des campagnes de terrain et accompagnez les personnes avec respect."
        />
      </ScrollView>

      <View style={styles.footer}>
        <OnboardingProgressDots currentStep={5} totalSteps={5} />

        <Button
          title="Commencer l'expérience"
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
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 16,
    marginBottom: 6,
  },
  badgeText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  title: {
    ...typography.titleLarge,
    fontSize: 24,
    color: colors.midnight,
  },
  subtitle: {
    ...typography.bodySecondary,
    marginTop: 4,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  heroCard: {
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(212,168,79,0.45)',
    backgroundColor: colors.midnight,
  },
  heroImage: {
    width: '100%',
    height: 148,
    justifyContent: 'flex-end',
  },
  heroImageInner: {
    borderRadius: borderRadius.lg,
  },
  heroScrim: {
    backgroundColor: 'rgba(20,33,61,0.58)',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  heroGoldAccent: {
    width: 36,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.gold,
    marginBottom: 4,
  },
  heroCaption: {
    ...typography.caption,
    color: colors.textWhite,
    fontWeight: '700',
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    backgroundColor: colors.canvas,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.xs,
  },
  mainBtn: {
    width: '100%',
  },
});

