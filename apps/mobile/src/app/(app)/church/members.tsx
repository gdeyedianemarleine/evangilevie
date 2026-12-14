import { useAppMutation } from '../../../hooks/queries';
import { confirmAction, showAlert } from '../../../lib/confirm';
import { shareText } from '../../../lib/share';
import { inviteMemberSchema } from '../../../lib/schemas';
import { getInvitations, revokeInvitation } from '../../../lib/churchAdmin';
import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Switch } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import {
  Users,
  UserPlus,
  ShieldCheck,
  Crown,
  UserCheck,
  Check,
  Trash2,
  Mail,
  ChevronDown,
  Ticket,
  type LucideIcon,
} from '../../../components/icons';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { RequirePermission } from '../../../components/layout/RequirePermission';
import { useLocalSearchParams } from 'expo-router';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Badge } from '../../../components/ui/Badge';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { FormSheet, sheetFieldLabel } from '../../../components/ui/FormSheet';
import { IconButton } from '../../../components/ui/IconButton';
import { DetailHeader, SearchBar, ChipGroup, Avatar } from '../../../components/ui/Controls';
import { ProfileHero, ContentTabs } from '../../../components/feed/ProfileHero';
import { ListRow } from '../../../components/feed/FeedCard';
import { GradientAvatar, GradientRing } from '../../../components/visuals/Gradient';
import { PressableScale } from '../../../components/motion/PressableScale';
import { useChurch } from '../../../hooks/useChurch';
import { useAuth } from '../../../hooks/useAuth';
import {
  approveMember,
  getChurchMembers,
  inviteMember,
  removeMember,
  updateMemberRole,
  updateMemberRights,
} from '../../../lib/churchAdmin';
import { normalizeSearch } from '../../../lib/geo';
import type { ChurchMember } from '../../../types/database.types';
import { can, ChurchRole, ROLE_LABELS, getRoleLabel } from '../../../lib/permissions';
import { colors, typography, spacing, borderRadius, fonts, iconStroke } from '../../../lib/theme';

const CREATION_RIGHTS = [
  ['people.create', 'Enregistrer une rencontre'],
  ['followups.create', 'Planifier un suivi'],
  ['campaigns.report', 'Déposer un compte rendu'],
  ['campaigns.create', 'Créer une campagne'],
  ['groups.create', 'Créer un groupe'],
] as const;

const ASSIGNABLE_ROLES: ChurchRole[] = ['member', 'group_leader', 'admin'];

const ROLE_ICONS: Record<ChurchRole, LucideIcon> = {
  super_admin: ShieldCheck,
  admin: Crown,
  group_leader: UserCheck,
  member: Users,
};

/**
 * ÉCRAN RÉSERVÉ AUX ADMINISTRATEURS D'ÉGLISE
 * Gestion des membres, des rôles et des demandes d'adhésion.
 */
