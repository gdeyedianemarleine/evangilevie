// ====================================================================
// ÉVANGILE CONNECT — MESSAGERIE D'UNE FICHE « PERSONNE RENCONTRÉE »
// Fil entre l'équipe d'évangélisation et la personne, si celle-ci a
// relié son compte. Envoi bloqué sans consentement actif (aussi en RLS).
// ====================================================================

import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link2, ShieldOff, MessageCircle } from '../icons';
import { qk } from '../../hooks/queries';
import { getPersonThread, markPersonRepliesRead } from '../../lib/spaceData';
import { toUserMessage } from '../../lib/errors';
import { colors, fonts, typography, spacing, borderRadius } from '../../lib/theme';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { StateFeedback } from '../ui/StateFeedback';
import { SkeletonList } from '../motion';
import { MessageBubble } from './MessageBubble';
import { ChurchMessageComposer } from './ChurchMessageComposer';

export const PersonMessagesCard: React.FC<{
  churchId: string;
  personId: string;
  personName: string;
  linked: boolean;
  consentActive: boolean;
}> = ({ churchId, personId, personName, linked, consentActive }) => {
  const queryClient = useQueryClient();
  const threadKey = qk.personThread(churchId, personId);
  const thread = useQuery({
    queryKey: threadKey,
    queryFn: () => getPersonThread(churchId, personId),
    enabled: linked,
    refetchInterval: 30000,
  });

  const unreadReplies = (thread.data ?? []).some((m) => m.direction === 'person' && !m.read_at);
  useEffect(() => {
    if (!unreadReplies) return;
    markPersonRepliesRead(churchId, personId)
      .then(() => queryClient.invalidateQueries({ queryKey: threadKey }))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unreadReplies, churchId, personId]);

  return (
    <Card variant="elevated" style={{ marginTop: spacing.md }}>
      <View style={styles.header}>
        <MessageCircle size={18} color={colors.primary} />
        <Text style={styles.title}>Messagerie</Text>
        {linked ? <Badge label="Compte relié" variant="success" /> : <Badge label="Sans compte" variant="default" />}
      </View>

      {!linked ? (
        <View style={styles.notice}>
          <Link2 size={16} color={colors.primary} />
          <Text style={styles.noticeText}>
            {personName} n'a pas encore de compte relié. Si son e-mail ou son téléphone est enregistré avec son accord, la fiche sera reliée automatiquement lorsqu'elle se connectera à Évangile Connect avec cet identifiant vérifié.
          </Text>
        </View>
      ) : thread.isLoading ? (
        <SkeletonList count={2} itemHeight={60} />
      ) : thread.isError ? (
        <StateFeedback type="error" message={toUserMessage(thread.error)} onRetry={() => thread.refetch()} />
      ) : thread.data === null ? (
        <Text style={styles.muted}>La messagerie n'est pas encore activée sur le serveur.</Text>
      ) : (
        <>
          {(thread.data ?? []).length === 0 ? (
            <Text style={styles.muted}>Aucun message échangé pour le moment.</Text>
          ) : (
            <View style={{ marginTop: spacing.sm }}>
              {(thread.data ?? []).map((m) => (
                <MessageBubble key={m.id} message={m} mine={m.direction === 'church'} senderLabel={m.direction === 'person' ? personName : undefined} />
              ))}
            </View>
          )}
          {consentActive ? (
            <View style={{ marginTop: spacing.md }}>
              <ChurchMessageComposer churchId={churchId} personId={personId} invalidate={[threadKey]} />
            </View>
          ) : (
            <View style={[styles.notice, { backgroundColor: colors.errorLight }]}>
              <ShieldOff size={16} color={colors.error} />
              <Text style={styles.noticeText}>Sans consentement actif, aucun message ne peut être envoyé à cette personne.</Text>
            </View>
          )}
        </>
      )}
    </Card>
  );
};

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  title: { fontFamily: fonts.bold, fontSize: 16, color: colors.textPrimary, flex: 1 },
  notice: { flexDirection: 'row', gap: spacing.sm, backgroundColor: colors.primaryLight, borderRadius: borderRadius.md, padding: spacing.md, marginTop: spacing.sm },
  noticeText: { ...typography.bodySecondary, color: colors.textPrimary, flex: 1 },
  muted: { ...typography.bodySecondary, marginTop: spacing.xs },
});
