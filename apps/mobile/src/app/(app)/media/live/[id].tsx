import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, Linking, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Radio, Send, Share2, ExternalLink, MessageCircleOff, Trash2, Calendar, Users } from '../../../../components/icons';
import { useAuth } from '../../../../hooks/useAuth';
import { useChurch } from '../../../../hooks/useChurch';
import { usePermissions } from '../../../../hooks/usePermissions';
import { qk, useAppMutation } from '../../../../hooks/queries';
import { getLiveStream, getChatMessages, sendChatMessage, deleteChatMessage } from '../../../../lib/mediaData';
import { chatMessageSchema } from '../../../../lib/schemas';
import { formatDateTime, toTimeInput } from '../../../../lib/dates';
import { shareText } from '../../../../lib/share';
import { toUserMessage } from '../../../../lib/errors';
import { ScreenContainer } from '../../../../components/layout/ScreenContainer';
import { StateFeedback } from '../../../../components/ui/StateFeedback';
import { Button } from '../../../../components/ui/Button';
import { Input } from '../../../../components/ui/Input';
import { Badge } from '../../../../components/ui/Badge';
import { useToast } from '../../../../components/ui/Toast';
import { DetailHeader, SectionTitle } from '../../../../components/ui/Controls';
import { PressableScale, SkeletonList } from '../../../../components/motion';
import { GradientAvatar, GradientFill, GradientRing } from '../../../../components/visuals/Gradient';
import { colors, typography, spacing, borderRadius, fonts, iconStroke } from '../../../../lib/theme';
import { RequirePermission } from '../../../../components/layout/RequirePermission';

function LiveStreamPlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const { user, profile } = useAuth();
  const { activeChurch } = useChurch();
  const { can } = usePermissions();
  const churchId = activeChurch?.id;
  const scrollRef = useRef<ScrollView>(null);

  const stream = useQuery({
    queryKey: qk.liveStream(churchId, id),
    queryFn: () => getLiveStream(churchId!, id!),
    enabled: Boolean(churchId && id),
  });

  const chatEnabled = Boolean(stream.data?.is_chat_enabled);
  const chat = useQuery({
    queryKey: qk.chat(churchId, id),
    queryFn: () => getChatMessages(churchId!, id!),
    enabled: Boolean(churchId && id) && chatEnabled,
    refetchInterval: stream.data?.status === 'live' ? 5000 : false,
  });

  const form = useForm<{ message: string }>({
    resolver: zodResolver(chatMessageSchema),
    defaultValues: { message: '' },
  });

  const send = useAppMutation({
    mutationFn: async (message: string) =>
      sendChatMessage({
        churchId: churchId!,
        streamId: id!,
        userId: user!.id,
        userName: profile?.full_name || user?.user_metadata?.full_name || 'Membre',
        message,
      }),
    invalidate: [qk.chat(churchId, id)],
    onSuccess: () => form.reset({ message: '' }),
  });

  const deleteMsg = useAppMutation({
    mutationFn: async (messageId: string) => deleteChatMessage(churchId!, messageId),
    invalidate: [qk.chat(churchId, id)],
    onSuccess: () => toast.success('Message supprimé'),
  });

  useEffect(() => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  }, [chat.data?.length]);

  const s = stream.data;
  // Modération du chat : administrateurs / pasteurs uniquement (RLS live_chat_moderation).
  const canModerate = can('media.moderate_chat');

  const handleModerateMessage = (messageId: string, authorName: string) => {
    Alert.alert(
      'Modération du message',
      `Supprimer le message de ${authorName} ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Supprimer', style: 'destructive', onPress: () => deleteMsg.submit(messageId) },
      ]
    );
  };

  return (
    <ScreenContainer>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <DetailHeader
          title={s?.title ?? 'Direct'}
          subtitle={s ? formatDateTime(s.scheduled_start) : undefined}
          fallbackHref="/(app)/media/schedule"
        />
        {stream.isLoading ? (
          <SkeletonList count={2} itemHeight={120} />
        ) : stream.isError || !s ? (
          <StateFeedback
            type="error"
            message={stream.isError ? toUserMessage(stream.error) : 'Direct introuvable.'}
            onRetry={() => stream.refetch()}
          />
        ) : (
          <>
            <View style={styles.player}>
              <GradientFill colors="night" radius={20} />
              <GradientRing
                size={84}
                thickness={3}
                gap={3}
                colors={s.status === 'live' ? ['#E1306C', '#F08A3C', '#E1306C'] : 'seen'}
              >
                <GradientAvatar
                  name={s.title}
                  size={72}
                  palette={s.status === 'live' ? ['#E1306C', '#8B3FD1'] : ['#14213D', '#2563EB']}
                  icon={<Radio size={30} color="#FFFFFF" strokeWidth={1.9} />}
                />
              </GradientRing>
              <Text style={styles.playerTitle} numberOfLines={3}>{s.title}</Text>
              
              <View style={styles.badgeRow}>
                <Badge
                  label={s.status === 'live' ? 'EN DIRECT' : s.status === 'upcoming' ? 'À VENIR' : 'TERMINÉ'}
                  variant={s.status === 'live' ? 'error' : s.status === 'upcoming' ? 'gold' : 'default'}
                  pulse={s.status === 'live'}
                />
                {s.status === 'live' && (
                  <View style={styles.viewerBadge}>
                    <Users size={14} color="#FFFFFF" strokeWidth={iconStroke.regular} />
                    <Text style={styles.viewerText}>{s.viewer_count ? `${s.viewer_count} connectés` : 'En direct'}</Text>
                  </View>
                )}
              </View>

              {/* Statut du flux en direct conforme aux règles de vérité */}
              {s.status === 'live' ? (
                <Text style={styles.streamActiveStatus}>Flux vidéo actif • Diffusion en direct</Text>
              ) : s.status === 'upcoming' ? (
                <View style={styles.scheduledInfo}>
                  <Calendar size={16} color="rgba(255,255,255,0.8)" strokeWidth={iconStroke.regular} />
                  <Text style={styles.scheduledText}>
                    Début prévu le {formatDateTime(s.scheduled_start)} (le flux démarrera dès l'antenne)
                  </Text>
                </View>
              ) : (
                <Text style={styles.desc}>Le culte est terminé. L'enregistrement sera disponible dans la bibliothèque.</Text>
              )}

              {s.description ? <Text style={styles.desc}>{s.description}</Text> : null}

              <View style={styles.actions}>
                {s.status === 'live' && s.stream_url ? (
                  <Button
                    title="Ouvrir le flux vidéo"
                    icon={<ExternalLink size={18} color={colors.textWhite} strokeWidth={iconStroke.regular} />}
                    onPress={() => Linking.openURL(s.stream_url!).catch(() => toast.error('Flux indisponible'))}
                  />
                ) : s.status === 'upcoming' ? (
                  <Button
                    title="En attente du direct"
                    variant="outline"
                    disabled
                    onPress={() => {}}
                  />
                ) : null}
                <Button
                  title="Partager"
                  variant={s.status === 'live' && s.stream_url ? 'outline' : 'primary'}
                  icon={<Share2 size={18} color={s.status === 'live' && s.stream_url ? colors.textPrimary : colors.textWhite} strokeWidth={iconStroke.regular} />}
                  onPress={async () => {
                    const r = await shareText(`${s.title} — ${formatDateTime(s.scheduled_start)}${s.stream_url ? `\n${s.stream_url}` : ''}`, s.title);
                    if (r === 'copied') toast.success('Lien copié');
                  }}
                />
              </View>
            </View>

            <SectionTitle title="Discussion en direct" />
            {!chatEnabled ? (
              <View style={styles.inline}>
                <MessageCircleOff size={20} color={colors.textSecondary} strokeWidth={iconStroke.regular} />
                <Text style={styles.muted}>La discussion est désactivée pour ce culte.</Text>
              </View>
            ) : (
              <>
                <ScrollView ref={scrollRef} style={styles.chat} contentContainerStyle={{ padding: spacing.md }}>
                  {chat.isLoading ? (
                    <SkeletonList count={3} itemHeight={40} />
                  ) : (chat.data ?? []).length === 0 ? (
                    <Text style={styles.muted}>Soyez le premier à saluer l'assemblée.</Text>
                  ) : (
                    chat.data!.map((m) => {
                      const isMine = m.user_id === user?.id;
                      const hasModRight = isMine || canModerate;
                      return (
                        <View key={m.id} style={[styles.msgRow, isMine && styles.msgRowMine]}>
                          <View style={[styles.msg, isMine && styles.msgMine]}>
                            <View style={styles.msgHeader}>
                              <Text style={[styles.msgAuthor, isMine && { color: 'rgba(255,255,255,0.85)' }]}>
                                {m.user_name} · {toTimeInput(new Date(m.created_at))}
                              </Text>
                              {hasModRight && (
                                <PressableScale
                                  onPress={() => handleModerateMessage(m.id, m.user_name)}
                                  scaleTo={0.85}
                                  accessibilityLabel="Supprimer ce message"
                                  accessibilityRole="button"
                                  hitSlop={8}
                                >
                                  <Trash2 size={13} color={isMine ? 'rgba(255,255,255,0.7)' : colors.textMuted} strokeWidth={iconStroke.regular} />
                                </PressableScale>
                              )}
                            </View>
                            <Text style={[styles.msgText, isMine && { color: colors.textWhite }]}>{m.message}</Text>
                          </View>
                        </View>
                      );
                    })
                  )}
                </ScrollView>
                <View style={styles.inputRow}>
                  <Controller
                    control={form.control}
                    name="message"
                    render={({ field: { value, onChange, onBlur } }) => (
                      <Input
                        placeholder="Votre message d'encouragement…"
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        error={form.formState.errors.message?.message}
                        containerStyle={{ flex: 1 }}
                        accessibilityLabel="Message de discussion"
                      />
                    )}
                  />
                  <PressableScale
                    onPress={form.handleSubmit((d) => send.submit(d.message))}
                    disabled={send.isPending}
                    scaleTo={0.9}
                    style={[styles.sendBtn, send.isPending && { opacity: 0.55 }]}
                    accessibilityRole="button"
                    accessibilityLabel="Envoyer le message"
                    accessibilityState={{ busy: send.isPending, disabled: send.isPending }}
                  >
                    <Send size={20} color={colors.textWhite} strokeWidth={iconStroke.active} />
                  </PressableScale>
                </View>
              </>
            )}
          </>
        )}
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  player: { borderRadius: 20, overflow: 'hidden', padding: spacing.xl, alignItems: 'center', gap: spacing.md },
  playerTitle: { fontFamily: fonts.extraBold, fontSize: 18, color: '#FFFFFF', textAlign: 'center' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  viewerBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  viewerText: { fontFamily: fonts.bold, fontSize: 11, color: '#FFFFFF' },
  streamActiveStatus: { fontFamily: fonts.semiBold, fontSize: 12, color: '#4ADE80', textAlign: 'center' },
  scheduledInfo: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: borderRadius.md },
  scheduledText: { fontFamily: fonts.medium, fontSize: 12, color: 'rgba(255,255,255,0.9)' },
  desc: { ...typography.bodySecondary, color: 'rgba(255,255,255,0.8)', textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  muted: { ...typography.bodySecondary },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chat: { flex: 1, minHeight: 200, backgroundColor: colors.canvas, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.separator },
  msgRow: { flexDirection: 'row', marginBottom: spacing.sm, justifyContent: 'flex-start' },
  msgRowMine: { justifyContent: 'flex-end' },
  msg: { backgroundColor: colors.inputFill, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8, maxWidth: '85%' },
  msgMine: { backgroundColor: colors.primary },
  msgHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginBottom: 2 },
  msgAuthor: { fontFamily: fonts.bold, fontSize: 12, color: colors.textSecondary },
  msgText: { ...typography.body, fontSize: 15 },
  inputRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', marginTop: spacing.sm, paddingBottom: spacing.md },
  sendBtn: { width: 50, height: 50, borderRadius: 25, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});

export default function GuardedLiveStreamPlayerScreen() {
  return (
    <RequirePermission perm="media.view">
      <LiveStreamPlayerScreen />
    </RequirePermission>
  );
}
