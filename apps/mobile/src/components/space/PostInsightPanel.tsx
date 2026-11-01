// ====================================================================
// ÉVANGILE CONNECT — ÉCLAIRAGE IA D'UNE PUBLICATION (hors ligne)
// Thèmes reconnus, résumé, temps de lecture et passages bibliques liés,
// calculés sur l'appareil (lib/ai/engine.ts). Replié par défaut.
// ====================================================================

import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Sparkles, ChevronDown, ChevronUp, BookOpen } from '../icons';
import { analyzePost } from '../../lib/ai/engine';
import { parseReference } from '../../lib/bible';
import { colors, fonts, typography, spacing, borderRadius } from '../../lib/theme';
import { PressableScale } from '../motion/PressableScale';

export const PostInsightPanel: React.FC<{ post: { id: string; title: string; body?: string | null } }> = ({ post }) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const insight = useMemo(() => analyzePost(post), [post]);

  if (!insight.themes.length && !insight.summary && !insight.verses.length) return null;

  const openVerse = (reference: string) => {
    const ref = parseReference(reference);
    if (ref) router.push(`/(space)/bible?book=${ref.book.nr}&chapter=${ref.chapter}${ref.verse ? `&verse=${ref.verse}` : ''}`);
  };

  return (
    <View style={styles.box}>
      <PressableScale
        onPress={() => setOpen((v) => !v)}
        scaleTo={0.98}
        style={styles.head}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Éclairage IA : ${insight.themes.join(', ') || 'résumé et versets liés'}`}
      >
        <Sparkles size={15} color={colors.primary} />
        <Text style={styles.headText} numberOfLines={1}>
          Éclairage IA{insight.themes.length ? ` · ${insight.themes.join(' · ')}` : ''} · {insight.readingMinutes} min
        </Text>
        {open ? <ChevronUp size={16} color={colors.textSecondary} /> : <ChevronDown size={16} color={colors.textSecondary} />}
      </PressableScale>
      {open ? (
        <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
          {insight.summary ? (
            <Text style={styles.summary}>
              <Text style={styles.label}>En bref : </Text>
              {insight.summary}
            </Text>
          ) : null}
          {insight.verses.map((v) => (
            <PressableScale
              key={v.reference}
              onPress={() => openVerse(v.reference)}
              scaleTo={0.98}
              style={styles.verse}
              accessibilityRole="button"
              accessibilityLabel={`${v.reference}, ouvrir dans la Bible`}
            >
              <View style={styles.verseHead}>
                <BookOpen size={13} color={colors.goldDark} />
                <Text style={styles.verseRef}>{v.reference}</Text>
              </View>
              <Text style={styles.verseText} numberOfLines={3}>« {v.verses.map((x) => x.text).join(' ')} »</Text>
            </PressableScale>
          ))}
          <Text style={styles.note}>Analyse réalisée sur votre téléphone, sans connexion.</Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  box: { backgroundColor: colors.primaryLight, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, paddingVertical: 8, marginTop: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  headText: { fontFamily: fonts.semiBold, fontSize: 12.5, color: colors.primaryDark, flex: 1 },
  label: { fontFamily: fonts.bold, color: colors.textPrimary },
  summary: { ...typography.bodySecondary, color: colors.textPrimary },
  verse: { backgroundColor: colors.surface, borderRadius: borderRadius.md, padding: spacing.sm },
  verseHead: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 },
  verseRef: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.goldDark },
  verseText: { ...typography.caption, color: colors.textPrimary, lineHeight: 17 },
  note: { ...typography.caption, fontSize: 11 },
});
