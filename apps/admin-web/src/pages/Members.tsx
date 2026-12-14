import React, { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Copy, Download, History, MailPlus, PauseCircle, PlayCircle, Trash2, UserCheck, UserMinus, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useChurch } from '../context/AuthContext';
import { countRows, generateInviteToken, qk } from '../lib/api';
import { DataError, PAGE_SIZE, rangeFor, sanitizeSearch, unwrap } from '../lib/postgrest';
import { MEMBER_STATUS, formatDate, formatDateTime, labelOf, relativeTime } from '../lib/format';
import { CREATION_RIGHTS, getPermissions, ROLE_DESCRIPTIONS, ROLE_LABELS } from '../lib/permissions';
import { exportCsv } from '../lib/csv';
import { useDebounce } from '../lib/hooks';
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Modal,
  Notice,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  SkeletonRows,
  Tabs,
  Toolbar,
  useConfirm,
} from '../components/ui';
import { useToast } from '../components/Toast';
import type { AuditLog, ChurchInvitation, ChurchMember, MemberRole, Profile } from '../types';

type MemberRow = ChurchMember & { profile: Profile | null };
const ASSIGNABLE: MemberRole[] = ['member', 'group_leader', 'admin'];

export const Members: React.FC = () => {
  const [tab, setTab] = useState('members');
  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Membres & rôles"
        subtitle="Invitez, validez, suspendez et attribuez les rôles. Chaque changement est journalisé."
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'members', label: 'Membres' },
          { id: 'invitations', label: 'Invitations' },
          { id: 'history', label: 'Historique' },
          { id: 'roles', label: 'Rôles & droits' },
        ]}
      />
      {tab === 'members' && <MembersTab />}
      {tab === 'invitations' && <InvitationsTab />}
      {tab === 'history' && <HistoryTab />}
      {tab === 'roles' && <RolesTab />}
    </>
  );
};

