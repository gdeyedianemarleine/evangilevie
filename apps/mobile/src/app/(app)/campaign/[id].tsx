import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  MapPin,
  Clock,
  Target,
  UserPlus,
  ClipboardList,
  Copy,
  CheckSquare,
  Square,
  Users,
  LogIn,
  LogOut,
  ThumbsUp,
  RotateCcw,
  Send,
  Megaphone,
  FileText,
} from '../../../components/icons';
import { useAuth } from '../../../hooks/useAuth';
import { useChurch } from '../../../hooks/useChurch';
import { usePermissions } from '../../../hooks/usePermissions';
import { qk, useAppMutation } from '../../../hooks/queries';
import {
  getCampaign,
  getCampaignParticipants,
  getCampaignReports,
  createCampaignReport,
  updateReportStatus,
  updateCampaignStatus,
  joinCampaign,
  leaveCampaign,
  setParticipantAttendance,
  countPeopleForCampaign,
  nextCampaignStatuses,
  createCampaign,
  displayName,
} from '../../../lib/supabaseData';
import { reportSchema, ReportFormData } from '../../../lib/schemas';
import { formatDate, formatDateTime, relativeDay, addDays } from '../../../lib/dates';
import {
  CAMPAIGN_STATUS_LABELS,
  CAMPAIGN_STATUS_VARIANTS,
  REPORT_STATUS_LABELS,
  REPORT_STATUS_VARIANTS,
  activityTypeLabel,
} from '../../../lib/labels';
import { confirmAction } from '../../../lib/confirm';
import { toUserMessage } from '../../../lib/errors';
import { CampaignStatus, CampaignReport } from '../../../types/database.types';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Badge } from '../../../components/ui/Badge';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { FormSheet } from '../../../components/ui/FormSheet';
import { DetailHeader, Avatar } from '../../../components/ui/Controls';
import { IconButton } from '../../../components/ui/IconButton';
import { ListRow } from '../../../components/feed/FeedCard';
import { ProfileHero, ContentTabs, SoftCard } from '../../../components/feed/ProfileHero';
import { GradientAvatar, GradientFill, GradientRing } from '../../../components/visuals/Gradient';
import { PressableScale } from '../../../components/motion';
import { colors, typography, spacing, fonts, iconStroke } from '../../../lib/theme';
import { RequirePermission } from '../../../components/layout/RequirePermission';

const STATUS_ACTION_LABELS: Record<CampaignStatus, string> = {
  draft: 'Repasser en brouillon',
  scheduled: 'Planifier',
  in_progress: 'Démarrer la sortie',
  completed: 'Clôturer (terminée)',
  cancelled: 'Annuler la campagne',
};

function CampaignDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { activeChurch } = useChurch();
  const { can, canCreateCampaign } = usePermissions();
  // Admin / pasteur : toutes les campagnes ; sinon seulement celles dont on est responsable (RLS ec_campaigns_update).
  const isAdmin = can('campaigns.manage_all');
  const canReport = can('campaigns.report');
  const canReview = can('campaigns.review');
  const churchId = activeChurch?.id;
  const [reportOpen, setReportOpen] = useState(false);
  const [tab, setTab] = useState<'participants' | 'reports'>('participants');

  const campaignQuery = useQuery({ queryKey: qk.campaign(churchId, id), queryFn: () => getCampaign(churchId!, id!), enabled: Boolean(churchId && id) });
  const participantsQuery = useQuery({ queryKey: qk.participants(churchId, id), queryFn: () => getCampaignParticipants(churchId!, id!), enabled: Boolean(churchId && id) });
  const reportsQuery = useQuery({ queryKey: qk.reports(churchId, id), queryFn: () => getCampaignReports(churchId!, id!), enabled: Boolean(churchId && id) });
  const peopleCount = useQuery({ queryKey: qk.campaignPeople(churchId, id), queryFn: () => countPeopleForCampaign(churchId!, id!), enabled: Boolean(churchId && id) });

  const campaign = campaignQuery.data;
  const participants = participantsQuery.data ?? [];
  const reports = reportsQuery.data ?? [];
  const canManage = Boolean(campaign && user && (isAdmin || campaign.leader_id === user.id));
  const me = participants.find((p) => p.user_id === user?.id);
  const goal = Number((campaign?.target_goals as any)?.encounters) || 0;
  const reportedEncounters = reports.filter((r) => r.status !== 'draft').reduce((sum, r) => sum + (r.encounters_count || 0), 0);
  const achieved = Math.max(peopleCount.data ?? 0, reportedEncounters);
  const progress = goal ? Math.min(100, Math.round((achieved / goal) * 100)) : 0;

  const invalidateAll = [qk.campaign(churchId, id), qk.participants(churchId, id), qk.reports(churchId, id), qk.campaigns(churchId), ['church-stats', churchId]];

  const form = useForm<ReportFormData>({
    resolver: zodResolver(reportSchema),
    defaultValues: { participantsCount: '', encountersCount: '', summary: '', challenges: '', needsForNext: '', status: 'submitted' },
  });

  const statusMutation = useAppMutation({
    mutationFn: async (status: CampaignStatus) => updateCampaignStatus(churchId!, id!, status),
    successMessage: (c) => `Statut : ${CAMPAIGN_STATUS_LABELS[c.status]}`,
    invalidate: invalidateAll,
  });
  const joinMutation = useAppMutation({
    mutationFn: async () => joinCampaign(churchId!, id!, user!.id),
    successMessage: 'Inscription enregistrée',
    invalidate: invalidateAll,
  });
  const leaveMutation = useAppMutation({
    mutationFn: async (participantId: string) => leaveCampaign(churchId!, participantId),
    successMessage: 'Désinscription enregistrée',
    invalidate: invalidateAll,
  });
  const attendanceMutation = useAppMutation({
    mutationFn: async (vars: { id: string; attended: boolean }) => setParticipantAttendance(churchId!, vars.id, vars.attended),
    invalidate: [qk.participants(churchId, id)],
  });
  const reportMutation = useAppMutation({
    permission: 'campaigns.report',
    mutationFn: async (data: ReportFormData) =>
      createCampaignReport({
        churchId: churchId!,
        campaignId: id!,
        userId: user!.id,
        participantsCount: Number(data.participantsCount),
        encountersCount: Number(data.encountersCount),
        summary: data.summary,
        challenges: data.challenges,
        needsForNext: data.needsForNext,
        status: data.status,
      }),
    successMessage: (r) => (r.status === 'draft' ? 'Brouillon enregistré' : 'Compte rendu soumis'),
    invalidate: invalidateAll,
    onSuccess: () => {
      setReportOpen(false);
      form.reset();
    },
  });
  const reportStatusMutation = useAppMutation({
    permission: 'campaigns.review',
    mutationFn: async (vars: { report: CampaignReport; status: CampaignReport['status'] }) => updateReportStatus(churchId!, vars.report.id, vars.status),
    successMessage: (_d, vars) => `Rapport : ${REPORT_STATUS_LABELS[vars.status]}`,
    invalidate: [qk.reports(churchId, id)],
  });
  const duplicateMutation = useAppMutation({
    permission: 'campaigns.create',
    mutationFn: async () =>
      createCampaign({
        churchId: churchId!,
        userId: user!.id,
        title: `${campaign!.title} (copie)`,
        description: campaign!.description ?? undefined,
        location: campaign!.location ?? undefined,
        activityType: campaign!.activity_type,
        startDate: addDays(new Date(campaign!.start_date), 7).toISOString(),
        status: 'draft',
        targetEncounters: goal || null,
      }),
    successMessage: 'Campagne dupliquée en brouillon',
    invalidate: [qk.campaigns(churchId)],
    onSuccess: (c) => router.replace(`/(app)/campaign/${c.id}`),
  });

  const attendedCount = useMemo(() => participants.filter((p) => p.attended).length, [participants]);

  if (campaignQuery.isLoading) {
    return (
      <ScreenContainer>
        <DetailHeader title="Campagne" fallbackHref="/(app)/(tabs)/campaigns" />
        <StateFeedback type="loading" skeletonCount={4} />
      </ScreenContainer>
    );
  }
  if (campaignQuery.isError || !campaign) {
    return (
      <ScreenContainer>
        <DetailHeader title="Campagne introuvable" fallbackHref="/(app)/(tabs)/campaigns" />
        <StateFeedback
          type="error"
          message={campaignQuery.isError ? toUserMessage(campaignQuery.error) : "Cette campagne n'existe pas ou n'appartient pas à votre église."}
          onRetry={() => campaignQuery.refetch()}
        />
      </ScreenContainer>
    );
  }

  const isOpen = campaign.status !== 'cancelled' && campaign.status !== 'completed';
  const ic = (Comp: typeof Clock, color: string = colors.textSecondary, size = 20) => <Comp size={size} color={color} strokeWidth={iconStroke.regular} />;
  const statusActions = canManage ? nextCampaignStatuses(campaign.status) : [];

  return (
    <ScreenContainer
      scrollable
      onRefresh={() => {
        campaignQuery.refetch();
        participantsQuery.refetch();
        reportsQuery.refetch();
        peopleCount.refetch();
      }}
      refreshing={campaignQuery.isRefetching}
    >
      <View style={styles.page}>
        <DetailHeader
          title={campaign.title}
          fallbackHref="/(app)/(tabs)/campaigns"
          right={
            canCreateCampaign ? (
              <IconButton
                icon={<Copy size={22} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
                onPress={() => duplicateMutation.submit()}
                disabled={duplicateMutation.isPending}
                accessibilityLabel="Dupliquer la campagne en brouillon"
              />
            ) : undefined
          }
        />

        <ProfileHero
          avatar={
            <GradientRing size={92} thickness={3} gap={3} colors={isOpen ? 'story' : 'seen'}>
              <GradientAvatar name={campaign.title} size={80} palette={['#D4A84F', '#F08A3C']} icon={<Megaphone size={32} color="#FFFFFF" strokeWidth={1.9} />} />
            </GradientRing>
          }
          title={campaign.title}
          subtitle={`${activityTypeLabel(campaign.activity_type)} · ${relativeDay(campaign.start_date)}`}
          description={campaign.description}
          loadingCounters={participantsQuery.isLoading}
          counters={[
            { key: 'participants', label: 'Inscrits', value: participants.length, onPress: () => setTab('participants') },
            { key: 'present', label: 'Présents', value: attendedCount, onPress: () => setTab('participants') },
            { key: 'encounters', label: 'Rencontres', value: achieved, onPress: () => router.push(`/(app)/(tabs)/people?campaign=${campaign.id}`) },
          ]}
          badges={<Badge label={CAMPAIGN_STATUS_LABELS[campaign.status]} variant={CAMPAIGN_STATUS_VARIANTS[campaign.status]} pulse={campaign.status === 'in_progress'} />}
          actions={
            <>
              {isOpen && user ? (
                me ? (
                  <Button title="Me retirer" size="sm" variant="outline" icon={ic(LogOut, colors.textPrimary, 18)} onPress={() => leaveMutation.submit(me.id)} loading={leaveMutation.isPending} style={styles.actionBtn} />
                ) : (
                  <Button title="Je participe" size="sm" icon={<LogIn size={18} color={colors.textWhite} strokeWidth={iconStroke.regular} />} onPress={() => joinMutation.submit()} loading={joinMutation.isPending} style={styles.actionBtn} />
                )
              ) : null}
              {canReport && <Button title="Compte rendu" size="sm" variant="outline" icon={ic(ClipboardList, colors.textPrimary, 18)} onPress={() => setReportOpen(true)} style={styles.actionBtn} />}
            </>
          }
        />

        <View style={styles.infoList}>
          <View style={styles.infoLine}>
            {ic(Clock)}
            <Text style={styles.infoText}>{`${formatDateTime(campaign.start_date)}${campaign.end_date ? ` → ${formatDate(campaign.end_date)}` : ''}`}</Text>
          </View>
          <View style={styles.infoLine}>
            {ic(MapPin)}
            <Text style={styles.infoText}>{campaign.location || 'Lieu non précisé'}</Text>
          </View>
        </View>

        {isOpen && can('people.create') ? (
          <Button
            title="Enregistrer une rencontre"
            icon={<UserPlus size={20} color={colors.textWhite} strokeWidth={iconStroke.regular} />}
            onPress={() => router.push(`/(app)/(tabs)/people?new=1&campaign=${campaign.id}`)}
            fullWidth
            style={{ marginTop: spacing.md }}
          />
        ) : null}

        {goal > 0 && (
          <SoftCard>
            <View style={styles.rowBetween}>
              <View style={styles.inline}>
                {ic(Target, colors.primary)}
                <Text style={styles.goalTitle}>Objectif : {goal} rencontres</Text>
              </View>
              <Text style={styles.goalValue}>{progress} %</Text>
            </View>
            <View style={styles.track} accessible accessibilityLabel={`Objectif atteint à ${progress} pour cent`}>
              <View style={[styles.fill, { width: `${progress}%` }]}>
                <GradientFill colors="sunrise" direction="horizontal" radius={5} />
              </View>
            </View>
            <Text style={styles.muted}>{achieved} rencontre(s) enregistrée(s) ou rapportée(s)</Text>
          </SoftCard>
        )}

        {statusActions.length > 0 && (
          <View style={styles.statusRow}>
            {statusActions.map((s) => (
              <Button
                key={s}
                title={STATUS_ACTION_LABELS[s]}
                size="sm"
                variant={s === 'cancelled' ? 'ghost' : s === 'draft' ? 'outline' : 'secondary'}
                textStyle={s === 'cancelled' ? { color: colors.error } : undefined}
                disabled={statusMutation.isPending}
                style={styles.actionBtn}
                onPress={async () => {
                  const ok =
                    s === 'cancelled' || s === 'completed'
                      ? await confirmAction({ title: `${STATUS_ACTION_LABELS[s]} ?`, confirmLabel: 'Confirmer', destructive: s === 'cancelled' })
                      : true;
                  if (ok) statusMutation.submit(s);
                }}
              />
            ))}
          </View>
        )}

        <ContentTabs
          tabs={[
            { key: 'participants', label: 'Participants', Icon: Users, count: participants.length },
            { key: 'reports', label: 'Comptes rendus', Icon: FileText, count: reports.length },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'participants' ? (
          participantsQuery.isLoading ? (
            <StateFeedback type="loading" skeletonCount={3} />
          ) : participantsQuery.isError ? (
            <StateFeedback type="error" message={toUserMessage(participantsQuery.error)} onRetry={() => participantsQuery.refetch()} />
          ) : participants.length === 0 ? (
            <StateFeedback
              type="empty"
              icon={<Users size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
              title="Aucun participant"
              message="Les membres inscrits à cette sortie apparaîtront ici."
              actionTitle={isOpen && user && !me ? 'Je participe' : undefined}
              onAction={isOpen && user && !me ? () => joinMutation.submit() : undefined}
            />
          ) : (
            participants.map((p) => (
              <ListRow
                key={p.id}
                divider
                leading={<Avatar name={displayName(p.profile)} size={44} ring={p.attended ? true : 'space'} />}
                title={displayName(p.profile)}
                subtitle={p.attended ? 'Présent' : 'Inscrit'}
                trailing={
                  canManage ? (
                    <PressableScale
                      onPress={() => attendanceMutation.submit({ id: p.id, attended: !p.attended })}
                      scaleTo={0.94}
                      style={[styles.presenceBtn, p.attended && styles.presenceBtnOn]}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: Boolean(p.attended) }}
                      accessibilityLabel={`Présence de ${displayName(p.profile)}`}
                    >
                      {p.attended ? <CheckSquare size={18} color={colors.textWhite} strokeWidth={iconStroke.active} /> : <Square size={18} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
                      <Text style={[styles.presenceText, p.attended && { color: colors.textWhite }]}>Présent</Text>
                    </PressableScale>
                  ) : p.attended ? (
                    <Badge label="Présent" variant="success" />
                  ) : null
                }
              />
            ))
          )
        ) : reportsQuery.isLoading ? (
          <StateFeedback type="loading" skeletonCount={2} />
        ) : reportsQuery.isError ? (
          <StateFeedback type="error" message={toUserMessage(reportsQuery.error)} onRetry={() => reportsQuery.refetch()} />
        ) : reports.length === 0 ? (
          <StateFeedback
            type="empty"
            icon={<FileText size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
            title="Aucun compte rendu"
            message="Après la sortie, consignez les données organisationnelles (sans informations personnelles des personnes rencontrées)."
            actionTitle={canReport ? 'Rédiger un compte rendu' : undefined}
            onAction={canReport ? () => setReportOpen(true) : undefined}
          />
        ) : (
          reports.map((r) => (
            <SoftCard key={r.id}>
              <View style={styles.rowBetween}>
                <Text style={[styles.rowTitle, { flex: 1 }]}>{formatDate(r.report_date)} · {displayName(r.author)}</Text>
                <Badge label={REPORT_STATUS_LABELS[r.status]} variant={REPORT_STATUS_VARIANTS[r.status]} />
              </View>
              <View style={styles.reportStats}>
                <View style={styles.reportStat}>
                  <Text style={styles.reportStatValue}>{r.participants_count}</Text>
                  <Text style={styles.reportStatLabel}>participants</Text>
                </View>
                <View style={styles.reportStat}>
                  <Text style={styles.reportStatValue}>{r.encounters_count}</Text>
                  <Text style={styles.reportStatLabel}>rencontres</Text>
                </View>
              </View>
              <Text style={styles.desc}>{r.summary}</Text>
              {r.challenges ? <Text style={styles.muted}>Difficultés : {r.challenges}</Text> : null}
              {r.needs_for_next ? <Text style={styles.muted}>Besoins : {r.needs_for_next}</Text> : null}
              {r.review_comment ? <Text style={[styles.muted, { color: colors.warning }]}>Retour de l'administrateur : {r.review_comment}</Text> : null}
              <View style={styles.actionsRow}>
                {r.status === 'draft' && r.submitted_by === user?.id ? (
                  <Button title="Soumettre" size="sm" icon={<Send size={16} color={colors.textWhite} strokeWidth={iconStroke.regular} />} onPress={() => reportStatusMutation.submit({ report: r, status: 'submitted' })} disabled={reportStatusMutation.isPending} />
                ) : null}
                {(r.status === 'rejected' || r.status === 'returned') && r.submitted_by === user?.id ? (
                  <Button title="Soumettre à nouveau" size="sm" icon={<Send size={16} color={colors.textWhite} strokeWidth={iconStroke.regular} />} onPress={() => reportStatusMutation.submit({ report: r, status: 'submitted' })} disabled={reportStatusMutation.isPending} />
                ) : null}
                {canReview && r.status === 'submitted' ? (
                  <>
                    <Button title="Valider" size="sm" icon={<ThumbsUp size={16} color={colors.textWhite} strokeWidth={iconStroke.regular} />} onPress={() => reportStatusMutation.submit({ report: r, status: 'approved' })} disabled={reportStatusMutation.isPending} />
                    <Button title="À corriger" size="sm" variant="outline" icon={<RotateCcw size={16} color={colors.textPrimary} strokeWidth={iconStroke.regular} />} onPress={() => reportStatusMutation.submit({ report: r, status: 'returned' })} disabled={reportStatusMutation.isPending} />
                  </>
                ) : null}
              </View>
            </SoftCard>
          ))
        )}
      </View>

      <FormSheet
        visible={canReport && reportOpen}
        title="Compte rendu d'activité"
        subtitle="Données organisationnelles uniquement."
        onClose={() => setReportOpen(false)}
        busy={reportMutation.isPending}
        footer={
          <>
            <Button title="Brouillon" variant="outline" style={{ flex: 1 }} disabled={reportMutation.isPending} onPress={form.handleSubmit((d) => reportMutation.submit({ ...d, status: 'draft' }))} />
            <Button title="Soumettre" style={{ flex: 1 }} loading={reportMutation.isPending} onPress={form.handleSubmit((d) => reportMutation.submit({ ...d, status: 'submitted' }))} />
          </>
        }
      >
        <View style={styles.row2}>
          <Controller control={form.control} name="participantsCount" render={({ field: { value, onChange, onBlur } }) => (
            <Input label="Participants *" keyboardType="number-pad" value={value} onChangeText={onChange} onBlur={onBlur} error={form.formState.errors.participantsCount?.message} containerStyle={styles.row2Item} />
          )} />
          <Controller control={form.control} name="encountersCount" render={({ field: { value, onChange, onBlur } }) => (
            <Input label="Rencontres *" keyboardType="number-pad" value={value} onChangeText={onChange} onBlur={onBlur} error={form.formState.errors.encountersCount?.message} containerStyle={styles.row2Item} />
          )} />
        </View>
        <Controller control={form.control} name="summary" render={({ field: { value, onChange, onBlur } }) => (
          <Input label="Activités réalisées *" multiline numberOfLines={4} value={value} onChangeText={onChange} onBlur={onBlur} error={form.formState.errors.summary?.message} />
        )} />
        <Controller control={form.control} name="challenges" render={({ field: { value, onChange, onBlur } }) => (
          <Input label="Difficultés rencontrées" multiline value={value ?? ''} onChangeText={onChange} onBlur={onBlur} error={form.formState.errors.challenges?.message} />
        )} />
        <Controller control={form.control} name="needsForNext" render={({ field: { value, onChange, onBlur } }) => (
          <Input label="Besoins pour la prochaine activité" multiline value={value ?? ''} onChangeText={onChange} onBlur={onBlur} error={form.formState.errors.needsForNext?.message} />
        )} />
      </FormSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingBottom: spacing.xxl },
  actionBtn: { flexGrow: 1, flexBasis: 120 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  infoList: { marginTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
  infoLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  infoText: { ...typography.body, fontSize: 15, flex: 1 },
  desc: { ...typography.body, fontSize: 14, marginTop: spacing.md },
  muted: { ...typography.bodySecondary, marginTop: 4 },
  goalTitle: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.textPrimary, flexShrink: 1 },
  goalValue: { fontFamily: fonts.extraBold, fontSize: 15, color: colors.textPrimary },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.inputFill, marginTop: spacing.sm, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, overflow: 'hidden' },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  rowTitle: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.textPrimary },
  presenceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.inputFill,
  },
  presenceBtnOn: { backgroundColor: colors.success },
  presenceText: { fontFamily: fonts.semiBold, fontSize: 13, color: colors.textPrimary },
  reportStats: { flexDirection: 'row', gap: spacing.xl, marginTop: spacing.md },
  reportStat: { alignItems: 'flex-start' },
  reportStatValue: { fontFamily: fonts.extraBold, fontSize: 18, color: colors.textPrimary },
  reportStatLabel: { ...typography.bodySecondary },
  row2: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  row2Item: { flexGrow: 1, flexBasis: 130 },
});

export default function GuardedCampaignDetailScreen() {
  return (
    <RequirePermission perm="campaigns.view">
      <CampaignDetailScreen />
    </RequirePermission>
  );
}
