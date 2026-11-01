import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Heart, ShieldCheck, ChevronRight, Info, Lock } from '../../components/icons';
import { ScreenContainer } from '../../components/layout/ScreenContainer';
import { ResponsiveGrid } from '../../components/layout/ResponsiveGrid';
import { AnimatedEntrance, PressableScale } from '../../components/motion';
import { colors, fonts, typography, spacing, borderRadius, iconStroke } from '../../lib/theme';
import { GradientAvatar, GradientRing } from '../../components/visuals/Gradient';
import { useResponsive } from '../../lib/responsive';

/**
 * Après l'inscription : comment l'utilisateur utilisera l'application.
 *  - Fidèle / personne rencontrée : AUCUN code d'église requis. Accès au
 *    fil public et, si une église l'accompagne, à ses messages.
 *  - Administrateur / responsable de communauté : code d'église obligatoire
 *    (ou création de l'espace de son église).
 * Le rôle applicatif n'est jamais choisi ici : il est attribué par
 * l'administrateur de l'église (code d'invitation) ou au créateur.
 */
export default function SelectProfileScreen() {
  const router = useRouter();
  const { isPhone } = useResponsive();

  const choices = [
    {
      key: 'believer',
      icon: <Heart size={26} color={colors.textWhite} strokeWidth={1.9} />,
      palette: ['#2563EB', '#8B3FD1'] as const,
      title: 'Je suis fidèle ou personne rencontrée',
      text: "Recevez les messages, enseignements et prédications publics des églises, lisez la Bible et échangez avec l'équipe d'évangélisation qui vous accompagne.",
      hint: 'Aucun code requis',
      onPress: () => router.replace('/(space)'),
    },
    {
      key: 'admin',
      icon: <ShieldCheck size={26} color={colors.textWhite} strokeWidth={1.9} />,
      palette: ['#D4A84F', '#F08A3C'] as const,
      title: "J'administre une communauté",
      text: "Pasteur, administrateur ou responsable : rejoignez l'équipe de votre église avec son code, ou créez l'espace de votre église.",
      hint: "Code d'église obligatoire",
      onPress: () => router.push('/(auth)/select-church'),
    },
  ];

  return (
    <ScreenContainer scrollable withPadding>
      <View style={styles.content}>
        <AnimatedEntrance direction="down" distance={12}>
          <Text style={styles.title} accessibilityRole="header">Comment utiliserez-vous Évangile Connect ?</Text>
          <Text style={styles.subtitle}>Vous pourrez changer à tout moment depuis votre profil.</Text>
        </AnimatedEntrance>

        <ResponsiveGrid minItemWidth={isPhone ? 999 : 320} gap={spacing.md} style={{ marginTop: spacing.lg }}>
          {choices.map((c, index) => (
            <AnimatedEntrance key={c.key} direction="up" delay={100 + index * 80} distance={12}>
              <PressableScale onPress={c.onPress} style={styles.choice} accessibilityRole="button" accessibilityLabel={`${c.title}. ${c.hint}`}>
                <GradientRing size={64} thickness={2.5} gap={2.5}>
                  <GradientAvatar name={c.title} size={54} palette={c.palette} icon={c.icon} />
                </GradientRing>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.choiceTitle}>{c.title}</Text>
                  <Text style={styles.choiceText}>{c.text}</Text>
                  <Text style={styles.choiceHint}>{c.hint}</Text>
                </View>
                <ChevronRight size={22} color={colors.textMuted} strokeWidth={iconStroke.regular} />
              </PressableScale>
            </AnimatedEntrance>
          ))}
        </ResponsiveGrid>

        <AnimatedEntrance direction="up" delay={300} distance={10}>
          <View style={styles.infoBox}>
            <Lock size={20} color={colors.textPrimary} strokeWidth={iconStroke.regular} />
            <Text style={styles.infoText}>
              Les responsabilités (responsable de groupe, administrateur) sont attribuées uniquement par l’administrateur de l’église.
            </Text>
          </View>
          <View style={styles.footnote}>
            <Info size={18} color={colors.textMuted} strokeWidth={iconStroke.regular} />
            <Text style={styles.footnoteText}>
              Une équipe d’évangélisation vous a rencontré(e) ? Si elle a enregistré votre e-mail ou votre téléphone avec votre accord, ses messages apparaîtront automatiquement dans « Mon église ».
            </Text>
          </View>
        </AnimatedEntrance>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 860, alignSelf: 'center', paddingVertical: spacing.lg },
  title: { ...typography.titleLarge, color: colors.textPrimary },
  subtitle: { ...typography.bodySecondary, marginTop: 6 },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    padding: spacing.lg,
    minHeight: 120,
  },
  choiceTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.textPrimary },
  choiceText: { ...typography.bodySecondary, marginTop: 4, lineHeight: 19 },
  choiceHint: { ...typography.caption, color: colors.goldDark, fontFamily: fonts.bold, marginTop: 6 },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: colors.inputFill,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  infoText: { ...typography.bodySecondary, color: colors.textPrimary, flex: 1 },
  footnote: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: spacing.md },
  footnoteText: { ...typography.bodySecondary, fontSize: 12, lineHeight: 17, flex: 1 },
});