function ChurchMembersContent() {
  const { activeChurch } = useChurch();
  const { user } = useAuth();

  const [roleSheetFor, setRoleSheetFor] = useState<{ userId: string; name: string; role: ChurchRole } | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<ChurchRole>('member');
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<'members' | 'invitations'>(params.tab === 'invitations' ? 'invitations' : 'members');
  const [search, setSearch] = useState('');

  const { data: members, isLoading, isError, refetch, isRefetching } = useQuery({
    queryKey: ['church-members', activeChurch?.id],
    queryFn: () => getChurchMembers(activeChurch!.id),
    enabled: Boolean(activeChurch?.id),
  });

  const [target, setTarget] = useState<ChurchMember | null>(null);
  const [denied, setDenied] = useState<string[]>([]);
  const rights = useAppMutation({
    permission: 'members.manage_roles',
    mutationFn: async () => {
      if (!target || target.user_id === user?.id || target.church_id !== activeChurch?.id) throw new Error('Adhésion invalide.');
      return updateMemberRights(target, denied);
    },
    successMessage: 'Droits individuels mis à jour',
    invalidate: [['church-members', activeChurch?.id]],
    onSuccess: () => setTarget(null),
  });

  const roleMutation = useAppMutation({
    mutationFn: ({ userId, role }: { userId: string; role: ChurchRole }) => updateMemberRole(activeChurch!.id, userId, role),
    permission: 'members.manage_roles',
    successMessage: 'Rôle mis à jour',
    invalidate: [['church-members', activeChurch?.id]],
    onSuccess: () => setRoleSheetFor(null),
  });

  const approveMutation = useAppMutation({
    mutationFn: (userId: string) => approveMember(activeChurch!.id, userId),
    permission: 'members.invite',
    successMessage: 'Adhésion approuvée',
    invalidate: [['church-members', activeChurch?.id], ['church-stats', activeChurch?.id]],
  });

  const removeMutation = useAppMutation({
    mutationFn: (userId: string) => removeMember(activeChurch!.id, userId),
    permission: 'members.suspend',
    successMessage: 'Membre retiré',
    invalidate: [['church-members', activeChurch?.id], ['church-stats', activeChurch?.id]],
  });

  const invitationsQuery = useQuery({
    queryKey: ['church-invitations', activeChurch?.id],
    queryFn: () => getInvitations(activeChurch!.id),
    enabled: Boolean(activeChurch?.id),
  });

  const revokeInvitationMutation = useAppMutation({
    mutationFn: (invitationId: string) => revokeInvitation(activeChurch!.id, invitationId),
    permission: 'members.invite',
    successMessage: 'Invitation révoquée',
    invalidate: [['church-invitations', activeChurch?.id]],
  });

  const inviteMutation = useAppMutation({
    mutationFn: () => {
      const parsed = inviteMemberSchema.safeParse({ email: inviteEmail, role: inviteRole });
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Données invalides');
      return inviteMember(activeChurch!.id, parsed.data.email, parsed.data.role, user?.id);
    },
    permission: 'members.invite',
    invalidate: [['church-invitations', activeChurch?.id]],
    onSuccess: async (res) => {
      const email = inviteEmail.trim().toLowerCase();
      setInviteEmail('');
      setInviteOpen(false);
      setTab('invitations');
      const message = `Bonjour, vous êtes invité(e) à rejoindre « ${activeChurch?.name} » sur Évangile Connect.
Code d'invitation : ${res.token}
(valable 7 jours, usage unique)`;
      showAlert('Invitation créée', `Code pour ${email} : ${res.token}
Valable 7 jours.`);
      await shareText(message, 'Invitation Évangile Connect');
    },
  });

  const pendingCount = members?.filter((m) => m.status === 'pending').length ?? 0;
  const adminCount = members?.filter((m) => m.status === 'active' && ['admin','super_admin'].includes(m.role)).length ?? 0;
  const invitations = invitationsQuery.data ?? [];

  const filtered = useMemo(() => {
    const q = normalizeSearch(search);
    const list = [...(members ?? [])].sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'));
    if (!q) return list;
    return list.filter((m) => [m.profile?.full_name, m.profile?.email].some((v) => normalizeSearch(v).includes(q)));
  }, [members, search]);

  return (
    <ScreenContainer scrollable withPadding onRefresh={() => { refetch(); invitationsQuery.refetch(); }} refreshing={isRefetching}>
      <View style={styles.container}>
        <DetailHeader
          title="Membres & rôles"
          fallbackHref="/(app)/church/settings"
          right={
            <IconButton
              icon={<UserPlus size={24} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
              onPress={() => setInviteOpen(true)}
              accessibilityLabel="Inviter un membre"
            />
          }
        />

        <ProfileHero
          avatar={
            <GradientRing size={84} thickness={3} gap={3}>
              <GradientAvatar name={activeChurch?.name} size={72} icon={<Users size={30} color="#FFFFFF" strokeWidth={1.9} />} />
            </GradientRing>
          }
          title={activeChurch?.name ?? 'Mon église'}
          subtitle="Gestion des accès de votre assemblée"
          loadingCounters={isLoading}
          counters={[
            { key: 'members', label: 'Membres', value: members?.length ?? 0, onPress: () => setTab('members') },
            { key: 'pending', label: 'En attente', value: pendingCount, onPress: () => setTab('members') },
            { key: 'admins', label: 'Admins', value: adminCount },
          ]}
          actions={
            <Button
              title="Inviter un membre"
              size="sm"
              icon={<UserPlus size={18} color={colors.textWhite} strokeWidth={iconStroke.regular} />}
              onPress={() => setInviteOpen(true)}
              style={{ flexGrow: 1 }}
            />
          }
        />

        <ContentTabs
          tabs={[
            { key: 'members', label: 'Membres', Icon: Users, count: members?.length },
            { key: 'invitations', label: 'Invitations', Icon: Ticket, count: invitations.length },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'members' ? (
          <>
            {(members?.length ?? 0) > 5 ? (
              <SearchBar value={search} onChangeText={setSearch} placeholder="Nom ou e-mail" style={{ marginTop: spacing.md }} />
            ) : null}
            {isLoading ? (
              <StateFeedback type="loading" skeletonCount={4} />
            ) : isError ? (
              <StateFeedback
                type="error"
                title="Chargement impossible"
                message="Impossible de récupérer la liste des membres de l’église."
                onRetry={() => refetch()}
              />
            ) : !members || members.length === 0 ? (
              <StateFeedback
                type="empty"
                icon={<Users size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
                title="Aucun membre"
                message="Invitez vos premiers collaborateurs pour démarrer la mission ensemble."
                actionTitle="Inviter un membre"
                onAction={() => setInviteOpen(true)}
              />
            ) : filtered.length === 0 ? (
              <Text style={styles.emptyLine}>Aucun membre ne correspond à « {search} ».</Text>
            ) : (
              filtered.map((member) => {
                const role = (member.role || 'member') as ChurchRole;
                const RoleIcon = ROLE_ICONS[role] ?? Users;
                const displayName = member.profile?.full_name || member.profile?.email || 'Membre sans nom';
                const isSelf = member.user_id === user?.id;

                return (
                  <View key={member.id} style={styles.memberBlock}>
                    <ListRow
                      leading={<Avatar name={displayName} size={48} ring={role === 'admin' ? true : member.status === 'pending' ? 'seen' : 'space'} />}
                      title={`${displayName}${isSelf ? ' (vous)' : ''}`}
                      subtitle={member.profile?.email && member.profile.email !== displayName ? member.profile.email : undefined}
                      meta={
                        <View style={styles.badgeRow}>
                          <Badge label={getRoleLabel(role)} variant={role === 'admin' ? 'gold' : role === 'group_leader' ? 'primary' : 'default'} />
                          {member.status === 'pending' && <Badge label="En attente" variant="warning" pulse />}
                          {member.status === 'suspended' && <Badge label="Suspendu" variant="error" />}
                        </View>
                      }
                      trailing={<RoleIcon size={20} color={role === 'admin' ? colors.goldDark : colors.textMuted} strokeWidth={iconStroke.regular} />}
                    />
                    {!isSelf && role !== 'super_admin' && <View style={styles.memberActions}>
                      {member.status === 'pending' && (
                        <Button
                          title="Approuver"
                          onPress={() => approveMutation.submit(member.user_id)}
                          loading={approveMutation.isPending}
                          disabled={approveMutation.isPending}
                          variant="primary"
                          size="sm"
                          icon={<Check size={18} color={colors.textWhite} strokeWidth={iconStroke.active} />}
                          style={styles.actionBtn}
                        />
                      )}
                      <Button
                        title="Rôle"
                        onPress={() => setRoleSheetFor({ userId: member.user_id, name: displayName, role })}
                        variant="outline"
                        size="sm"
                        icon={<ChevronDown size={18} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
                        style={styles.actionBtn}
                        accessibilityLabel={`Changer le rôle de ${displayName}`}
                      />
                      {member.status === 'active' && (
                        <Button title="Droits" size="sm" variant="outline" style={styles.actionBtn}
                          accessibilityLabel={`Gérer les droits de ${displayName}`}
                          onPress={() => { setDenied(member.denied_permissions ?? []); setTarget(member); }} />
                      )}
                        <Button
                          title="Retirer"
                          onPress={async () => {
                            const ok = await confirmAction({
                              title: 'Retirer ce membre ?',
                              message: `${displayName} ne pourra plus accéder à l'espace de votre église.`,
                              confirmLabel: 'Retirer',
                              destructive: true,
                            });
                            if (ok) removeMutation.submit(member.user_id);
                          }}
                          disabled={removeMutation.isPending}
                          variant="outline"
                          size="sm"
                          textStyle={{ color: colors.error }}
                          icon={<Trash2 size={18} color={colors.error} strokeWidth={iconStroke.regular} />}
                          style={styles.actionBtn}
                          accessibilityLabel={`Retirer ${displayName}`}
                        />
                    </View>}
                  </View>
                );
              })
            )}
          </>
        ) : invitationsQuery.isLoading ? (
          <StateFeedback type="loading" skeletonCount={2} />
        ) : invitationsQuery.isError ? (
          <StateFeedback type="error" message="Impossible de charger les invitations." onRetry={() => invitationsQuery.refetch()} />
        ) : invitations.length === 0 ? (
          <StateFeedback
            type="empty"
            icon={<Ticket size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
            title="Aucune invitation en attente"
            message="Générez un code d’invitation à partager avec un futur membre."
            actionTitle="Inviter un membre"
            onAction={() => setInviteOpen(true)}
          />
        ) : (
          invitations.map((inv) => {
            const expired = new Date(inv.expires_at).getTime() < Date.now();
            return (
              <ListRow
                key={inv.id}
                divider
                leading={
                  <View style={styles.inviteIcon}>
                    <Mail size={22} color={expired ? colors.textMuted : colors.primary} strokeWidth={iconStroke.regular} />
                  </View>
                }
                title={inv.email}
                subtitle={`Code ${inv.token} · ${getRoleLabel(inv.role)} · ${expired ? 'expirée' : `expire le ${new Date(inv.expires_at).toLocaleDateString('fr-FR')}`}`}
                trailing={
                  <IconButton
                    icon={<Trash2 size={22} color={colors.error} strokeWidth={iconStroke.regular} />}
                    disabled={revokeInvitationMutation.isPending}
                    onPress={async () => {
                      if (await confirmAction({ title: 'Révoquer cette invitation ?', confirmLabel: 'Révoquer', destructive: true })) {
                        revokeInvitationMutation.submit(inv.id);
                      }
                    }}
                    accessibilityLabel={`Révoquer l’invitation de ${inv.email}`}
                  />
                }
              />
            );
          })
        )}
      </View>

      {/* SÉLECTEUR DE RÔLE */}
      <FormSheet
        visible={Boolean(target)}
        title="Droits individuels"
        subtitle={target?.profile?.full_name || target?.profile?.email || 'Membre'}
        onClose={() => setTarget(null)}
        busy={rights.isPending}
        footer={target?.denied_permissions ? (
          <Button title="Enregistrer" fullWidth loading={rights.isPending}
            disabled={denied.length === target.denied_permissions.length && denied.every(id => target.denied_permissions?.includes(id))}
            onPress={() => rights.submit()} />
        ) : undefined}
      >
        {!target?.denied_permissions ? <Text style={styles.emptyLine}>La gestion des droits nécessite la mise à jour de la base de données.</Text> : (
          <>
            <Text style={styles.roleOptionDesc}>Désactivez une action pour la retirer dans cette église. Le rôle fixe les droits disponibles.</Text>
            {CREATION_RIGHTS.map(([id, label]) => {
              const eligible = can(target.role, id);
              return (
                <View key={id} style={styles.rightRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.roleOptionTitle}>{label}</Text>
                    {!eligible && <Text style={styles.roleOptionDesc}>Hors du rôle</Text>}
                  </View>
                  <Switch accessibilityLabel={label} disabled={!eligible || rights.isPending}
                    value={eligible && !denied.includes(id)}
                    onValueChange={enabled => setDenied(enabled ? denied.filter(key => key !== id) : [...denied, id])} />
                </View>
              );
            })}
            <Button title="Rétablir les droits du rôle" variant="outline" disabled={!denied.length || rights.isPending} onPress={() => setDenied([])} />
          </>
        )}
      </FormSheet>

      <FormSheet
        visible={Boolean(roleSheetFor)}
        title="Attribuer un rôle"
        subtitle={roleSheetFor ? `${roleSheetFor.name} — seul un administrateur peut attribuer un rôle.` : undefined}
        onClose={() => setRoleSheetFor(null)}
        busy={roleMutation.isPending}
      >
        {ASSIGNABLE_ROLES.map((role) => {
          const RoleIcon = ROLE_ICONS[role];
          const current = roleSheetFor?.role === role;
          return (
            <PressableScale
              key={role}
              onPress={() => roleSheetFor && !roleMutation.isPending && roleMutation.submit({ userId: roleSheetFor.userId, role })}
              scaleTo={0.985}
              style={[styles.roleOption, current && styles.roleOptionOn]}
              accessibilityRole="radio"
              accessibilityState={{ selected: current, disabled: roleMutation.isPending }}
              accessibilityLabel={`${ROLE_LABELS[role]}. ${ROLE_OPTION_DESCRIPTIONS[role]}`}
            >
              <View style={styles.roleOptionIcon}>
                <RoleIcon size={22} color={role === 'admin' ? colors.goldDark : colors.primary} strokeWidth={iconStroke.regular} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.roleOptionTitle}>{ROLE_LABELS[role]}</Text>
                <Text style={styles.roleOptionDesc}>{ROLE_OPTION_DESCRIPTIONS[role]}</Text>
              </View>
              {current ? <Check size={22} color={colors.primary} strokeWidth={iconStroke.active} /> : null}
            </PressableScale>
          );
        })}
      </FormSheet>

      {/* INVITATION */}
      <FormSheet
        visible={inviteOpen}
        title="Inviter un membre"
        subtitle="Un code d’invitation sera généré. Le membre rejoint l’assemblée avec le rôle choisi."
        onClose={() => setInviteOpen(false)}
        busy={inviteMutation.isPending}
        footer={
          <Button
            title="Créer l’invitation"
            onPress={() => inviteMutation.submit()}
            loading={inviteMutation.isPending}
            disabled={!inviteEmail.trim() || inviteMutation.isPending}
            variant="primary"
            fullWidth
          />
        }
      >
        <Input
          label="Adresse e-mail"
          placeholder="frere@mon-eglise.org"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          value={inviteEmail}
          onChangeText={setInviteEmail}
          leftIcon={<Mail size={20} color={colors.textSecondary} strokeWidth={iconStroke.regular} />}
        />
        <Text style={sheetFieldLabel.label}>Rôle attribué</Text>
        <ChipGroup
          options={ASSIGNABLE_ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }))}
          value={inviteRole}
          onChange={(v: ChurchRole) => setInviteRole(v)}
          accessibilityLabel="Rôle attribué"
        />
      </FormSheet>
    </ScreenContainer>
  );
}

const ROLE_OPTION_DESCRIPTIONS: Record<ChurchRole, string> = {
  super_admin: 'Accès complet à la plateforme et à toutes les églises.',
  admin: "Administre l'église, ses membres et sa configuration.",
  group_leader: 'Anime une équipe et encadre le suivi du terrain.',
  member: 'Participe à la mission et au suivi de son église.',
};

export default function ChurchMembersScreen() {
  const { activeChurch } = useChurch();
  const { user } = useAuth();
  return (
    <RequirePermission perm="members.view">
      <ChurchMembersContent key={`${user?.id}:${activeChurch?.id}`} />
    </RequirePermission>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingBottom: spacing.xxl },
  emptyLine: { ...typography.bodySecondary, textAlign: 'center', paddingVertical: spacing.xl },
  memberBlock: {
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  memberActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  actionBtn: { flexGrow: 1, flexBasis: 110 },
  rightRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', minHeight: 62, paddingVertical: spacing.sm },
  inviteIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  roleOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.inputFill,
    borderRadius: borderRadius.lg,
    borderWidth: 1.5,
    borderColor: colors.inputFill,
    padding: spacing.md,
    marginBottom: spacing.sm,
    minHeight: 64,
  },
  roleOptionOn: { borderColor: colors.primary, backgroundColor: colors.surface },
  roleOptionIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  roleOptionTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  roleOptionDesc: { ...typography.bodySecondary, marginTop: 2 },
});
