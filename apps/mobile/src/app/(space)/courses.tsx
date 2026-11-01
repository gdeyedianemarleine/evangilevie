import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { GraduationCap, ChevronRight, CheckCircle2 } from '../../components/icons';
import { useAuth } from '../../hooks/useAuth';
import { qk } from '../../hooks/queries';
import { BIBLE_COURSES, courseProgress, getCourseProgress } from '../../lib/courses';
import { ScreenContainer } from '../../components/layout/ScreenContainer';
import { Badge } from '../../components/ui/Badge';
import { DetailHeader } from '../../components/ui/Controls';
import { GradientFill } from '../../components/visuals/Gradient';
import { AnimatedEntrance, PressableScale } from '../../components/motion';
import { colors, fonts, typography, spacing, borderRadius } from '../../lib/theme';

/** Parcours d'enseignement biblique, avec suivi de progression. */
export default function CoursesScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const progress = useQuery({ queryKey: qk.courseProgress(user?.id), queryFn: () => getCourseProgress(user?.id) });
  const done = progress.data ?? new Set<string>();

  return (
    <ScreenContainer scrollable onRefresh={() => progress.refetch()} refreshing={progress.isRefetching}>
      <DetailHeader title="Cours bibliques" subtitle="Grandir pas à pas dans la Parole" fallbackHref="/(space)" />
      <View style={{ height: spacing.md }} />
      {BIBLE_COURSES.map((course, index) => {
        const pct = courseProgress(course, done);
        return (
          <AnimatedEntrance key={course.id} direction="up" delay={index * 50} distance={10}>
            <PressableScale
              onPress={() => router.push(`/(space)/course/${course.id}`)}
              scaleTo={0.98}
              style={styles.card}
              accessibilityRole="button"
              accessibilityLabel={`${course.title}, ${course.lessons.length} leçons, ${pct} % terminé`}
            >
              <View style={styles.cover}>
                <GradientFill colors={course.palette} radius={14} />
                <View>{pct === 100 ? <CheckCircle2 size={26} color={colors.textWhite} /> : <GraduationCap size={26} color={colors.textWhite} />}</View>
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.titleRow}>
                  <Text style={styles.title} numberOfLines={2}>{course.title}</Text>
                </View>
                <Text style={styles.subtitle} numberOfLines={2}>{course.subtitle}</Text>
                <View style={styles.metaRow}>
                  <Badge label={course.level} variant={course.level === 'Découverte' ? 'primary' : course.level === 'Fondements' ? 'gold' : 'info'} />
                  <Text style={styles.meta}>{course.lessons.length} leçons</Text>
                </View>
                <View style={styles.bar} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
                  <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: course.palette[0] }]} />
                </View>
                <Text style={styles.pct}>{pct === 0 ? 'Pas encore commencé' : pct === 100 ? 'Terminé' : `${pct} % terminé`}</Text>
              </View>
              <ChevronRight size={18} color={colors.textMuted} />
            </PressableScale>
          </AnimatedEntrance>
        );
      })}
      <Text style={styles.footer}>Les passages sont lus dans la Louis Segond 1910, intégrée à l’application et disponible hors ligne.</Text>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  cover: { width: 58, height: 58, borderRadius: 14, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontFamily: fonts.extraBold, fontSize: 16, color: colors.textPrimary, flexShrink: 1 },
  subtitle: { ...typography.bodySecondary, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 6 },
  meta: { ...typography.caption },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.separator, marginTop: spacing.sm, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  pct: { ...typography.caption, marginTop: 4 },
  footer: { ...typography.caption, textAlign: 'center', marginVertical: spacing.lg },
});
