import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Circle, BookOpen, Lightbulb, MessageCircleQuestion, Star, ChevronLeft, ChevronRight } from '../../../components/icons';
import { useAuth } from '../../../hooks/useAuth';
import { qk, useAppMutation } from '../../../hooks/queries';
import { getCourse, getCourseProgress, lessonKey, setLessonCompleted, courseProgress } from '../../../lib/courses';
import { getPassageText, parseReference } from '../../../lib/bible';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { Button } from '../../../components/ui/Button';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { DetailHeader } from '../../../components/ui/Controls';
import { PressableScale } from '../../../components/motion';
import { colors, fonts, typography, spacing, borderRadius } from '../../../lib/theme';

function Passage({ reference, onOpen }: { reference: string; onOpen: () => void }) {
  const ref = parseReference(reference);
  const verses = ref ? getPassageText(ref) : [];
  return (
    <PressableScale onPress={onOpen} scaleTo={0.98} style={styles.passage} accessibilityRole="button" accessibilityLabel={`${reference}, ouvrir dans la Bible`}>
      <Text style={styles.passageRef}>{reference}</Text>
      <Text style={styles.passageText}>
        {verses.map((v) => (
          <Text key={v.verse}>
            <Text style={styles.verseNum}>{v.verse} </Text>
            {v.text}{' '}
          </Text>
        ))}
      </Text>
    </PressableScale>
  );
}

