import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Sparkles, BookmarkPlus, Share2, RotateCcw, Trash2, NotebookPen, ChevronDown, ChevronUp } from '../../components/icons';
import { useAuth } from '../../hooks/useAuth';
import { qk, useAppMutation } from '../../hooks/queries';
import {
  askCompanion,
  CompanionContent,
  deleteJournalEntry,
  EmotionKey,
  EMOTIONS,
  emotionLabel,
  getJournal,
  journalEntryContent,
} from '../../lib/growth';
import { sendOrQueue } from '../../lib/outbox';
import { companionRequestSchema, CompanionRequestFormData } from '../../lib/schemas';
import { shareText } from '../../lib/share';
import { formatDateTime } from '../../lib/dates';
import { confirmAction } from '../../lib/confirm';
import { toUserMessage } from '../../lib/errors';
import { ScreenContainer } from '../../components/layout/ScreenContainer';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { StateFeedback } from '../../components/ui/StateFeedback';
import { useToast } from '../../components/ui/Toast';
import { ChipGroup, DetailHeader, SegmentedControl } from '../../components/ui/Controls';
import { CompanionResult, formatCompanionShare } from '../../components/space/CompanionResult';
import { PressableScale, SkeletonList } from '../../components/motion';
import { colors, fonts, typography, spacing, borderRadius } from '../../lib/theme';

type Tab = 'companion' | 'journal';

/**
 * Croissance spirituelle : le compagnon propose une parole biblique
 * adaptée à l'émotion, au sentiment ou au besoin exprimé ; le journal
 * garde la trace de ce parcours (visible de l'utilisateur seul).
 */
