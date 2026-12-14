import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, XCircle, User, Users, AlertCircle, CalendarDays, Sun, CalendarCheck } from '../../components/icons';
import { useAuth } from '../../hooks/useAuth';
import { useChurch } from '../../hooks/useChurch';
import { usePermissions } from '../../hooks/usePermissions';
import { qk, peopleRelatedKeys, useAppMutation } from '../../hooks/queries';
import { getFollowUps, completeFollowUp, cancelFollowUp, FollowUpWithPerson, personDisplayName, displayName } from '../../lib/supabaseData';
import { groupByDue } from '../../lib/followUpScheduling';
import { completeFollowUpSchema } from '../../lib/schemas';
import { FOLLOW_UP_ACTION_LABELS, FOLLOW_UP_STATE_LABELS, FOLLOW_UP_STATE_VARIANTS } from '../../lib/labels';
import { formatDateTime, relativeDay } from '../../lib/dates';
import { confirmAction } from '../../lib/confirm';
import { toUserMessage } from '../../lib/errors';
import { ScreenContainer } from '../../components/layout/ScreenContainer';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { StateFeedback } from '../../components/ui/StateFeedback';
import { FormSheet } from '../../components/ui/FormSheet';
import { DetailHeader, SegmentedControl, ChipGroup, SectionTitle, Avatar } from '../../components/ui/Controls';
import { AnimatedEntrance, PressableScale } from '../../components/motion';
import { colors, typography, spacing, fonts, iconStroke } from '../../lib/theme';
import { RequirePermission } from '../../components/layout/RequirePermission';

type Scope = 'mine' | 'all';
type StatusFilter = 'pending' | 'completed' | 'cancelled';

function FollowUpsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { activeChurch } = useChurch();
  const params = useLocalSearchParams<{ scope?: string }>();
  const { followUpsScope } = usePermissions();
  const churchId = activeChurch?.id;
  // Responsable : suivis de ses équipes ; admin / pasteur : toute l'église (RLS ec_follow_ups_select).
  const canSeeAll = followUpsScope === 'group' || followUpsScope === 'all';
  const teamLabel = followUpsScope === 'all' ? "Toute l'église" : 'Mes équipes';
  const [scope, setScope] = useState<Scope>(params.scope === 'all' && canSeeAll ? 'all' : 'mine');
  const [status, setStatus] = useState<StatusFilter>('pending');
  const [completing, setCompleting] = useState<FollowUpWithPerson | null>(null);

  const filters = { assignedTo: !canSeeAll || scope === 'mine' ? user?.id : undefined, status };
  const query = useQuery({
    queryKey: qk.followUps(churchId, filters),
    queryFn: () => getFollowUps(churchId, filters),
    enabled: Boolean(churchId && user),
  });

  const form = useForm<{ resultNotes: string }>({ resolver: zodResolver(completeFollowUpSchema), defaultValues: { resultNotes: '' } });

  const complete = useAppMutation({
    mutationFn: async (vars: { item: FollowUpWithPerson; resultNotes: string }) =>
      completeFollowUp({ churchId: churchId!, followUp: vars.item, resultNotes: vars.resultNotes }),
    successMessage: 'Suivi réalisé',
    invalidate: peopleRelatedKeys(churchId),
    onSuccess: () => {
      setCompleting(null);
      form.reset();
    },
  });

  const cancel = useAppMutation({
    mutationFn: async (id: string) => cancelFollowUp(churchId!, id),
    successMessage: 'Suivi annulé',
    invalidate: peopleRelatedKeys(churchId),
  });

  const items = query.data ?? [];
  const groups = useMemo(() => groupByDue(items), [items]);

  const renderItem = (f: FollowUpWithPerson, index: number) => {
    const overdue = f.status === 'pending' && new Date(f.scheduled_date).getTime() < Date.now();
    return (
      <AnimatedEntrance key={f.id} direction="up" distance={8} delay={Math.min(index, 8) * 35}>
        <View style={[styles.card, overdue && styles.cardOverdue]}>
          <PressableScale
            onPress={() => router.push(`/(app)/person/${f.person_id}`)}
            style={styles.cardMain}
            accessibilityRole="button"
            accessibilityLabel={`Ouvrir la fiche de ${personDisplayName(f.person)}`}
          >
            <Avatar name={personDisplayName(f.person)} size={48} ring={f.status === 'pending' ? (overdue ? true : 'seen') : 'space'} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.name} numberOfLines={1}>{personDisplayName(f.person)}</Text>
              <Text style={styles.meta}>
                {FOLLOW_UP_ACTION_LABELS[f.action_type]} · {formatDateTime(f.scheduled_date)}
              </Text>
              {scope === 'all' && f.assignee ? <Text style={styles.meta}>Responsable : {displayName(f.assignee)}</Text> : null}
              {f.result_notes ? <Text style={styles.notes} numberOfLines={2}>{f.result_notes}</Text> : null}
            </View>
            {f.status === 'pending' ? (
              <Badge label={relativeDay(f.scheduled_date)} variant={overdue ? 'error' : 'info'} />
            ) : (
              <Badge label={FOLLOW_UP_STATE_LABELS[f.status]} variant={FOLLOW_UP_STATE_VARIANTS[f.status]} />
            )}
          </PressableScale>
          {f.status === 'pending' && (f.assigned_to === user?.id || canSeeAll) && (
            <View style={styles.actions}>
              <Button
                title="Réalisé"
                size="sm"
                variant="primary"
                icon={<CheckCircle2 size={18} color={colors.textWhite} strokeWidth={iconStroke.regular} />}
                onPress={() => {
                  form.reset({ resultNotes: '' });
                  setCompleting(f);
                }}
                style={styles.action}
                disabled={cancel.isPending || complete.isPending}
              />
              <Button
                title="Annuler"
                size="sm"
                variant="outline"
                icon={<XCircle size={18} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
                onPress={async () => {
                  if (await confirmAction({ title: 'Annuler ce suivi ?', confirmLabel: 'Annuler le suivi', destructive: true })) cancel.submit(f.id);
                }}
                style={styles.action}
                disabled={cancel.isPending || complete.isPending}
              />
            </View>
          )}
        </View>
      </AnimatedEntrance>
    );
  };

  return (
    <ScreenContainer scrollable onRefresh={() => query.refetch()} refreshing={query.isRefetching}>
      <View style={styles.page}>
      <DetailHeader title="Suivis & accompagnement" subtitle="Des contacts consentis, au bon moment." />

      {canSeeAll && (
        <SegmentedControl
          segments={[
            { value: 'mine', label: 'Mes suivis', icon: (a) => <User size={18} color={a ? colors.textPrimary : colors.textSecondary} strokeWidth={a ? iconStroke.active : iconStroke.regular} /> },
            { value: 'all', label: teamLabel, icon: (a) => <Users size={18} color={a ? colors.textPrimary : colors.textSecondary} strokeWidth={a ? iconStroke.active : iconStroke.regular} /> },
          ]}
          value={scope}
          onChange={setScope}
          style={{ marginBottom: spacing.md }}
        />
      )}
      <ChipGroup
        options={[
          { value: 'pending', label: 'À faire' },
          { value: 'completed', label: 'Réalisés' },
          { value: 'cancelled', label: 'Annulés' },
        ]}
        value={status}
        onChange={setStatus}
        accessibilityLabel="Filtrer par état"
      />

      {query.isLoading ? (
        <StateFeedback type="loading" skeletonCount={4} style={{ paddingHorizontal: 0 }} />
      ) : query.isError ? (
        <StateFeedback type="error" message={toUserMessage(query.error)} onRetry={() => query.refetch()} />
      ) : items.length === 0 ? (
        <StateFeedback
          type="empty"
          icon={<CalendarCheck size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
          title={status === 'pending' ? 'Aucun suivi à faire' : 'Rien à afficher'}
          message={status === 'pending' ? 'Planifiez un suivi depuis la fiche d’une personne ayant donné son accord.' : undefined}
          actionTitle="Voir les personnes rencontrées"
          onAction={() => router.push('/(app)/(tabs)/people')}
        />
      ) : status === 'pending' ? (
        <>
          {groups.overdue.length > 0 && (
            <>
              <SectionTitle title={`En retard (${groups.overdue.length})`} action={<AlertCircle size={20} color={colors.error} strokeWidth={iconStroke.regular} />} />
              {groups.overdue.map(renderItem)}
            </>
          )}
          {groups.today.length > 0 && (
            <>
              <SectionTitle title={`Aujourd'hui (${groups.today.length})`} action={<Sun size={20} color={colors.goldDark} strokeWidth={iconStroke.regular} />} />
              {groups.today.map(renderItem)}
            </>
          )}
          {groups.upcoming.length > 0 && (
            <>
              <SectionTitle title={`À venir (${groups.upcoming.length})`} action={<CalendarDays size={20} color={colors.primary} strokeWidth={iconStroke.regular} />} />
              {groups.upcoming.map(renderItem)}
            </>
          )}
        </>
      ) : (
        <View style={{ marginTop: spacing.lg }}>{items.map(renderItem)}</View>
      )}
      </View>

      <FormSheet
        visible={Boolean(completing)}
        title="Suivi réalisé"
        subtitle={completing ? `${FOLLOW_UP_ACTION_LABELS[completing.action_type]} avec ${personDisplayName(completing.person)}` : undefined}
        onClose={() => setCompleting(null)}
        busy={complete.isPending}
        footer={
          <Button
            title="Valider"
            onPress={form.handleSubmit((d) => completing && complete.submit({ item: completing, resultNotes: d.resultNotes }))}
            loading={complete.isPending}
            fullWidth
          />
        }
      >
        <Controller
          control={form.control}
          name="resultNotes"
          render={({ field: { value, onChange, onBlur } }) => (
            <Input
              label="Résultat factuel *"
              placeholder="Ex : appel effectué, souhaite recevoir une Bible"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              multiline
              error={form.formState.errors.resultNotes?.message}
            />
          )}
        />
      </FormSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingBottom: spacing.xxl },
  card: {
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  cardOverdue: {},
  cardMain: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 },
  name: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  meta: { ...typography.bodySecondary, marginTop: 2 },
  notes: { ...typography.bodySecondary, marginTop: 4, fontStyle: 'italic' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  action: { flexGrow: 1, flexBasis: 138 },
});

export default function GuardedFollowUpsScreen() {
  const { activeChurch } = useChurch();
  const { user } = useAuth();
  return (
    <RequirePermission perm="followups.view_own">
      <FollowUpsScreen key={`${user?.id}:${activeChurch?.id}`} />
    </RequirePermission>
  );
}
