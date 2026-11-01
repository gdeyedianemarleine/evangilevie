// ====================================================================
// ÉVANGILE CONNECT — BULLE DE MESSAGE ÉGLISE ↔ PERSONNE RENCONTRÉE
// Messages, exhortations, versets et enseignements. Un verset dont la
// référence est reconnue s'ouvre directement dans la Bible intégrée.
// ====================================================================

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BookOpen, Megaphone } from '../icons';
import { PersonMessage } from '../../types/database.types';
import { PERSON_MESSAGE_KIND_LABELS } from '../../lib/spaceData';
import { parseReference, BibleReference } from '../../lib/bible';
import { formatDateTime } from '../../lib/dates';
import { colors, fonts, typography, spacing, borderRadius } from '../../lib/theme';
import { Badge } from '../ui/Badge';
import { PressableScale } from '../motion/PressableScale';

export const MessageBubble: React.FC<{
  message: PersonMessage;
  /** Message écrit par l'utilisateur courant (aligné à droite) */
  mine: boolean;
  /** Nom de l'expéditeur affiché au-dessus du message */
  senderLabel?: string;
  onOpenVerse?: (ref: BibleReference) => void;
  /** Enregistré hors ligne, pas encore envoyé */
  pending?: boolean;
}> = ({ message, mine, senderLabel, onOpenVerse, pending }) => {
  const verseRef = message.kind === 'verse' && message.verse_reference ? parseReference(message.verse_reference) : null;
  const isBroadcast = !message.person_id;
  const highlighted = message.kind !== 'message';

  return (
    <View style={[styles.row, mine && styles.rowMine]}>
      <View
        style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther, highlighted && !mine && styles.bubbleHighlight]}
        accessible
        accessibilityLabel={`${senderLabel ?? ''} ${PERSON_MESSAGE_KIND_LABELS[message.kind]} : ${message.title ?? ''} ${message.body}`}
      >
        {(senderLabel || highlighted || isBroadcast) && !mine ? (
          <View style={styles.metaTop}>
            {senderLabel ? <Text style={styles.sender} numberOfLines={1}>{senderLabel}</Text> : null}
            {highlighted ? <Badge label={PERSON_MESSAGE_KIND_LABELS[message.kind]} variant={message.kind === 'verse' ? 'gold' : 'primary'} /> : null}
            {isBroadcast ? <Megaphone size={13} color={colors.textSecondary} accessibilityLabel="Message adressé à tous" /> : null}
          </View>
        ) : null}
        {message.title ? <Text style={[styles.title, mine && styles.textMine]}>{message.title}</Text> : null}
        {message.kind === 'verse' && message.verse_reference ? (
          <Text style={[styles.reference, mine && styles.textMine]}>{message.verse_reference}</Text>
        ) : null}
        <Text style={[styles.body, mine && styles.textMine, message.kind === 'verse' && styles.verseBody]}>{message.body}</Text>
        {verseRef && onOpenVerse ? (
          <PressableScale
            onPress={() => onOpenVerse(verseRef)}
            style={styles.verseLink}
            accessibilityRole="button"
            accessibilityLabel={`Lire ${message.verse_reference} dans la Bible`}
          >
            <BookOpen size={14} color={colors.primary} />
            <Text style={styles.verseLinkText}>Lire dans la Bible</Text>
          </PressableScale>
        ) : null}
        <Text style={[styles.time, mine && styles.timeMine]}>
          {pending ? 'En attente de réseau · envoi automatique' : formatDateTime(message.created_at)}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', marginBottom: spacing.sm },
  rowMine: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '86%', borderRadius: borderRadius.lg, paddingHorizontal: spacing.md, paddingVertical: 10 },
  bubbleOther: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderTopLeftRadius: 6 },
  bubbleHighlight: { borderColor: colors.gold, backgroundColor: '#FFFBF0' },
  bubbleMine: { backgroundColor: colors.primary, borderTopRightRadius: 6 },
  metaTop: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6, flexWrap: 'wrap' },
  sender: { fontFamily: fonts.bold, fontSize: 12, color: colors.midnight, flexShrink: 1 },
  title: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary, marginBottom: 4 },
  reference: { fontFamily: fonts.bold, fontSize: 13, color: colors.goldDark, marginBottom: 4 },
  body: { ...typography.body, color: colors.textPrimary, fontSize: 15, lineHeight: 22 },
  verseBody: { fontStyle: 'italic' },
  textMine: { color: colors.textWhite },
  verseLink: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, alignSelf: 'flex-start', minHeight: 32 },
  verseLinkText: { fontFamily: fonts.bold, fontSize: 13, color: colors.primary },
  time: { ...typography.caption, fontSize: 11, marginTop: 6, alignSelf: 'flex-end' },
  timeMine: { color: 'rgba(255,255,255,0.75)' },
});
