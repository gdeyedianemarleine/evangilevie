import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Send, HeartHandshake, ShieldOff, Unlink, Church as ChurchIcon, Info } from '../../components/icons';
import { useAuth } from '../../hooks/useAuth';
import { qk, useAppMutation } from '../../hooks/queries';
import { useOutbox } from '../../hooks/useOutbox';
import { sendOrQueue } from '../../lib/outbox';
import {
  getMyChurchFollowUps,
  getMyThread,
  markMyThreadRead,
  revokeMyConsent,
  unlinkMyFollowUp,
} from '../../lib/spaceData';
import { personReplySchema, PersonReplyFormData } from '../../lib/schemas';
import { confirmAction } from '../../lib/confirm';
import { toUserMessage } from '../../lib/errors';
import { BibleReference } from '../../lib/bible';
import { ScreenContainer } from '../../components/layout/ScreenContainer';
import { Header } from '../../components/layout/Header';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { StateFeedback } from '../../components/ui/StateFeedback';
import { ChipGroup, SectionTitle } from '../../components/ui/Controls';
import { MessageBubble } from '../../components/messages/MessageBubble';
import { SkeletonList } from '../../components/motion';
import { colors, typography, spacing, borderRadius } from '../../lib/theme';

/**
 * Tableau de bord de la personne rencontrée : messages du département
 * d'évangélisation de l'église qui l'accompagne (messages directs,
 * exhortations, versets, enseignements) et réponses écrites.
 */
