import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Pencil, UserPlus, UserMinus, Archive, ArchiveRestore, MapPin, Crown, Calendar, LogIn, LogOut, Users } from '../../../components/icons';
import { useAuth } from '../../../hooks/useAuth';
import { useChurch } from '../../../hooks/useChurch';
import { usePermissions } from '../../../hooks/usePermissions';
import { qk, useAppMutation } from '../../../hooks/queries';
import {
  getGroup,
  getGroupMembers,
  getActiveMembers,
  updateEvangelismGroup,
  addGroupMember,
  removeGroupMember,
  displayName,
} from '../../../lib/supabaseData';
import { groupSchema, GroupFormData } from '../../../lib/schemas';
import { formatDate } from '../../../lib/dates';
import { confirmAction } from '../../../lib/confirm';
import { toUserMessage } from '../../../lib/errors';
import { getRoleLabel } from '../../../lib/permissions';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Badge } from '../../../components/ui/Badge';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { FormSheet } from '../../../components/ui/FormSheet';
import { DetailHeader, Avatar, SearchBar } from '../../../components/ui/Controls';
import { IconButton } from '../../../components/ui/IconButton';
import { CityPicker } from '../../../components/ui/CountryCityPicker';
import { ListRow } from '../../../components/feed/FeedCard';
import { ProfileHero, ContentTabs } from '../../../components/feed/ProfileHero';
import { GradientAvatar, GradientRing } from '../../../components/visuals/Gradient';
import { AnimatedEntrance } from '../../../components/motion';
import { colors, typography, spacing, iconStroke } from '../../../lib/theme';
import { RequirePermission } from '../../../components/layout/RequirePermission';

function GroupDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { activeChurch } = useChurch();
  const { can } = usePermissions();
  // Admin / pasteur : toutes les équipes ; responsable : uniquement l'équipe qu'il dirige (RLS ec_groups_update).
  const isAdmin = can('groups.manage_all');
  const churchId = activeChurch?.id;
  const [sheet, setSheet] = useState<null | 'edit' | 'add'>(null);
  const [memberSearch, setMemberSearch] = useState('');

  const groupQuery = useQuery({ queryKey: qk.group(churchId, id), queryFn: () => getGroup(churchId!, id!), enabled: Boolean(churchId && id) });
  const membersQuery = useQuery({ queryKey: qk.groupMembers(churchId, id), queryFn: () => getGroupMembers(churchId!, id!), enabled: Boolean(churchId && id) });
  const churchMembers = useQuery({ queryKey: qk.members(churchId), queryFn: () => getActiveMembers(churchId!), enabled: Boolean(churchId) && sheet === 'add' });

  const group = groupQuery.data;
  const members = membersQuery.data ?? [];
  const canManage = Boolean(group && user && (isAdmin || (can('groups.manage') && group.leader_id === user.id)));
  const myMembership = members.find((m) => m.user_id === user?.id);

  const form = useForm<GroupFormData>({ resolver: zodResolver(groupSchema) });
  const invalidate = [qk.group(churchId, id), qk.groupMembers(churchId, id), qk.groups(churchId), ['church-stats', churchId]];

  const update = useAppMutation({
    permission: 'groups.manage',
    mutationFn: async (data: GroupFormData) => updateEvangelismGroup(churchId!, id!, { name: data.name, description: data.description ?? '', targetArea: data.targetArea ?? '' }),
    successMessage: 'Équipe mise à jour',
    invalidate,
    onSuccess: () => setSheet(null),
  });
  const toggleArchive = useAppMutation({
    permission: 'groups.manage',
    mutationFn: async () => updateEvangelismGroup(churchId!, id!, { isActive: !group!.is_active }),
    successMessage: (g) => (g.is_active ? 'Équipe réactivée' : 'Équipe archivée'),
    invalidate,
  });
  const addMember = useAppMutation({
    mutationFn: async (userId: string) => addGroupMember({ churchId: churchId!, groupId: id!, userId }),
    successMessage: 'Membre ajouté à l’équipe',
    invalidate,
  });
  const removeMember = useAppMutation({
    permission: 'groups.manage_members',
    mutationFn: async (rowId: string) => removeGroupMember(churchId!, rowId),
    successMessage: 'Membre retiré de l’équipe',
    invalidate,
  });
  const setLeader = useAppMutation({
    permission: 'groups.manage_all',
    mutationFn: async (userId: string) => updateEvangelismGroup(churchId!, id!, { leaderId: userId }),
    successMessage: 'Responsable mis à jour',
    invalidate,
  });

  const memberIds = useMemo(() => new Set(members.map((m) => m.user_id)), [members]);
  const candidates = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return (churchMembers.data ?? [])
      .filter((m) => !memberIds.has(m.user_id))
      .filter((m) => !q || [m.profile?.full_name, m.profile?.email].some((v) => v?.toLowerCase().includes(q)));
  }, [churchMembers.data, memberIds, memberSearch]);

  if (groupQuery.isLoading) {
    return (
      <ScreenContainer>
        <DetailHeader title="Équipe" fallbackHref="/(app)/(tabs)/groups" />
        <StateFeedback type="loading" skeletonCount={4} />
      </ScreenContainer>
    );
  }
  if (groupQuery.isError || !group) {
    return (
      <ScreenContainer>
        <DetailHeader title="Équipe introuvable" fallbackHref="/(app)/(tabs)/groups" />
        <StateFeedback type="error" message={groupQuery.isError ? toUserMessage(groupQuery.error) : "Cette équipe n'existe pas dans votre église."} onRetry={() => groupQuery.refetch()} />
      </ScreenContainer>
    );
  }

  const leaders = members.filter((m) => m.user_id === group.leader_id || m.role_in_group === 'leader').length;
  const ic = (Comp: typeof MapPin, color: string = colors.textSecondary, size = 20) => <Comp size={size} color={color} strokeWidth={iconStroke.regular} />;
  const openEdit = () => {
    form.reset({ name: group.name, description: group.description ?? '', targetArea: group.target_area ?? '' });
    setSheet('edit');
  };

  return (
    <ScreenContainer scrollable onRefresh={() => { groupQuery.refetch(); membersQuery.refetch(); }} refreshing={groupQuery.isRefetching}>
      <View style={styles.page}>
        <DetailHeader
          title={group.name}
          fallbackHref="/(app)/(tabs)/groups"
          right={
            canManage ? (
              <IconButton
                icon={<Pencil size={22} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
                onPress={openEdit}
                accessibilityLabel="Modifier l'équipe"
              />
            ) : undefined
          }
        />

        <ProfileHero
          avatar={
            <GradientRing size={92} thickness={3} gap={3} colors={group.is_active ? 'story' : 'seen'}>
              <GradientAvatar name={group.name} size={80} icon={<Users size={32} color="#FFFFFF" strokeWidth={1.9} />} />
            </GradientRing>
          }
          title={group.name}
          subtitle={group.leader ? `Responsable : ${displayName(group.leader)}` : 'Aucun responsable désigné'}
          description={group.description}
          loadingCounters={membersQuery.isLoading}
          counters={[
            { key: 'members', label: 'Membres', value: members.length },
            { key: 'leaders', label: 'Responsables', value: leaders },
          ]}
          badges={<Badge label={group.is_active ? 'Équipe active' : 'Équipe archivée'} variant={group.is_active ? 'success' : 'default'} />}
          actions={
            <>
              {user && !myMembership && group.is_active && (isAdmin || group.leader_id === user.id) ? (
                <Button title="Rejoindre" size="sm" icon={<LogIn size={18} color={colors.textWhite} strokeWidth={iconStroke.regular} />} onPress={() => addMember.submit(user.id)} loading={addMember.isPending} style={styles.actionBtn} />
              ) : null}
              {canManage && group.is_active ? (
                <Button title="Ajouter" size="sm" variant="outline" icon={ic(UserPlus, colors.textPrimary, 18)} onPress={() => setSheet('add')} style={styles.actionBtn} />
              ) : null}
              {myMembership && group.leader_id !== user?.id ? (
                <Button
                  title="Quitter"
                  size="sm"
                  variant="outline"
                  icon={ic(LogOut, colors.textPrimary, 18)}
                  onPress={async () => {
                    if (await confirmAction({ title: "Quitter l'équipe ?", confirmLabel: 'Quitter' })) removeMember.submit(myMembership.id);
                  }}
                  style={styles.actionBtn}
                />
              ) : null}
              {canManage ? (
                <Button
                  title={group.is_active ? 'Archiver' : 'Réactiver'}
                  size="sm"
                  variant="outline"
                  icon={group.is_active ? ic(Archive, colors.textPrimary, 18) : ic(ArchiveRestore, colors.textPrimary, 18)}
                  onPress={async () => {
                    const ok = await confirmAction({
                      title: group.is_active ? 'Archiver cette équipe ?' : 'Réactiver cette équipe ?',
                      message: group.is_active ? "L'équipe n'apparaîtra plus dans les équipes actives. L'historique est conservé." : undefined,
                      confirmLabel: group.is_active ? 'Archiver' : 'Réactiver',
                    });
                    if (ok) toggleArchive.submit();
                  }}
                  loading={toggleArchive.isPending}
                  style={styles.actionBtn}
                />
              ) : null}
            </>
          }
        />

        <View style={styles.infoList}>
          {group.target_area ? (
            <View style={styles.infoLine}>
              {ic(MapPin)}
              <Text style={styles.infoText}>{group.target_area}</Text>
            </View>
          ) : null}
          <View style={styles.infoLine}>
            {ic(Calendar)}
            <Text style={styles.infoText}>{`Créée le ${formatDate(group.created_at)}`}</Text>
          </View>
        </View>

        <ContentTabs tabs={[{ key: 'members', label: 'Membres', Icon: Users, count: members.length }]} value="members" onChange={() => undefined} />

        {membersQuery.isLoading ? (
          <StateFeedback type="loading" skeletonCount={3} />
        ) : membersQuery.isError ? (
          <StateFeedback type="error" message={toUserMessage(membersQuery.error)} onRetry={() => membersQuery.refetch()} />
        ) : members.length === 0 ? (
          <StateFeedback
            type="empty"
            icon={<Users size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
            title="Aucun membre"
            message="Ajoutez des membres de l'église à cette équipe."
            actionTitle={canManage && group.is_active ? 'Ajouter des membres' : undefined}
            onAction={canManage && group.is_active ? () => setSheet('add') : undefined}
          />
        ) : (
          members.map((m, index) => {
            const isLeader = m.user_id === group.leader_id;
            return (
              <AnimatedEntrance key={m.id} direction="up" distance={8} delay={Math.min(index, 8) * 35}>
                <ListRow
                  divider
                  leading={<Avatar name={displayName(m.profile)} size={44} ring={isLeader ? true : 'space'} />}
                  title={displayName(m.profile)}
                  subtitle={`${isLeader ? 'Responsable' : m.role_in_group === 'leader' ? 'Co-responsable' : 'Participant'} · depuis le ${formatDate(m.joined_at, { year: undefined })}`}
                  trailing={
                    canManage && !isLeader ? (
                      <View style={styles.memberActions}>
                        {isAdmin ? (
                          <IconButton
                            icon={<Crown size={22} color={colors.goldDark} strokeWidth={iconStroke.regular} />}
                            onPress={async () => {
                              if (await confirmAction({ title: `Nommer ${displayName(m.profile)} responsable ?`, confirmLabel: 'Nommer' })) setLeader.submit(m.user_id);
                            }}
                            accessibilityLabel={`Nommer ${displayName(m.profile)} responsable`}
                          />
                        ) : null}
                        <IconButton
                          icon={<UserMinus size={22} color={colors.error} strokeWidth={iconStroke.regular} />}
                          onPress={async () => {
                            if (await confirmAction({ title: `Retirer ${displayName(m.profile)} de l'équipe ?`, confirmLabel: 'Retirer', destructive: true })) removeMember.submit(m.id);
                          }}
                          accessibilityLabel={`Retirer ${displayName(m.profile)}`}
                        />
                      </View>
                    ) : isLeader ? (
                      <Badge label="Responsable" variant="gold" />
                    ) : null
                  }
                />
              </AnimatedEntrance>
            );
          })
        )}
      </View>

      <FormSheet
        visible={sheet === 'edit'}
        title="Modifier l'équipe"
        onClose={() => setSheet(null)}
        busy={update.isPending}
        footer={<Button title="Enregistrer" onPress={form.handleSubmit((d) => update.submit(d))} loading={update.isPending} fullWidth />}
      >
        <Controller control={form.control} name="name" render={({ field: { value, onChange, onBlur } }) => (
          <Input label="Nom *" value={value ?? ''} onChangeText={onChange} onBlur={onBlur} error={form.formState.errors.name?.message} />
        )} />
        <Controller control={form.control} name="targetArea" render={({ field: { value, onChange } }) => (
          <CityPicker
            optional
            label="Zone d'activité"
            placeholder="Ville, commune, quartier…"
            sheetTitle="Zone d'activité"
            country={activeChurch?.country}
            value={value ?? ''}
            onChange={onChange}
            error={form.formState.errors.targetArea?.message}
          />
        )} />
        <Controller control={form.control} name="description" render={({ field: { value, onChange, onBlur } }) => (
          <Input label="Description / objectifs" multiline value={value ?? ''} onChangeText={onChange} onBlur={onBlur} error={form.formState.errors.description?.message} />
        )} />
      </FormSheet>

      <FormSheet visible={sheet === 'add'} title="Ajouter des membres" subtitle="Membres actifs de l'église" onClose={() => setSheet(null)}>
        <SearchBar value={memberSearch} onChangeText={setMemberSearch} placeholder="Nom ou e-mail" style={{ marginBottom: spacing.sm }} />
        {churchMembers.isLoading ? (
          <StateFeedback type="loading" skeletonCount={3} />
        ) : churchMembers.isError ? (
          <StateFeedback type="error" message={toUserMessage(churchMembers.error)} onRetry={() => churchMembers.refetch()} />
        ) : candidates.length === 0 ? (
          <StateFeedback type="empty" title="Aucun membre disponible" message="Tous les membres actifs font déjà partie de l'équipe." />
        ) : (
          candidates.map((m) => (
            <ListRow
              key={m.id}
              divider
              leading={<Avatar name={displayName(m.profile)} size={40} />}
              title={displayName(m.profile)}
              subtitle={getRoleLabel(m.role)}
              trailing={<Button title="Ajouter" size="sm" onPress={() => addMember.submit(m.user_id)} disabled={addMember.isPending} accessibilityLabel={`Ajouter ${displayName(m.profile)}`} />}
            />
          ))
        )}
      </FormSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingBottom: spacing.xxl },
  actionBtn: { flexGrow: 1, flexBasis: 110 },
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
  memberActions: { flexDirection: 'row' },
});

export default function GuardedGroupDetailScreen() {
  return (
    <RequirePermission perm="groups.view">
      <GroupDetailScreen />
    </RequirePermission>
  );
}
