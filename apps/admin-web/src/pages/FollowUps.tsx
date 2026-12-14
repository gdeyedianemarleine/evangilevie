import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, HeartHandshake, XCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useChurch } from '../context/AuthContext';
import { fetchMemberOptions, qk } from '../lib/api';
import { DataError, PAGE_SIZE, rangeFor } from '../lib/postgrest';
import { setFollowUpStatus } from '../lib/people';
import { FOLLOW_UP_ACTION, TASK_STATUS, formatDateTime, labelOf, personName } from '../lib/format';
import {
  Badge,
  EmptyState,
  ErrorState,
  IconButton,
  PageHeader,
  Pagination,
  Select,
  SkeletonRows,
  Tabs,
  Toolbar,
  useConfirm,
} from '../components/ui';
import { useToast } from '../components/Toast';
import { CompleteFollowUpModal } from './People';
import type { FollowUp } from '../types';

type Row = FollowUp & { person: { id: string; first_name: string | null; last_name: string | null; follow_up_status: string } | null };

export const FollowUps: React.FC = () => {
  const { churchId, userId, isChurchAdmin } = useChurch();
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [status, setStatus] = useState('pending');
  const [scope, setScope] = useState(isChurchAdmin ? 'all' : 'mine');
  const effectiveStatus = scope === 'overdue' ? 'pending' : status;
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [completing, setCompleting] = useState<FollowUp | null>(null);

  useEffect(() => setPage(1), [status, scope, action]);
  const members = useQuery({ queryKey: qk.memberOptions(churchId), queryFn: () => fetchMemberOptions(churchId) });
  const memberName = (id?: string | null) => (id ? members.data?.find((m) => m.user_id === id)?.label ?? 'Membre' : 'Non assigné');

  const list = useQuery({
    queryKey: [...qk.followUps(churchId), { status, scope, action, page }],
    placeholderData: keepPreviousData,
    refetchInterval: scope === 'overdue' ? 60_000 : false,
    queryFn: async () => {
      const [from, to] = rangeFor(page);
      let q = supabase
        .from('follow_ups')
        .select('*, person:evangelized_people(id, first_name, last_name, follow_up_status)', { count: 'exact' })
        .eq('church_id', churchId);
      if (effectiveStatus) q = q.eq('status', effectiveStatus);
      if (action) q = q.eq('action_type', action);
      if (scope === 'mine') q = q.eq('assigned_to', userId);
      if (scope === 'overdue') q = q.lt('scheduled_date', new Date().toISOString());
      const res = await q.order('scheduled_date', { ascending: effectiveStatus === 'pending' }).range(from, to);
      if (res.error) throw new DataError(res.error.message, res.error.code);
      return { rows: (res.data ?? []) as unknown as Row[], total: res.count ?? 0 };
    },
  });

  const refresh = () => {
    for (const queryKey of [qk.followUps(churchId), qk.people(churchId), ['person', churchId], ['dashboard', churchId]]) {
      qc.invalidateQueries({ queryKey });
    }
  };

  const cancel = useMutation({
    mutationFn: (id: string) => setFollowUpStatus(churchId, id, 'cancelled'),
    onSuccess: () => {
      toast.success('Suivi annulé.');
    },
    onSettled: refresh,
    onError: (e) => toast.error(e),
  });

  const onCancel = async (f: Row) => {
    const { confirmed } = await confirm({ title: 'Annuler ce suivi ?', message: 'Le suivi sera marqué comme annulé.', confirmLabel: 'Annuler le suivi' });
    if (confirmed) cancel.mutate(f.id);
  };

  const now = Date.now();

  return (
    <>
      <PageHeader
        eyebrow="Mission"
        title="Suivis & accompagnement"
        subtitle="Appels, messages et visites planifiés uniquement pour les personnes ayant donné leur consentement."
      />
      <Tabs
        value={scope}
        onChange={setScope}
        tabs={[
          { id: 'all', label: 'Tous' },
          { id: 'mine', label: 'Mes suivis' },
          { id: 'overdue', label: 'En retard' },
        ]}
      />
      <Toolbar>
        <Select
          label="Statut"
          value={effectiveStatus}
          disabled={scope === 'overdue'}
          onChange={(e) => setStatus(e.target.value)}
          options={[{ value: '', label: 'Tous les statuts' }, ...Object.entries(TASK_STATUS).map(([value, v]) => ({ value, label: v.label }))]}
        />
        <Select
          label="Type d’action"
          value={action}
          onChange={(e) => setAction(e.target.value)}
          options={[{ value: '', label: 'Toutes les actions' }, ...Object.entries(FOLLOW_UP_ACTION).map(([value, label]) => ({ value, label }))]}
        />
      </Toolbar>

      {list.isLoading ? (
        <SkeletonRows />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.rows.length ? (
        <EmptyState icon={<HeartHandshake size={26} />} title="Aucun suivi" description="Planifiez un suivi depuis la fiche d’une personne ayant donné son consentement." />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table responsive">
              <thead>
                <tr>
                  <th>Personne</th>
                  <th>Action</th>
                  <th>Date prévue</th>
                  <th>Assigné à</th>
                  <th>Statut</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((f) => {
                  const st = labelOf(TASK_STATUS, f.status);
                  const late = f.status === 'pending' && new Date(f.scheduled_date).getTime() < now;
                  const blocked = f.person && ['stopped_by_person', 'to_delete'].includes(f.person.follow_up_status);
                  const mine = isChurchAdmin || f.assigned_to === userId;
                  return (
                    <tr key={f.id}>
                      <td data-label="Personne">
                        <Link className="cell-main" to={`/people?id=${f.person_id}`}>
                          <strong>{personName(f.person)}</strong>
                        </Link>
                      </td>
                      <td data-label="Action">{FOLLOW_UP_ACTION[f.action_type] ?? f.action_type}</td>
                      <td data-label="Date" className="nowrap">
                        {formatDateTime(f.scheduled_date)}{' '}
                        {late && (
                          <Badge tone="warning">
                            <AlertCircle size={12} /> En retard
                          </Badge>
                        )}
                      </td>
                      <td data-label="Assigné">{memberName(f.assigned_to)}</td>
                      <td data-label="Statut">
                        <Badge tone={st.tone}>{st.label}</Badge> {blocked && <Badge tone="danger">Contact bloqué</Badge>}
                      </td>
                      <td className="row-actions">
                        {f.status === 'pending' && mine && (
                          <>
                            <IconButton label="Marquer réalisé" disabled={!!blocked} onClick={() => setCompleting(f)}>
                              <CheckCircle2 size={16} />
                            </IconButton>
                            <IconButton label="Annuler le suivi" tone="danger" onClick={() => onCancel(f)}>
                              <XCircle size={16} />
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
          <Pagination page={page} pageSize={PAGE_SIZE} total={list.data.total} onChange={setPage} />
        </>
      )}
      <CompleteFollowUpModal
        followUp={completing}
        onClose={() => setCompleting(null)}
        onDone={refresh}
      />
    </>
  );
};
