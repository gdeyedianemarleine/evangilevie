// ====================================================================
// ÉVANGILE CONNECT — CONTENU DU COMPAGNON SPIRITUEL
// Versets (texte LSG embarqué), méditation, prière et pas concret.
// ====================================================================

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BookOpen, HandHeart, Footprints, Sparkles, Library } from '../icons';
import { CompanionContent } from '../../lib/growth';
import { parseReference } from '../../lib/bible';
import { BIBLE_TRANSLATION_LABEL } from '../../lib/config';
import { colors, fonts, typography, spacing, borderRadius } from '../../lib/theme';
import { Badge } from '../ui/Badge';
import { PressableScale } from '../motion/PressableScale';

export const CompanionResult: React.FC<{ content: CompanionContent }> = ({ content }) => {
  const router = useRouter();
  const openVerse = (reference: string) => {
    const ref = parseReference(reference);
    if (ref) router.push(`/(space)/bible?book=${ref.book.nr}&chapter=${ref.chapter}${ref.verse ? `&verse=${ref.verse}` : ''}`);
  };

  return (
    <View style={{ gap: spacing.md }}>
      <View style={styles.titleRow}>
        <Text style={styles.title} accessibilityRole="header">{content.title}</Text>
        <Badge
          label={content.source === 'ai' ? 'IA hors ligne' : 'Sélection biblique'}
          variant={content.source === 'ai' ? 'primary' : 'gold'}
        />
      </View>
      {content.source === 'ai' ? (
        <View style={styles.aiNote}>
          <Sparkles size={13} color={colors.textSecondary} />
          <Text style={styles.aiNoteText}>
            Composé sur votre téléphone par l’IA hors ligne de l’application, à partir de textes pastoraux et de la {BIBLE_TRANSLATION_LABEL}. Discernez-le à la lumière de la Parole.
          </Text>
        </View>
      ) : null}

      {content.verses.map((v) => (
        <PressableScale
          key={v.reference}
          onPress={() => openVerse(v.reference)}
          scaleTo={0.98}
          style={styles.verseCard}
          accessibilityRole="button"
          accessibilityLabel={`${v.reference}. ${v.verses.map((x) => x.text).join(' ')}. Ouvrir dans la Bible`}
        >
          <View style={styles.verseHead}>
            <BookOpen size={15} color={colors.goldDark} />
            <Text style={styles.reference}>{v.reference}</Text>
          </View>
          <Text style={styles.verseText}>
            « {v.verses.length === 1 ? v.verses[0].text : v.verses.map((x) => `${x.verse} ${x.text}`).join(' ')} »
          </Text>
          {v.why ? <Text style={styles.why}>{v.why}</Text> : null}
        </PressableScale>
      ))}

      {content.meditation ? (
        <View style={styles.block}>
          <View style={styles.blockHead}>
            <Library size={16} color={colors.primary} />
            <Text style={styles.blockTitle}>Méditation</Text>
          </View>
          <Text style={styles.blockText}>{content.meditation}</Text>
        </View>
      ) : null}
      {content.prayer ? (
        <View style={[styles.block, styles.prayer]}>
          <View style={styles.blockHead}>
            <HandHeart size={16} color={colors.gold} />
            <Text style={[styles.blockTitle, { color: colors.textWhite }]}>Prière</Text>
          </View>
          <Text style={[styles.blockText, { color: '#E6EBF5', fontStyle: 'italic' }]}>{content.prayer}</Text>
        </View>
      ) : null}
      {content.action ? (
        <View style={[styles.block, { backgroundColor: colors.successLight, borderColor: colors.successLight }]}>
          <View style={styles.blockHead}>
            <Footprints size={16} color={colors.success} />
            <Text style={styles.blockTitle}>Un pas pour aujourd'hui</Text>
          </View>
          <Text style={styles.blockText}>{content.action}</Text>
        </View>
      ) : null}
    </View>
  );
};

/** Texte de partage (références + texte biblique, méditation, prière). */
export function formatCompanionShare(content: CompanionContent): string {
  const verses = content.verses
    .map((v) => `« ${v.verses.map((x) => x.text).join(' ')} » — ${v.reference}`)
    .join('\n\n');
  return [content.title, verses, content.prayer ? `Prière : ${content.prayer}` : null, `(${BIBLE_TRANSLATION_LABEL}) · Évangile Connect`]
    .filter(Boolean)
    .join('\n\n');
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  title: { fontFamily: fonts.extraBold, fontSize: 19, color: colors.textPrimary, flexShrink: 1 },
  aiNote: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  aiNoteText: { ...typography.caption, flex: 1 },
  verseCard: { backgroundColor: '#FFFBF0', borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.gold, padding: spacing.md },
  verseHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  reference: { fontFamily: fonts.bold, fontSize: 14, color: colors.goldDark },
  verseText: { ...typography.body, fontSize: 16, lineHeight: 24, color: colors.textPrimary },
  why: { ...typography.bodySecondary, marginTop: 6 },
  block: { borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md },
  prayer: { backgroundColor: colors.midnight, borderColor: colors.midnight },
  blockHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  blockTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  blockText: { ...typography.body, lineHeight: 23, color: colors.textPrimary },
});
