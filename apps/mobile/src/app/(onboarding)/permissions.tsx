import React, { useState } from 'react';
import {
  View,
  ScrollView,
  Text,
  StyleSheet,
  StatusBar,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bell, Sparkles, CheckCircle2 } from '../../components/icons';
import { Button } from '../../components/ui/Button';
import { colors, typography, spacing, borderRadius } from '../../lib/theme';
import { useResponsive } from '../../lib/responsive';
import { AnimatedEntrance } from '../../components/motion/AnimatedEntrance';
import { PressableScale } from '../../components/motion/PressableScale';
import { markOnboardingCompleted } from '../../lib/onboardingStorage';
import { storageKeys, writeJson } from '../../lib/storage';

export default function PermissionsScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleFinish = async () => {
    await markOnboardingCompleted();
    router.replace('/public');
  };

  // Préférence réelle : rappels dans l'application (les notifications push
  // ne sont pas activées dans cette version, aucune autorisation n'est simulée).
  const handleEnableNotifications = async () => {
    setLoading(true);
    try {
      await writeJson(storageKeys.reminderPreference, true);
    } finally {
      setLoading(false);
      await handleFinish();
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.canvas} />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <View style={styles.content}>
        <View style={styles.bellIconContainer}>
          <Bell size={48} color={colors.primary} />
          <View style={styles.sparkleBadge}>
            <Sparkles size={16} color={colors.goldDark} />
          </View>
        </View>

        <Text style={styles.title}>Restez connecté avec votre assemblée</Text>
        <Text style={styles.subtitle}>
          Activez les notifications pour être averti au moment opportun, en toute paix :
        </Text>

        <View style={styles.benefitList}>
          <View style={styles.benefitItem}>
            <CheckCircle2 size={20} color="#15803D" style={styles.benefitIcon} />
            <Text style={styles.benefitText}>
              Le verset biblique inspirant chaque matin pour débuter votre journée dans la paix.
            </Text>
          </View>

          <View style={styles.benefitItem}>
            <CheckCircle2 size={20} color="#15803D" style={styles.benefitIcon} />
            <Text style={styles.benefitText}>
              Le début des cultes en direct et des veillées de prière de votre église.
            </Text>
          </View>

          <View style={styles.benefitItem}>
            <CheckCircle2 size={20} color="#15803D" style={styles.benefitIcon} />
            <Text style={styles.benefitText}>
              Les rappels fraternels pour les campagnes d'évangélisation et réunions de groupe.
            </Text>
          </View>
        </View>
      </View>

      </ScrollView>

      <View style={styles.footer}>
        <Button
          title="Activer les rappels dans l’application"
          onPress={handleEnableNotifications}
          loading={loading}
          variant="primary"
          size="lg"
          style={styles.mainBtn}
        />
        <Button
          title="Plus tard"
          onPress={handleFinish}
          variant="ghost"
          size="md"
          style={styles.laterBtn}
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
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bellIconContainer: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  sparkleBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: colors.goldLight,
    padding: 6,
    borderRadius: 14,
  },
  title: {
    ...typography.titleLarge,
    fontSize: 24,
    color: colors.midnight,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.xl,
    paddingHorizontal: spacing.sm,
  },
  benefitList: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  benefitItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  benefitIcon: {
    marginRight: 12,
    marginTop: 2,
  },
  benefitText: {
    ...typography.bodySecondary,
    flex: 1,
    lineHeight: 20,
    color: colors.textPrimary,
  },
  footer: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
    gap: 8,
  },
  mainBtn: {
    width: '100%',
  },
  laterBtn: {
    width: '100%',
  },
});