/** Leçons d'un cours biblique : lecture, enseignement, questions, verset à mémoriser. */
export default function CourseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const course = getCourse(id);
  const progress = useQuery({ queryKey: qk.courseProgress(user?.id), queryFn: () => getCourseProgress(user?.id) });
  const done = progress.data ?? new Set<string>();

  const firstOpen = useMemo(() => {
    if (!course) return 0;
    const idx = course.lessons.findIndex((l) => !done.has(lessonKey(course.id, l.id)));
    return idx === -1 ? 0 : idx;
  }, [course, done]);
  const [index, setIndex] = useState<number | null>(null);
  const current = course ? course.lessons[index ?? firstOpen] : undefined;

  const toggle = useAppMutation({
    mutationFn: ({ lessonIndex, completed }: { lessonIndex: number; completed: boolean }) =>
      setLessonCompleted({ userId: user?.id, courseId: course!.id, lessonId: course!.lessons[lessonIndex].id, completed }),
    successMessage: (_r, { completed }) => (completed ? 'Leçon terminée' : 'Leçon marquée à revoir'),
    successDetail: (_r, { completed, lessonIndex }) =>
      completed && lessonIndex < course!.lessons.length - 1 ? 'Continuez avec « Suivante » quand vous êtes prêt.' : undefined,
    invalidate: [qk.courseProgress(user?.id)],
    // Reste sur la leçon courante (sinon la « première leçon non terminée » changerait sous les yeux).
    onSuccess: (_r, { lessonIndex }) => setIndex(lessonIndex),
  });

  if (!course || !current) {
    return (
      <ScreenContainer>
        <DetailHeader title="Cours introuvable" fallbackHref="/(space)/courses" />
        <StateFeedback type="error" title="Cours introuvable" message="Ce cours n'existe pas ou n'est plus disponible." onRetry={() => router.replace('/(space)/courses')} />
      </ScreenContainer>
    );
  }

  const position = index ?? firstOpen;
  const isDone = done.has(lessonKey(course.id, current.id));
  const openVerse = (reference: string) => {
    const ref = parseReference(reference);
    if (ref) router.push(`/(space)/bible?book=${ref.book.nr}&chapter=${ref.chapter}${ref.verse ? `&verse=${ref.verse}` : ''}`);
  };

  return (
    <ScreenContainer scrollable>
      <DetailHeader title={course.title} subtitle={`${courseProgress(course, done)} % terminé`} fallbackHref="/(space)/courses" />

      <View style={styles.lessonList}>
        {course.lessons.map((l, i) => {
          const lDone = done.has(lessonKey(course.id, l.id));
          const active = i === position;
          return (
            <PressableScale
              key={l.id}
              onPress={() => setIndex(i)}
              style={[styles.lessonItem, active && styles.lessonActive]}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Leçon ${i + 1} : ${l.title}${lDone ? ', terminée' : ''}`}
            >
              {lDone ? <CheckCircle2 size={18} color={colors.success} /> : <Circle size={18} color={active ? colors.primary : colors.textMuted} />}
              <Text style={[styles.lessonItemText, active && { color: colors.primary }]} numberOfLines={1}>
                {i + 1}. {l.title}
              </Text>
            </PressableScale>
          );
        })}
      </View>

      <Text style={styles.lessonTitle} accessibilityRole="header">Leçon {position + 1} · {current.title}</Text>

      <View style={styles.sectionHead}>
        <BookOpen size={16} color={colors.goldDark} />
        <Text style={styles.sectionTitle}>À lire</Text>
      </View>
      {current.readings.map((r) => (
        <Passage key={r} reference={r} onOpen={() => openVerse(r)} />
      ))}

      <View style={styles.sectionHead}>
        <Lightbulb size={16} color={colors.primary} />
        <Text style={styles.sectionTitle}>Enseignement</Text>
      </View>
      <Text style={styles.teaching}>{current.teaching}</Text>
      {current.keyPoints.map((k) => (
        <View key={k} style={styles.point}>
          <View style={styles.dot} />
          <Text style={styles.pointText}>{k}</Text>
        </View>
      ))}

      <View style={styles.sectionHead}>
        <MessageCircleQuestion size={16} color={colors.success} />
        <Text style={styles.sectionTitle}>Pour réfléchir</Text>
      </View>
      {current.questions.map((q, i) => (
        <Text key={q} style={styles.question}>{i + 1}. {q}</Text>
      ))}

      <View style={styles.memory}>
        <View style={styles.sectionHeadInline}>
          <Star size={16} color={colors.gold} />
          <Text style={[styles.sectionTitle, { color: colors.textWhite }]}>Verset à mémoriser</Text>
        </View>
        <Text style={styles.memoryText}>
          « {(() => {
            const ref = parseReference(current.memoryVerse);
            return ref ? getPassageText(ref).map((v) => v.text).join(' ') : '';
          })()} »
        </Text>
        <Text style={styles.memoryRef}>{current.memoryVerse}</Text>
      </View>

      <Button
        title={isDone ? 'Leçon terminée ✓ (marquer à revoir)' : 'Marquer la leçon comme terminée'}
        variant={isDone ? 'outline' : 'primary'}
        onPress={() => {
          setIndex(position);
          toggle.submit({ lessonIndex: position, completed: !isDone });
        }}
        loading={toggle.isPending}
        disabled={toggle.isPending}
        fullWidth
        style={{ marginTop: spacing.lg }}
      />
      <View style={styles.nav}>
        <Button
          title="Précédente"
          variant="ghost"
          size="sm"
          icon={<ChevronLeft size={16} color={colors.primary} />}
          onPress={() => setIndex(position - 1)}
          disabled={position === 0}
        />
        <Button
          title="Suivante"
          variant="ghost"
          size="sm"
          icon={<ChevronRight size={16} color={colors.primary} />}
          onPress={() => setIndex(position + 1)}
          disabled={position >= course.lessons.length - 1}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  lessonList: { marginTop: spacing.md, gap: 6 },
  lessonItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: borderRadius.md, minHeight: 44 },
  lessonActive: { backgroundColor: colors.primaryLight },
  lessonItemText: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.textPrimary, flex: 1 },
  lessonTitle: { fontFamily: fonts.extraBold, fontSize: 20, color: colors.midnight, marginTop: spacing.lg },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.lg, marginBottom: spacing.sm },
  sectionHeadInline: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.sm },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  passage: { backgroundColor: '#FFFBF0', borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.gold, padding: spacing.md, marginBottom: spacing.sm },
  passageRef: { fontFamily: fonts.bold, fontSize: 14, color: colors.goldDark, marginBottom: 4 },
  passageText: { ...typography.body, fontSize: 15.5, lineHeight: 24, color: colors.textPrimary },
  verseNum: { fontFamily: fonts.bold, fontSize: 11, color: colors.goldDark },
  teaching: { ...typography.body, lineHeight: 24, color: colors.textPrimary },
  point: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm, alignItems: 'flex-start' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary, marginTop: 8 },
  pointText: { ...typography.body, flex: 1, color: colors.textPrimary },
  question: { ...typography.body, color: colors.textPrimary, marginBottom: spacing.sm },
  memory: { backgroundColor: colors.midnight, borderRadius: borderRadius.lg, padding: spacing.lg, marginTop: spacing.lg },
  memoryText: { ...typography.body, fontSize: 16, lineHeight: 25, color: colors.textWhite, fontStyle: 'italic' },
  memoryRef: { fontFamily: fonts.bold, color: colors.gold, marginTop: spacing.sm },
  nav: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: spacing.lg },
});