export default function GrowthScreen() {
  const { user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('companion');
  const [result, setResult] = useState<{ content: CompanionContent; emotion: EmotionKey | null; need: string } | null>(null);
  const [openEntry, setOpenEntry] = useState<string | null>(null);

  const { control, handleSubmit, reset, formState: { errors } } = useForm<CompanionRequestFormData>({
    resolver: zodResolver(companionRequestSchema),
    defaultValues: { emotion: null, need: '' },
  });

  const journal = useQuery({
    queryKey: qk.journal(user?.id),
    queryFn: () => getJournal(user?.id),
    enabled: Boolean(user?.id) && tab === 'journal',
  });

  const ask = useAppMutation({
    mutationFn: async (data: CompanionRequestFormData) => {
      const emotion = (data.emotion as EmotionKey | null) ?? null;
      const need = data.need?.trim() ?? '';
      const content = await askCompanion({ emotion, need });
      if (!content.verses.length && !content.meditation) throw new Error("Aucune parole n'a pu être proposée. Reformulez votre demande.");
      return { content, emotion, need };
    },
    errorTitle: 'Compagnon indisponible',
    onSuccess: (data) => setResult(data),
  });

  const save = useAppMutation({
    mutationFn: async () => {
      if (!user || !result) throw new Error('Rien à enregistrer');
      // Hors ligne : conservé sur l'appareil puis synchronisé au retour du réseau.
      return sendOrQueue({ userId: user.id, kind: 'journal_entry', payload: { emotion: result.emotion, need: result.need, content: result.content } });
    },
    successMessage: (r) => (r === 'sent' ? 'Ajouté à mon journal' : 'Enregistré sur l’appareil'),
    successDetail: (r) => (r === 'queued' ? 'Il sera ajouté à votre journal dès le retour du réseau.' : undefined),
    invalidate: [qk.journal(user?.id)],
  });

  const remove = useAppMutation({
    mutationFn: (id: string) => deleteJournalEntry(user!.id, id),
    successMessage: 'Entrée supprimée',
    invalidate: [qk.journal(user?.id)],
  });

  const onShare = async (content: CompanionContent) => {
    const outcome = await shareText(formatCompanionShare(content), content.title);
    if (outcome === 'copied') toast.success('Texte copié', 'Collez-le dans l’application de votre choix.');
  };

  return (
    <ScreenContainer scrollable onRefresh={tab === 'journal' ? () => journal.refetch() : undefined} refreshing={journal.isRefetching}>
      <DetailHeader title="Croissance spirituelle" subtitle="Une parole de Dieu pour ce que vous vivez" fallbackHref="/(space)" />
      <SegmentedControl
        segments={[
          { value: 'companion', label: 'Compagnon' },
          { value: 'journal', label: 'Mon journal' },
        ]}
        value={tab}
        onChange={setTab}
        style={{ marginVertical: spacing.md }}
      />

      {tab === 'companion' ? (
        result ? (
          <>
            <CompanionResult content={result.content} />
            <View style={styles.actions}>
              <Button
                title="Enregistrer"
                icon={<BookmarkPlus size={16} color={colors.textWhite} />}
                onPress={() => save.submit()}
                loading={save.isPending}
                disabled={save.isPending || save.isSuccess}
                style={{ flex: 1 }}
              />
              <Button title="Partager" variant="outline" icon={<Share2 size={16} color={colors.primary} />} onPress={() => onShare(result.content)} style={{ flex: 1 }} />
            </View>
            <Button
              title="Nouvelle demande"
              variant="ghost"
              icon={<RotateCcw size={16} color={colors.primary} />}
              onPress={() => {
                setResult(null);
                save.reset();
                reset({ emotion: null, need: '' });
              }}
              style={{ marginBottom: spacing.xl }}
            />
          </>
        ) : (
          <View style={{ gap: spacing.md }}>
            <Text style={styles.question}>Comment vous sentez-vous aujourd'hui ?</Text>
            <Controller
              control={control}
              name="emotion"
              render={({ field: { value, onChange } }) => (
                <ChipGroup
                  options={EMOTIONS.map((e) => ({ value: e.key, label: `${e.emoji} ${e.label}` }))}
                  value={value ?? null}
                  onChange={(v: string) => onChange(v === value ? null : v)}
                  accessibilityLabel="Émotion"
                />
              )}
            />
            <Controller
              control={control}
              name="need"
              render={({ field: { value, onChange, onBlur } }) => (
                <Input
                  label="Ce que vous vivez ou ce dont vous avez besoin (facultatif)"
                  placeholder="Ex. : je dois prendre une décision importante et j'ai peur de me tromper…"
                  multiline
                  value={value ?? ''}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  maxLength={600}
                  error={errors.need?.message}
                />
              )}
            />
            <Button
              title={ask.isPending ? 'Le compagnon médite la Parole…' : 'Recevoir une parole'}
              icon={<Sparkles size={16} color={colors.textWhite} />}
              onPress={handleSubmit((d) => ask.submit(d))}
              loading={ask.isPending}
              disabled={ask.isPending}
              fullWidth
            />
            <Text style={styles.privacy}>
              Le compagnon est une IA hors ligne qui fonctionne sur votre téléphone : gratuite, sans connexion, et rien de ce que vous écrivez ne quitte l’appareil (sauf si vous l’enregistrez dans votre journal personnel). En cas de détresse, parlez-en aussi à une personne de confiance ou à un responsable de votre église.
            </Text>
          </View>
        )
      ) : journal.isLoading ? (
        <SkeletonList count={4} itemHeight={70} />
      ) : journal.isError ? (
        <StateFeedback type="error" message={toUserMessage(journal.error)} onRetry={() => journal.refetch()} />
      ) : journal.data === null ? (
        <StateFeedback type="empty" title="Journal en cours d'activation" message="Le serveur n'a pas encore reçu la mise à jour du journal de croissance." />
      ) : (journal.data ?? []).length === 0 ? (
        <StateFeedback
          type="empty"
          icon={<NotebookPen size={28} color={colors.primary} />}
          title="Votre journal est vide"
          message="Enregistrez les paroles reçues du compagnon pour suivre votre cheminement."
          actionTitle="Ouvrir le compagnon"
          onAction={() => setTab('companion')}
        />
      ) : (
        (journal.data ?? []).map((entry) => {
          const isOpen = openEntry === entry.id;
          return (
            <View key={entry.id} style={styles.entry}>
              <PressableScale
                onPress={() => setOpenEntry(isOpen ? null : entry.id)}
                style={styles.entryHead}
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                accessibilityLabel={`${entry.title ?? 'Méditation'}, ${formatDateTime(entry.created_at)}`}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.entryTitle} numberOfLines={2}>{entry.title ?? 'Méditation'}</Text>
                  <Text style={styles.entryMeta}>
                    {emotionLabel(entry.emotion)} · {formatDateTime(entry.created_at)}
                  </Text>
                </View>
                {isOpen ? <ChevronUp size={18} color={colors.textSecondary} /> : <ChevronDown size={18} color={colors.textSecondary} />}
              </PressableScale>
              {isOpen ? (
                <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
                  {entry.need ? <Text style={styles.need}>« {entry.need} »</Text> : null}
                  <CompanionResult content={journalEntryContent(entry)} />
                  <View style={styles.actions}>
                    <Button title="Partager" variant="outline" size="sm" icon={<Share2 size={15} color={colors.primary} />} onPress={() => onShare(journalEntryContent(entry))} />
                    <Button
                      title="Supprimer"
                      variant="ghost"
                      size="sm"
                      icon={<Trash2 size={15} color={colors.error} />}
                      onPress={async () => {
                        const ok = await confirmAction({ title: 'Supprimer cette entrée ?', confirmLabel: 'Supprimer', destructive: true });
                        if (ok) remove.submit(entry.id);
                      }}
                    />
                  </View>
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  question: { fontFamily: fonts.bold, fontSize: 16, color: colors.textPrimary },
  privacy: { ...typography.caption, lineHeight: 17 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, flexWrap: 'wrap' },
  entry: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  entryHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  entryTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  entryMeta: { ...typography.caption, marginTop: 2 },
  need: { ...typography.bodySecondary, fontStyle: 'italic' },
});
