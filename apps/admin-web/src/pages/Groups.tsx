import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Archive, ArchiveRestore, MapPin, Pencil, Plus, UsersRound } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useChurch } from '../context/AuthContext';
import { fetchMemberOptions, logChurchAudit, qk } from '../lib/api';
import { DataError, unwrap } from '../lib/postgrest';
import { formatDate, formatNumber } from '../lib/format';
import { useDebounce } from '../lib/hooks';
import { countBy } from '../lib/saasData';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Modal,
  Notice,
  PageHeader,
  SearchInput,
  SkeletonRows,
  Tabs,
  Toolbar,
  useConfirm,
} from '../components/ui';
import { useToast } from '../components/Toast';
import type { EvangelismGroup } from '../types';

export const Groups: React.FC = () => {
  const { churchId, permissions, isChurchAdmin, userId } = useChurch();
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [tab, setTab] = useState('active');
  const [search, setSearch] = useState('');
  const term = useDebounce(search, 200).toLowerCase();
  const [editing, setEditing] = useState<EvangelismGroup | 'new' | null>(null);

  const members = useQuery({ queryKey: qk.memberOptions(churchId), queryFn: () => fetchMemberOptions(churchId) });
  const q = useQuery({
    queryKey: qk.groups(churchId),
    queryFn: async () => {
      const [groups, people, breakdown] = await Promise.all([
        supabase.from('evangelism_groups').select('*').eq('church_id', churchId).order('name'),
        supabase.from('evangelized_people').select('group_id').eq('church_id', churchId).not('group_id', 'is', null).limit(10000),
        supabase.rpc('get_group_breakdown', { p_church_id: churchId }),
      ]);
      // RPC get_group_breakdown si déployée (compteurs agrégés), sinon comptage direct.
      const rows = breakdown.error ? null : ((breakdown.data ?? []) as { group_id: string; members_count: number; encounters_count: number }[]);
      return {
        groups: unwrap(groups) as EvangelismGroup[],
        encounters: rows
          ? Object.fromEntries(rows.map((r) => [r.group_id, Number(r.encounters_count)]))
          : countBy((people.data ?? []) as { group_id: string }[], (p) => p.group_id),
        members: rows ? Object.fromEntries(rows.map((r) => [r.group_id, Number(r.members_count)])) : null,
      };
    },
  });

  const rows = useMemo(
    () =>
      (q.data?.groups ?? [])
        .filter((g) => (tab === 'active' ? g.is_active : !g.is_active))
        .filter((g) => !term || `${g.name} ${g.target_area ?? ''}`.toLowerCase().includes(term)),
    [q.data, tab, term],
  );
  const leaderName = (id?: string | null) => (id ? members.data?.find((m) => m.user_id === id)?.label ?? 'Membre' : 'Aucun responsable');

  const toggle = useMutation({
    mutationFn: async (g: EvangelismGroup) => {
      const res = unwrap(
        await supabase.from('evangelism_groups').update({ is_active: !g.is_active }).eq('id', g.id).eq('church_id', churchId).select('id'),
      ) as unknown[];
      if (!res.length) throw new DataError('Action réservée aux administrateurs et au responsable du groupe.', '42501');
      await logChurchAudit(churchId, g.is_active ? 'group.archived' : 'group.restored', 'evangelism_group', g.id);
    },
    onSuccess: (_, g) => {
      toast.success(g.is_active ? 'Groupe archivé.' : 'Groupe réactivé.');
      qc.invalidateQueries({ queryKey: qk.groups(churchId) });
    },
    onError: (e) => toast.error(e),
  });

  const total = q.data?.groups.length ?? 0;
  const activeCount = q.data?.groups.filter((g) => g.is_active).length ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Mission"
        title="Groupes d’évangélisation"
        subtitle="Équipes, responsables et secteurs couverts."
        actions={
          permissions.createGroup && (
            <Button icon={<Plus size={16} />} onClick={() => setEditing('new')}>
              Nouveau groupe
            </Button>
          )
        }
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'active', label: 'Actifs', count: activeCount },
          { id: 'archived', label: 'Archivés', count: total - activeCount },
        ]}
      />
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Nom du groupe, secteur…" />
      </Toolbar>

      {q.isLoading ? (
        <SkeletonRows />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<UsersRound size={26} />}
          title={tab === 'active' ? 'Aucun groupe actif' : 'Aucun groupe archivé'}
          action={permissions.createGroup && tab === 'active' && <Button icon={<Plus size={16} />} onClick={() => setEditing('new')}>Créer un groupe</Button>}
        />
      ) : (
        <div className="table-wrap">
          <table className="table responsive">
            <thead>
              <tr>
                <th>Groupe</th>
                <th>Responsable</th>
                <th>Secteur</th>
                <th>Membres</th>
                <th>Rencontres</th>
                <th>Créé le</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((g) => {
                const canManage = isChurchAdmin || g.leader_id === userId;
                return (
                  <tr key={g.id}>
                    <td data-label="Groupe">
                      <strong>{g.name}</strong>
                      {g.description && <span className="cell-sub truncate" style={{ display: 'block' }}>{g.description}</span>}
                    </td>
                    <td data-label="Responsable">{leaderName(g.leader_id)}</td>
                    <td data-label="Secteur">
                      {g.target_area ? (
                        <>
                          <MapPin size={12} /> {g.target_area}
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td data-label="Membres">{q.data?.members ? formatNumber(q.data.members[g.id] ?? 0) : '—'}</td>
                    <td data-label="Rencontres">
                      <Badge tone="primary">{formatNumber(q.data?.encounters[g.id] ?? 0)}</Badge>
                    </td>
                    <td data-label="Créé le">{formatDate(g.created_at)}</td>
                    <td className="row-actions">
                      {canManage && (
                        <>
                          <IconButton label={`Modifier ${g.name}`} onClick={() => setEditing(g)}>
                            <Pencil size={16} />
                          </IconButton>
                          <IconButton
                            label={g.is_active ? 'Archiver' : 'Réactiver'}
                            tone={g.is_active ? 'danger' : 'default'}
                            disabled={toggle.isPending}
                            onClick={async () => {
                              if (g.is_active) {
                                const { confirmed } = await confirm({
                                  title: `Archiver « ${g.name} » ?`,
                                  message: 'Le groupe n’apparaîtra plus dans les listes actives. Ses fiches sont conservées.',
                                  confirmLabel: 'Archiver',
                                });
                                if (!confirmed) return;
                              }
                              toggle.mutate(g);
                            }}
                          >
                            {g.is_active ? <Archive size={16} /> : <ArchiveRestore size={16} />}
                          </IconButton>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && (editing !== 'new' || permissions.createGroup) && <GroupFormModal group={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
};

const groupSchema = z.object({
  name: z.string().trim().min(2, '2 caractères minimum.').max(255),
  description: z.string().trim().max(1000).optional(),
  leader_id: z.string().optional(),
  target_area: z.string().trim().max(255).optional(),
});

const GroupFormModal: React.FC<{ group?: EvangelismGroup; onClose: () => void }> = ({ group, onClose }) => {
  const { churchId } = useChurch();
  const toast = useToast();
  const qc = useQueryClient();
  const members = useQuery({ queryKey: qk.memberOptions(churchId), queryFn: () => fetchMemberOptions(churchId) });
  const form = useForm<z.infer<typeof groupSchema>>({
    resolver: zodResolver(groupSchema),
    defaultValues: {
      name: group?.name ?? '',
      description: group?.description ?? '',
      leader_id: group?.leader_id ?? '',
      target_area: group?.target_area ?? '',
    },
  });
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof groupSchema>) => {
      const payload = { name: v.name, description: v.description || null, leader_id: v.leader_id || null, target_area: v.target_area || null };
      if (group) {
        const rows = unwrap(await supabase.from('evangelism_groups').update(payload).eq('id', group.id).eq('church_id', churchId).select('id')) as unknown[];
        if (!rows.length) throw new DataError('Modification refusée.', '42501');
      } else {
        unwrap(await supabase.from('evangelism_groups').insert({ ...payload, church_id: churchId }));
      }
    },
    onSuccess: () => {
      toast.success(group ? 'Groupe mis à jour.' : 'Groupe créé.');
      qc.invalidateQueries({ queryKey: qk.groups(churchId) });
      qc.invalidateQueries({ queryKey: ['dashboard', churchId] });
      onClose();
    },
    onError: (e) => toast.error(e),
  });
  const errors = form.formState.errors;
  return (
    <Modal
      open
      onClose={onClose}
      title={group ? 'Modifier le groupe' : 'Nouveau groupe'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="group-form" loading={m.isPending}>
            Enregistrer
          </Button>
        </>
      }
    >
      <form id="group-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        <Field label="Nom" htmlFor="g-name" required error={errors.name?.message}>
          <input id="g-name" className="input" {...form.register('name')} />
        </Field>
        <div className="grid-2">
          <Field label="Responsable" htmlFor="g-leader">
            <select id="g-leader" className="input" {...form.register('leader_id')}>
              <option value="">Aucun</option>
              {(members.data ?? []).map((mm) => (
                <option key={mm.user_id} value={mm.user_id}>
                  {mm.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Secteur ciblé" htmlFor="g-area">
            <input id="g-area" className="input" {...form.register('target_area')} />
          </Field>
        </div>
        <Field label="Description" htmlFor="g-desc">
          <textarea id="g-desc" className="input" rows={3} {...form.register('description')} />
        </Field>
        <Notice tone="info">
          L’affectation des membres aux équipes (table <code>group_members</code>) se fait depuis l’application mobile ; le nombre de membres
          est affiché ici via <code>get_group_breakdown</code>.
        </Notice>
      </form>
    </Modal>
  );
};
