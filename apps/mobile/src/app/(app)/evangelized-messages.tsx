import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Megaphone, Trash2, Lock } from '../../components/icons';
import { useChurch } from '../../hooks/useChurch';
import { useAuth } from '../../hooks/useAuth';
import { usePermissions } from '../../hooks/usePermissions';
import { qk, useAppMutation } from '../../hooks/queries';
import { deleteChurchMessage, getBroadcasts, PERSON_MESSAGE_KIND_LABELS } from '../../lib/spaceData';
import { confirmAction } from '../../lib/confirm';
import { formatDateTime } from '../../lib/dates';
import { toUserMessage } from '../../lib/errors';
import { ScreenContainer } from '../../components/layout/ScreenContainer';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { StateFeedback } from '../../components/ui/StateFeedback';
import { DetailHeader, SectionTitle } from '../../components/ui/Controls';
import { ChurchMessageComposer } from '../../components/messages/ChurchMessageComposer';
import { PressableScale, SkeletonList } from '../../components/motion';
import { colors, fonts, typography, spacing, borderRadius } from '../../lib/theme';
import { RequirePermission } from '../../components/layout/RequirePermission';

/**
 * Département d'évangélisation : messages, exhortations, versets et
 * enseignements diffusés à TOUTES les personnes rencontrées ayant relié
 * leur compte et dont le consentement est actif (contrôlé en base).
 */
function EvangelizedMessagesScreen() {
  const { activeChurch } = useChurch();
  const { user } = useAuth();
  const { can } = usePermissions();
  const churchId = activeChurch?.id;
  const canBroadcast = can('messages.broadcast');
  const canDeleteAny = can('messages.delete_any');

  const broadcasts = useQuery({
    queryKey: qk.broadcasts(churchId),
    queryFn: () => getBroadcasts(churchId),
    enabled: Boolean(churchId),
  });

  const remove = useAppMutation({
    mutationFn: (id: string) => deleteChurchMessage(churchId!, id),
    permission: 'messages.broadcast',
    successMessage: 'Message supprimé',
    invalidate: [qk.broadcasts(churchId)],
  });

  const onDelete = async (id: string) => {
    const ok = await confirmAction({
      title: 'Supprimer cette diffusion ?',
      message: "Elle disparaîtra de l'espace des personnes rencontrées.",
      confirmLabel: 'Supprimer',
      destructive: true,
    });
    if (ok) remove.submit(id);
  };

  return (
    <ScreenContainer scrollable onRefresh={() => broadcasts.refetch()} refreshing={broadcasts.isRefetching}>
      <DetailHeader title="Messages aux personnes rencontrées" subtitle={activeChurch?.name} fallbackHref="/(app)/(tabs)/profile" />

      {canBroadcast && churchId ? (
        <Card variant="elevated" style={{ marginTop: spacing.md }}>
          <Text style={styles.cardTitle}>Nouvelle diffusion</Text>
          <Text style={styles.help}>
            Reçue dans l'espace « Mon église » de chaque personne rencontrée ayant relié son compte. Les personnes qui ont retiré leur consentement ne la reçoivent pas.
          </Text>
          <ChurchMessageComposer churchId={churchId} personId={null} invalidate={[qk.broadcasts(churchId)]} submitLabel="Diffuser" />
        </Card>
      ) : (
        <View style={styles.notice}>
          <Lock size={16} color={colors.primary} />
          <Text style={styles.noticeText}>
            La diffusion est réservée aux administrateurs et responsables de groupe. Vous pouvez écrire à une personne depuis sa fiche.
          </Text>
        </View>
      )}

      <SectionTitle title="Diffusions envoyées" style={{ marginTop: spacing.lg }} />
      {broadcasts.isLoading ? (
        <SkeletonList count={3} itemHeight={80} />
      ) : broadcasts.isError ? (
        <StateFeedback type="error" message={toUserMessage(broadcasts.error)} onRetry={() => broadcasts.refetch()} />
      ) : broadcasts.data === null ? (
        <StateFeedback type="empty" title="Fonction non activée" message="La messagerie n'est pas encore activée sur le serveur." />
      ) : (broadcasts.data ?? []).length === 0 ? (
        <StateFeedback
          type="empty"
          icon={<Megaphone size={26} color={colors.primary} />}
          title="Aucune diffusion"
          message="Vos exhortations et enseignements diffusés apparaîtront ici."
        />
      ) : (
        (broadcasts.data ?? []).map((m) => (
          <View key={m.id} style={styles.item}>
            <View style={{ flex: 1 }}>
              <View style={styles.itemTop}>
                <Badge label={PERSON_MESSAGE_KIND_LABELS[m.kind]} variant={m.kind === 'verse' ? 'gold' : 'primary'} />
                <Text style={styles.meta}>{formatDateTime(m.created_at)}</Text>
              </View>
              {m.title ? <Text style={styles.itemTitle}>{m.title}</Text> : null}
              {m.verse_reference ? <Text style={styles.reference}>{m.verse_reference}</Text> : null}
              <Text style={styles.body} numberOfLines={4}>{m.body}</Text>
            </View>
            {canDeleteAny || (user?.id && m.sender_id === user.id) ? (
              <PressableScale
                onPress={() => onDelete(m.id)}
                style={styles.deleteBtn}
                accessibilityRole="button"
                accessibilityLabel="Supprimer cette diffusion"
              >
                <Trash2 size={17} color={colors.error} />
              </PressableScale>
            ) : null}
          </View>
        ))
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  cardTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.textPrimary },
  help: { ...typography.bodySecondary, marginTop: 4, marginBottom: spacing.sm },
  notice: { flexDirection: 'row', gap: spacing.sm, backgroundColor: colors.primaryLight, borderRadius: borderRadius.md, padding: spacing.md, marginTop: spacing.md },
  noticeText: { ...typography.bodySecondary, color: colors.textPrimary, flex: 1 },
  item: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 4 },
  itemTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  reference: { fontFamily: fonts.bold, fontSize: 13, color: colors.goldDark },
  body: { ...typography.bodySecondary, color: colors.textPrimary, marginTop: 2 },
  meta: { ...typography.caption },
  deleteBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.errorLight },
});

export default function GuardedEvangelizedMessagesScreen() {
  return (
    <RequirePermission perm="messages.broadcast">
      <EvangelizedMessagesScreen />
    </RequirePermission>
  );
}