// --------------------------------------------------------------------
const MembersTab: React.FC = () => {
  const { churchId, userId } = useChurch();
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<MemberRow | null>(null);
  const [exporting, setExporting] = useState(false);
  const term = useDebounce(search);
  useEffect(() => setPage(1), [term, role, status]);

  const build = (count = true) => {
    const clean = sanitizeSearch(term);
    let q = supabase
      .from('church_members')
      .select(`*, profile:profiles${clean ? '!inner' : ''}(id, full_name, email, phone)`, count ? { count: 'exact' } : undefined)
      .eq('church_id', churchId);
    if (clean) q = q.or(`full_name.ilike.*${clean}*,email.ilike.*${clean}*`, { referencedTable: 'profiles' });
    if (role) q = q.eq('role', role);
    if (status) q = q.eq('status', status);
    return q;
  };

  const list = useQuery({
    queryKey: [...qk.members(churchId), { term, role, status, page }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const [a, b] = rangeFor(page);
      const res = await build().order('created_at', { ascending: false }).range(a, b);
      if (res.error) throw new DataError(res.error.message, res.error.code);
      return { rows: (res.data ?? []) as unknown as MemberRow[], total: res.count ?? 0 };
    },
  });
  const adminCount = useQuery({
    queryKey: [...qk.members(churchId), 'admins'],
    queryFn: () => countRows('church_members', (q) => q.eq('church_id', churchId).eq('status', 'active').in('role', ['admin', 'super_admin'])),
  });

  const pendingCount = useQuery({
    queryKey: [...qk.members(churchId), 'pending-count'],
    queryFn: () => countRows('church_members', (q) => q.eq('church_id', churchId).eq('status', 'pending')),
  });

  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Pick<ChurchMember, 'role' | 'status'>> }) => {
      const rows = unwrap(await supabase.from('church_members').update(patch).eq('id', id).eq('church_id', churchId).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Modification refusée par les règles de sécurité.', '42501');
    },
    onSuccess: () => {
      toast.success('Membre mis à jour.');
      qc.invalidateQueries({ queryKey: qk.members(churchId) });
      qc.invalidateQueries({ queryKey: qk.memberOptions(churchId) });
      qc.invalidateQueries({ queryKey: qk.audit(churchId) });
    },
    onError: (e) => toast.error(e),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const rows = unwrap(await supabase.from('church_members').delete().eq('id', id).eq('church_id', churchId).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Retrait refusé par les règles de sécurité.', '42501');
    },
    onSuccess: () => {
      toast.success('Accès retiré.');
      qc.invalidateQueries({ queryKey: qk.members(churchId) });
      qc.invalidateQueries({ queryKey: qk.memberOptions(churchId) });
    },
    onError: (e) => toast.error(e),
  });

  const isLastAdmin = (m: MemberRow) => ['admin', 'super_admin'].includes(m.role) && m.status === 'active' && (adminCount.data ?? 0) <= 1;
  const name = (m: MemberRow) => m.profile?.full_name || m.profile?.email || 'Membre';

  const onRole = async (m: MemberRow, next: MemberRole) => {
    if (next === m.role) return;
    if (isLastAdmin(m)) return toast.error('Impossible : l’église doit conserver au moins un administrateur actif.');
    const { confirmed } = await confirm({
      title: `Attribuer le rôle « ${ROLE_LABELS[next]} » ?`,
      message: (
        <>
          <strong>{name(m)}</strong> : {ROLE_DESCRIPTIONS[next]}
        </>
      ),
      confirmLabel: 'Confirmer',
      tone: next === 'admin' ? 'danger' : 'primary',
    });
    if (confirmed) update.mutate({ id: m.id, patch: { role: next } });
  };

  const onStatus = async (m: MemberRow, next: ChurchMember['status']) => {
    if (next === 'suspended') {
      if (isLastAdmin(m)) return toast.error('Impossible de suspendre le dernier administrateur.');
      const { confirmed } = await confirm({
        title: `Suspendre ${name(m)} ?`,
        message: 'Le membre perdra immédiatement l’accès aux données de l’église. Réversible.',
        confirmLabel: 'Suspendre',
      });
      if (!confirmed) return;
    }
    update.mutate({ id: m.id, patch: { status: next } });
  };

  const onRemove = async (m: MemberRow) => {
    if (isLastAdmin(m)) return toast.error('Impossible de retirer le dernier administrateur.');
    const { confirmed } = await confirm({
      title: `Retirer ${name(m)} de l’église ?`,
      message: 'Son accès sera supprimé. Les fiches qu’il a créées restent rattachées à l’église.',
      confirmLabel: 'Retirer l’accès',
      requireText: 'RETIRER',
    });
    if (confirmed) remove.mutate(m.id);
  };

  const onExport = async () => {
    setExporting(true);
    try {
      const rows = unwrap(await build(false).order('created_at', { ascending: false }).limit(5000)) as unknown as MemberRow[];
      exportCsv('membres', rows, [
        { header: 'Nom', value: (r) => r.profile?.full_name },
        { header: 'E-mail', value: (r) => r.profile?.email },
        { header: 'Rôle', value: (r) => ROLE_LABELS[r.role] ?? r.role },
        { header: 'Statut', value: (r) => labelOf(MEMBER_STATUS, r.status).label },
        { header: 'Membre depuis', value: (r) => formatDate(r.created_at) },
      ]);
      toast.success(`${rows.length} membre(s) exporté(s).`);
    } catch (e) {
      toast.error(e);
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      {(pendingCount.data ?? 0) > 0 && status !== 'pending' && (
        <Notice tone="warning" title="Adhésions en attente de validation">
          {pendingCount.data} demande(s) d’adhésion attendent votre validation.{' '}
          <Button size="sm" variant="secondary" icon={<UserCheck size={14} />} onClick={() => setStatus('pending')}>
            Afficher les demandes
          </Button>
        </Notice>
      )}
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Nom ou e-mail…" />
        <Select
          label="Rôle"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          options={[{ value: '', label: 'Tous les rôles' }, ...Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }))]}
        />
        <Select
          label="Statut"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[{ value: '', label: 'Tous les statuts' }, ...Object.entries(MEMBER_STATUS).map(([value, v]) => ({ value, label: v.label }))]}
        />
        <Button variant="secondary" icon={<Download size={16} />} loading={exporting} onClick={onExport}>
          Exporter
        </Button>
      </Toolbar>

      {list.isLoading ? (
        <SkeletonRows />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.rows.length ? (
        <EmptyState icon={<Users size={26} />} title="Aucun membre trouvé" description="Invitez vos premiers membres depuis l’onglet Invitations." />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table responsive">
              <thead>
                <tr>
                  <th>Membre</th>
                  <th>Rôle</th>
                  <th>Statut</th>
                  <th>Depuis</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((m) => {
                  const self = m.user_id === userId;
                  const protectedRow = m.role === 'super_admin'; // rôle réservé à la plateforme (guard_church_member_changes)
                  const locked = self || protectedRow;
                  const st = labelOf(MEMBER_STATUS, m.status);
                  return (
                    <tr key={m.id}>
                      <td data-label="Membre">
                        <div className="cell-main">
                          <Avatar name={name(m)} size={32} />
                          <div>
                            <strong>
                              {name(m)} {self && <Badge tone="primary">Vous</Badge>}
                            </strong>
                            <span className="cell-sub">{m.profile?.email}</span>
                          </div>
                        </div>
                      </td>
                      <td data-label="Rôle">
                        {locked ? (
                          <Badge tone={m.role === 'member' ? 'neutral' : 'gold'}>{ROLE_LABELS[m.role] ?? m.role}</Badge>
                        ) : (
                          <label>
                            <span className="sr-only">Rôle de {name(m)}</span>
                            <select className="input input-sm" value={m.role} disabled={update.isPending} onChange={(e) => onRole(m, e.target.value as MemberRole)}>
                              {ASSIGNABLE.map((r) => (
                                <option key={r} value={r}>
                                  {ROLE_LABELS[r]}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </td>
                      <td data-label="Statut">
                        <Badge tone={st.tone}>{st.label}</Badge>
                      </td>
                      <td data-label="Depuis">{formatDate(m.created_at)}</td>
                      <td className="row-actions">
                        {!locked && m.status === 'active' && (
                          <Button variant="secondary" size="sm" onClick={() => setTarget(m)}>
                            Droits{m.denied_permissions?.length ? ` (−${m.denied_permissions.length})` : ''}
                          </Button>
                        )}
                        {!locked && m.status === 'pending' && (
                          <IconButton label="Valider l’adhésion" onClick={() => onStatus(m, 'active')}>
                            <UserCheck size={16} />
                          </IconButton>
                        )}
                        {!locked && m.status === 'active' && (
                          <IconButton label="Suspendre" onClick={() => onStatus(m, 'suspended')}>
                            <PauseCircle size={16} />
                          </IconButton>
                        )}
                        {!locked && m.status === 'suspended' && (
                          <IconButton label="Réactiver" onClick={() => onStatus(m, 'active')}>
                            <PlayCircle size={16} />
                          </IconButton>
                        )}
                        {!locked && (
                          <IconButton label="Retirer l’accès" tone="danger" onClick={() => onRemove(m)}>
                            <UserMinus size={16} />
                          </IconButton>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={list.data.total} onChange={setPage} />
        </>
      )}
      {target && <MemberRights member={target} name={name(target)} onClose={() => setTarget(null)} />}
    </>
  );
};

// --------------------------------------------------------------------
const MemberRights: React.FC<{ member: MemberRow; name: string; onClose: () => void }> = ({ member, name, onClose }) => {
  const { churchId, userId, isChurchAdmin } = useChurch();
  const qc = useQueryClient();
  const toast = useToast();
  const base = getPermissions(member.role);
  const original = member.denied_permissions;
  const [denied, setDenied] = useState(original ?? []);
  const changed = denied.length !== original?.length || denied.some(id => !original?.includes(id));
  const save = useMutation({
    mutationFn: async () => {
      if (!original || !isChurchAdmin || member.user_id === userId || member.role === 'super_admin') {
        throw new DataError('Modification non autorisée.');
      }
      const rows = unwrap(await supabase.from('church_members')
        .update({ denied_permissions: denied })
        .eq('church_id', churchId).eq('id', member.id).eq('status', 'active').eq('role', member.role)
        .eq('denied_permissions', `{${original.join(',')}}`).select('id')) as unknown[];
      if (!rows?.length) throw new DataError('Adhésion modifiée ou accès refusé. Fermez puis rouvrez la fiche.');
    },
    onSuccess: () => {
      toast.success('Droits mis à jour pour cette église.');
      qc.invalidateQueries({ queryKey: qk.audit(churchId) });
      onClose();
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.members(churchId) }),
    onError: e => toast.error(e),
  });
  return (
    <Modal open title="Droits individuels" description={name} size="sm" onClose={() => { if (!save.isPending) onClose(); }}
      footer={<>
        <Button variant="secondary" disabled={save.isPending} onClick={onClose}>Annuler</Button>
        <Button disabled={!original || !changed} loading={save.isPending} onClick={() => save.mutate()}>Enregistrer</Button>
      </>}>
      {!original ? <p role="status">La gestion des droits individuels nécessite la migration Supabase des permissions.</p> : (
        <div className="form-stack">
          <p><strong>{ROLE_LABELS[member.role]}</strong> · Décochez une action pour la retirer à cette personne dans cette église.</p>
          <fieldset className="member-rights" disabled={save.isPending}>
            <legend className="sr-only">Actions autorisées</legend>
            {CREATION_RIGHTS.map(({ id, label, field }) => (
              <label key={id} className="check">
                <input type="checkbox" disabled={!base[field]} checked={base[field] && !denied.includes(id)}
                  onChange={e => setDenied(e.target.checked ? denied.filter(value => value !== id) : [...denied, id])} />
                <span>{label}{!base[field] && <small className="cell-sub">Hors du rôle</small>}</span>
              </label>
            ))}
          </fieldset>
          <Button variant="ghost" size="sm" disabled={!denied.length || save.isPending} onClick={() => setDenied([])}>Rétablir les droits du rôle</Button>
        </div>
      )}
    </Modal>
  );
};

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email('E-mail invalide.').max(255),
  role: z.enum(['member', 'group_leader', 'admin']),
  days: z.coerce.number().int().min(1).max(60),
});

const InvitationsTab: React.FC = () => {
  const { churchId, userId } = useChurch();
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<ChurchInvitation | null>(null);

  const list = useQuery({
    queryKey: qk.invitations(churchId),
    queryFn: async () =>
      unwrap(await supabase.from('church_invitations').select('*').eq('church_id', churchId).order('created_at', { ascending: false }).limit(200)) as ChurchInvitation[],
  });

  const form = useForm<z.infer<typeof inviteSchema>>({ resolver: zodResolver(inviteSchema), defaultValues: { email: '', role: 'member', days: 7 } });
  const create = useMutation({
    mutationFn: async (v: z.infer<typeof inviteSchema>) => {
      const expires = new Date(Date.now() + v.days * 86400_000).toISOString();
      return unwrap(
        await supabase
          .from('church_invitations')
          .insert({ church_id: churchId, email: v.email, role: v.role, token: generateInviteToken(), created_by: userId, expires_at: expires })
          .select('*')
          .single(),
      ) as ChurchInvitation;
    },
    onSuccess: (inv) => {
      toast.success('Invitation créée.');
      setCreated(inv);
      setOpen(false);
      form.reset();
      qc.invalidateQueries({ queryKey: qk.invitations(churchId) });
    },
    onError: (e) => toast.error(e),
  });
  const revoke = useMutation({
    mutationFn: async (id: string) => {
      const rows = unwrap(await supabase.from('church_invitations').delete().eq('id', id).eq('church_id', churchId).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Suppression refusée.', '42501');
    },
    onSuccess: () => {
      toast.success('Invitation révoquée.');
      qc.invalidateQueries({ queryKey: qk.invitations(churchId) });
    },
    onError: (e) => toast.error(e),
  });

  const copy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      toast.success('Code copié dans le presse-papiers.');
    } catch {
      toast.error('Copie impossible : sélectionnez le code manuellement.');
    }
  };

  const now = Date.now();
  const stateOf = (i: ChurchInvitation) =>
    i.accepted_at
      ? { label: 'Acceptée', tone: 'success' as const }
      : new Date(i.expires_at).getTime() < now
        ? { label: 'Expirée', tone: 'neutral' as const }
        : { label: 'En attente', tone: 'gold' as const };

  return (
    <>
      <Toolbar>
        <span className="muted" style={{ flex: 1 }}>
          Le code est à transmettre à la personne invitée ; elle le saisit dans l’application pour rejoindre l’église avec le rôle prévu.
        </span>
        <Button icon={<MailPlus size={16} />} onClick={() => setOpen(true)}>
          Nouvelle invitation
        </Button>
      </Toolbar>

      {created && (
        <Notice tone="success" title="Invitation prête">
          Code pour {created.email} : <span className="code-chip">{created.token}</span>{' '}
          <Button size="sm" variant="secondary" icon={<Copy size={14} />} onClick={() => copy(created.token)}>
            Copier
          </Button>
        </Notice>
      )}

      {list.isLoading ? (
        <SkeletonRows rows={3} />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.length ? (
        <EmptyState icon={<MailPlus size={26} />} title="Aucune invitation" action={<Button onClick={() => setOpen(true)}>Inviter un membre</Button>} />
      ) : (
        <div className="table-wrap">
          <table className="table responsive">
            <thead>
              <tr>
                <th>E-mail</th>
                <th>Rôle</th>
                <th>Code</th>
                <th>Expiration</th>
                <th>État</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((i) => {
                const s = stateOf(i);
                return (
                  <tr key={i.id}>
                    <td data-label="E-mail">{i.email}</td>
                    <td data-label="Rôle">{ROLE_LABELS[i.role] ?? i.role}</td>
                    <td data-label="Code">
                      <span className="code-chip">{i.token}</span>
                    </td>
                    <td data-label="Expiration">{formatDateTime(i.expires_at)}</td>
                    <td data-label="État">
                      <Badge tone={s.tone}>{s.label}</Badge>
                    </td>
                    <td className="row-actions">
                      {!i.accepted_at && (
                        <IconButton label="Copier le code" onClick={() => copy(i.token)}>
                          <Copy size={16} />
                        </IconButton>
                      )}
                      {!i.accepted_at && (
                        <IconButton
                          label="Révoquer l’invitation"
                          tone="danger"
                          onClick={async () => {
                            const { confirmed } = await confirm({
                              title: 'Révoquer cette invitation ?',
                              message: `Le code ${i.token} ne pourra plus être utilisé.`,
                              confirmLabel: 'Révoquer',
                            });
                            if (confirmed) revoke.mutate(i.id);
                          }}
                        >
                          <Trash2 size={16} />
                        </IconButton>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Inviter un membre"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" form="invite-form" loading={create.isPending}>
              Créer l’invitation
            </Button>
          </>
        }
      >
        <form id="invite-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => create.mutate(v))}>
          <Field label="E-mail de la personne" htmlFor="inv-email" required error={form.formState.errors.email?.message}>
            <input id="inv-email" type="email" className="input" {...form.register('email')} />
          </Field>
          <Field label="Rôle attribué" htmlFor="inv-role" required hint="Le rôle administrateur donne accès à toute la configuration de l’église.">
            <select id="inv-role" className="input" {...form.register('role')}>
              {ASSIGNABLE.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Validité" htmlFor="inv-days">
            <select id="inv-days" className="input" {...form.register('days')}>
              <option value={3}>3 jours</option>
              <option value={7}>7 jours</option>
              <option value={14}>14 jours</option>
              <option value={30}>30 jours</option>
            </select>
          </Field>
        </form>
      </Modal>
    </>
  );
};

// --------------------------------------------------------------------
const ACTION_LABELS: Record<string, string> = {
  'member.permissions_updated': 'Droits individuels modifiés',
  'member.added': 'Membre ajouté',
  'member.removed': 'Membre retiré',
  'member.role_updated': 'Rôle / statut modifié',
};

const HistoryTab: React.FC = () => {
  const { churchId } = useChurch();
  const q = useQuery({
    queryKey: qk.audit(churchId),
    queryFn: async () =>
      unwrap(
        await supabase
          .from('audit_logs')
          .select('*')
          .eq('church_id', churchId)
          .eq('entity_type', 'church_member')
          .order('created_at', { ascending: false })
          .limit(100),
      ) as AuditLog[],
  });
  if (q.isLoading) return <SkeletonRows rows={4} cols={2} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <EmptyState icon={<History size={26} />} title="Aucun changement enregistré" />;
  return (
    <div className="card">
      <div className="card-body">
        <ul className="timeline">
          {q.data.map((l) => {
            const md = (l.metadata ?? {}) as Record<string, string>;
            return (
              <li key={l.id}>
                <span className={`timeline-dot ${l.action === 'member.removed' ? 'danger' : l.action === 'member.added' ? 'gold' : ''}`} aria-hidden="true" />
                <div>
                  <strong>{ACTION_LABELS[l.action] ?? l.action}</strong>
                  <div className="timeline-meta">
                    {relativeTime(l.created_at)} · {formatDateTime(l.created_at)}
                  </div>
                  {l.action === 'member.permissions_updated' && Array.isArray(md.after) && (
                    <div className="timeline-meta">Restrictions · {CREATION_RIGHTS.filter(r => md.after.includes(r.id)).map(r => r.label).join(', ') || 'Aucune'}</div>
                  )}
                  {(md.old_role || md.new_role || md.role) && (
                    <div className="timeline-meta">
                      {md.old_role && md.new_role && md.old_role !== md.new_role && `Rôle : ${ROLE_LABELS[md.old_role as MemberRole] ?? md.old_role} → ${ROLE_LABELS[md.new_role as MemberRole] ?? md.new_role}. `}
                      {md.old_status && md.new_status && md.old_status !== md.new_status && `Statut : ${md.old_status} → ${md.new_status}. `}
                      {md.role && !md.new_role && `Rôle : ${ROLE_LABELS[md.role as MemberRole] ?? md.role}`}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};

const PERMISSION_ROWS: { label: string; roles: MemberRole[] }[] = [
  { label: 'Enregistrer une personne rencontrée', roles: ['member', 'group_leader', 'admin', 'super_admin'] },
  { label: 'Planifier un suivi (avec consentement)', roles: ['member', 'group_leader', 'admin', 'super_admin'] },
  { label: 'Déposer un compte rendu', roles: ['member', 'group_leader', 'admin', 'super_admin'] },
  { label: 'Exporter les données CSV', roles: ['admin', 'super_admin'] },
  { label: 'Créer des campagnes et des groupes', roles: ['group_leader', 'admin', 'super_admin'] },
  { label: 'Valider les comptes rendus', roles: ['admin', 'super_admin'] },
  { label: 'Gérer les membres et les rôles', roles: ['admin', 'super_admin'] },
  { label: 'Configurer l’église et les médias', roles: ['admin', 'super_admin'] },
];

const RolesTab: React.FC = () => (
  <div className="table-wrap">
    <table className="table">
      <caption className="sr-only">Matrice des droits par rôle</caption>
      <thead>
        <tr>
          <th>Droit</th>
          {(['member', 'group_leader', 'admin'] as MemberRole[]).map((r) => (
            <th key={r}>{ROLE_LABELS[r]}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {PERMISSION_ROWS.map((row) => (
          <tr key={row.label}>
            <td>{row.label}</td>
            {(['member', 'group_leader', 'admin'] as MemberRole[]).map((r) => (
              <td key={r}>{row.roles.includes(r) ? <Badge tone="success">Oui</Badge> : <Badge tone="neutral">Non</Badge>}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