export default function MyChurchScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const links = useQuery({
    queryKey: qk.myFollowUpLinks(user?.id),
    queryFn: getMyChurchFollowUps,
    enabled: Boolean(user?.id),
  });
  const link = useMemo(
    () => (links.data ?? []).find((l) => l.person_id === selectedId) ?? links.data?.[0] ?? null,
    [links.data, selectedId],
  );

  const thread = useQuery({
    queryKey: qk.myThread(user?.id, link?.person_id),
    queryFn: () => getMyThread(link!),
    enabled: Boolean(link),
    refetchInterval: 30000,
  });

  // Accusé de lecture dès que le fil est affiché
  useEffect(() => {
    if (!link || !link.unread_count || !thread.data) return;
    markMyThreadRead(link)
      .then(() => queryClient.invalidateQueries({ queryKey: qk.myFollowUpLinks(user?.id) }))
      .catch(() => undefined);
  }, [link, thread.data, queryClient, user?.id]);

  const { control, handleSubmit, reset, formState: { errors } } = useForm<PersonReplyFormData>({
    resolver: zodResolver(personReplySchema),
    defaultValues: { body: '' },
  });

  const outbox = useOutbox(user?.id);
  const pendingReplies = outbox.filter((i) => i.kind === 'person_reply' && i.payload.personId === link?.person_id);

  const reply = useAppMutation({
    // Hors ligne, le message est conservé et envoyé automatiquement au retour du réseau.
    mutationFn: (data: PersonReplyFormData) => {
      if (!link || !user) throw new Error('Aucune église sélectionnée');
      return sendOrQueue({ userId: user.id, kind: 'person_reply', payload: { churchId: link.church_id, personId: link.person_id, body: data.body.trim() } });
    },
    successMessage: (r) => (r === 'sent' ? 'Message envoyé' : 'Message enregistré'),
    successDetail: (r) => (r === 'queued' ? 'Il sera envoyé automatiquement dès le retour du réseau.' : undefined),
    invalidate: [qk.myThread(user?.id, link?.person_id)],
    onSuccess: () => reset({ body: '' }),
  });

  const revoke = useAppMutation({
    mutationFn: (personId: string) => revokeMyConsent(personId),
    successMessage: 'Consentement retiré',
    successDetail: "L'église ne peut plus vous contacter ni vous relancer.",
    invalidate: [qk.myFollowUpLinks(user?.id)],
  });

  const unlink = useAppMutation({
    mutationFn: (personId: string) => unlinkMyFollowUp(personId),
    successMessage: 'Compte délié',
    invalidate: [qk.myFollowUpLinks(user?.id)],
    onSuccess: () => setSelectedId(null),
  });

  const openVerse = (ref: BibleReference) =>
    router.push(`/(space)/bible?book=${ref.book.nr}&chapter=${ref.chapter}${ref.verse ? `&verse=${ref.verse}` : ''}`);

  const onRevoke = async () => {
    if (!link) return;
    const ok = await confirmAction({
      title: 'Ne plus être contacté(e) ?',
      message: `« ${link.church_name} » ne pourra plus vous écrire ni planifier de relance. Vous pourrez toujours relire les messages reçus.`,
      confirmLabel: 'Retirer mon consentement',
      destructive: true,
    });
    if (ok) revoke.submit(link.person_id);
  };

  const onUnlink = async () => {
    if (!link) return;
    const ok = await confirmAction({
      title: 'Délier mon compte ?',
      message: `Les messages de « ${link.church_name} » n'apparaîtront plus dans votre espace.`,
      confirmLabel: 'Délier',
      destructive: true,
    });
    if (ok) unlink.submit(link.person_id);
  };

  return (
    <ScreenContainer scrollable onRefresh={() => { links.refetch(); thread.refetch(); }} refreshing={thread.isRefetching}>
      <Header title="Mon église" subtitle={link ? `${link.church_name}${link.church_city ? ` · ${link.church_city}` : ''}` : 'Mon accompagnement spirituel'} />

      {links.isLoading ? (
        <SkeletonList count={3} itemHeight={80} />
      ) : links.isError ? (
        <StateFeedback type="error" message={toUserMessage(links.error)} onRetry={() => links.refetch()} />
      ) : !link ? (
        <View style={{ marginTop: spacing.lg }}>
          <StateFeedback
            type="empty"
            icon={<HeartHandshake size={28} color={colors.primary} />}
            title={links.data === null ? 'Espace bientôt disponible' : 'Aucune église ne vous accompagne encore'}
            message={
              links.data === null
                ? "Le serveur n'a pas encore activé l'espace des personnes rencontrées."
                : "Si une équipe d'évangélisation vous a rencontré(e) et a enregistré votre e-mail ou votre téléphone avec votre accord, ses messages apparaîtront ici automatiquement, dès que cet identifiant est vérifié sur votre compte."
            }
          />
          <View style={styles.notice}>
            <Info size={16} color={colors.primary} />
            <Text style={styles.noticeText}>
              En attendant, le fil public vous donne accès aux messages, enseignements et prédications ouverts à tous.
            </Text>
          </View>
          <Button title="Voir le fil public" variant="outline" onPress={() => router.push('/(space)')} fullWidth />
        </View>
      ) : (
        <>
          {(links.data ?? []).length > 1 ? (
            <ChipGroup
              options={(links.data ?? []).map((l) => ({
                value: l.person_id,
                label: l.unread_count ? `${l.church_name} (${l.unread_count})` : l.church_name,
              }))}
              value={link.person_id}
              onChange={setSelectedId}
              scrollable
              style={{ marginVertical: spacing.md }}
              accessibilityLabel="Église"
            />
          ) : null}

          <SectionTitle title="Messages de l'équipe d'évangélisation" />
          {thread.isLoading ? (
            <SkeletonList count={3} itemHeight={70} />
          ) : thread.isError ? (
            <StateFeedback type="error" message={toUserMessage(thread.error)} onRetry={() => thread.refetch()} />
          ) : (thread.data ?? []).length === 0 && pendingReplies.length === 0 ? (
            <StateFeedback
              type="empty"
              icon={<ChurchIcon size={26} color={colors.primary} />}
              title="Pas encore de message"
              message={`L'équipe de « ${link.church_name} » vous écrira ici. Vous pouvez aussi lui écrire la première.`}
            />
          ) : (
            <View style={{ marginTop: spacing.sm }}>
              {(thread.data ?? []).map((m) => (
                <MessageBubble
                  key={m.id}
                  message={m}
                  mine={m.direction === 'person'}
                  senderLabel={m.direction === 'church' ? link.church_name : undefined}
                  onOpenVerse={openVerse}
                />
              ))}
              {pendingReplies.map((item) =>
                item.kind === 'person_reply' ? (
                  <MessageBubble
                    key={item.id}
                    pending
                    mine
                    message={{
                      id: item.id,
                      church_id: item.payload.churchId,
                      person_id: item.payload.personId,
                      direction: 'person',
                      kind: 'message',
                      body: item.payload.body,
                      created_at: item.createdAt,
                    }}
                  />
                ) : null,
              )}
            </View>
          )}

          {link.consent_active ? (
            <View style={styles.composer}>
              <Controller
                control={control}
                name="body"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input
                    label="Écrire à l'équipe"
                    placeholder="Votre message, une question, un sujet de prière…"
                    multiline
                    value={value}
                    onBlur={onBlur}
                    onChangeText={onChange}
                    error={errors.body?.message}
                    maxLength={4000}
                  />
                )}
              />
              <Button
                title="Envoyer"
                icon={<Send size={16} color={colors.textWhite} />}
                onPress={handleSubmit((data) => reply.submit(data))}
                loading={reply.isPending}
                disabled={reply.isPending}
                fullWidth
              />
            </View>
          ) : (
            <View style={[styles.notice, styles.noticeStopped]}>
              <ShieldOff size={16} color={colors.error} />
              <Text style={styles.noticeText}>
                Vous avez demandé à ne plus être contacté(e) : l'église ne peut plus vous écrire et vous ne pouvez plus lui répondre ici. Pour reprendre l'accompagnement, adressez-vous directement à l'église.
              </Text>
            </View>
          )}

          <SectionTitle title="Mes choix" style={{ marginTop: spacing.xl }} />
          <Text style={styles.help}>
            Votre consentement est horodaté et révocable à tout moment. Son retrait arrête immédiatement tout contact et toute relance.
          </Text>
          <View style={styles.actions}>
            {link.consent_active ? (
              <Button
                title="Ne plus être contacté(e)"
                variant="outline"
                size="sm"
                icon={<ShieldOff size={15} color={colors.primary} />}
                onPress={onRevoke}
                loading={revoke.isPending}
              />
            ) : null}
            <Button
              title="Délier mon compte"
              variant="ghost"
              size="sm"
              icon={<Unlink size={15} color={colors.primary} />}
              onPress={onUnlink}
              loading={unlink.isPending}
            />
          </View>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  composer: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  notice: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.primaryLight,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginVertical: spacing.md,
  },
  noticeStopped: { backgroundColor: colors.errorLight },
  noticeText: { ...typography.bodySecondary, color: colors.textPrimary, flex: 1 },
  help: { ...typography.bodySecondary, marginBottom: spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.xl },
});
