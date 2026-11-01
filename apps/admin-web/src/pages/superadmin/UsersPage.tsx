import React, { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PauseCircle, PlayCircle, ShieldCheck, Users } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { logSaasAudit, sqk } from '../../lib/saasData';
import { DataError, ilikeOr, PAGE_SIZE, rangeFor, unwrap } from '../../lib/postgrest';
import { MEMBER_STATUS, formatDate, labelOf } from '../../lib/format';
import { ROLE_LABELS } from '../../lib/permissions';
import { useDebounce } from '../../lib/hooks';
import { Avatar, Badge, EmptyState, ErrorState, IconButton, Notice, PageHeader, Pagination, SearchInput, SkeletonRows, Toolbar, useConfirm } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';

interface UserRow {
  id: string;
  email: string;
  full_name: string | null;
  created_at: string;
  church_members: { id: string; role: string; status: string; church: { id: string; name: string } | null }[];
}

export const UsersPage: React.FC = () => {
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const term = useDebounce(search);
  useEffect(() => setPage(1), [term]);

  const admins = useQuery({
    queryKey: sqk.superAdmins,
    queryFn: async () => unwrap(await supabase.from('saas_super_admins').select('user_id, role, is_active')) as { user_id: string; role: string; is_active: boolean }[],
  });
  const list = useQuery({
    queryKey: [...sqk.users, { term, page }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const [a, b] = rangeFor(page);
      // Minimisation : ni téléphone ni avatar ne sont chargés.
      let q = supabase
        .from('profiles')
        .select('id, email, full_name, created_at, church_members(id, role, status, church:churches(id, name))', { count: 'exact' });
      const or = ilikeOr(['full_name', 'email'], term);
      if (or) q = q.or(or);
      const res = await q.order('created_at', { ascending: false }).range(a, b);
      if (res.error) throw new DataError(res.error.message, res.error.code);
      return { rows: (res.data ?? []) as unknown as UserRow[], total: res.count ?? 0 };
    },
  });

  const setStatus = useMutation({
    mutationFn: async ({ membershipId, status, reason }: { membershipId: string; status: 'active' | 'suspended'; reason?: string }) => {
      const rows = unwrap(await supabase.from('church_members').update({ status }).eq('id', membershipId).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Action refusée.', '42501');
      await logSaasAudit(status === 'suspended' ? 'membership.suspended' : 'membership.reactivated', 'church_member', membershipId, { reason }, status === 'suspended' ? 'warning' : 'info');
    },
    onSuccess: () => {
      toast.success('Adhésion mise à jour.');
      qc.invalidateQueries({ queryKey: sqk.users });
    },
    onError: (e) => toast.error(e),
  });

  const saRole = (id: string) => admins.data?.find((a) => a.user_id === id && a.is_active)?.role;

  return (
    <>
      <PageHeader eyebrow="Organisations" title="Utilisateurs" subtitle="Comptes et rattachements aux églises. Les données de contact ne sont pas affichées (minimisation)." />
      <Notice tone="info">
        Pas d’impersonation : pour assister une église, passez par un ticket de support et la procédure documentée.
      </Notice>
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Nom ou e-mail…" />
      </Toolbar>
      {list.isLoading ? (
        <SkeletonRows />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.rows.length ? (
        <EmptyState icon={<Users size={26} />} title="Aucun utilisateur" />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table responsive">
              <thead>
                <tr>
                  <th>Utilisateur</th>
                  <th>Églises & rôles</th>
                  <th>Inscrit le</th>
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((u) => (
                  <tr key={u.id}>
                    <td data-label="Utilisateur">
                      <div className="cell-main">
                        <Avatar name={u.full_name || u.email} size={32} />
                        <div>
                          <strong>
                            {u.full_name || '—'}{' '}
                            {saRole(u.id) && (
                              <Badge tone="gold">
                                <ShieldCheck size={12} /> {saRole(u.id)}
                              </Badge>
                            )}
                          </strong>
                          <span className="cell-sub">{u.email}</span>
                        </div>
                      </div>
                    </td>
                    <td data-label="Églises">
                      {u.church_members.length === 0 ? (
                        <span className="muted">Aucune</span>
                      ) : (
                        <ul className="plain-list">
                          {u.church_members.map((m) => (
                            <li key={m.id} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                              <span>{m.church?.name ?? 'Église'}</span>
                              <Badge>{ROLE_LABELS[m.role as keyof typeof ROLE_LABELS] ?? m.role}</Badge>
                              <Badge tone={labelOf(MEMBER_STATUS, m.status).tone}>{labelOf(MEMBER_STATUS, m.status).label}</Badge>
                              {u.id !== user?.id &&
                                (m.status === 'suspended' ? (
                                  <IconButton label="Réactiver l’adhésion" onClick={() => setStatus.mutate({ membershipId: m.id, status: 'active' })}>
                                    <PlayCircle size={15} />
                                  </IconButton>
                                ) : (
                                  <IconButton
                                    label="Suspendre l’adhésion"
                                    tone="danger"
                                    onClick={async () => {
                                      const { confirmed, reason } = await confirm({
                                        title: 'Suspendre cette adhésion ?',
                                        message: `${u.full_name || u.email} perdra l’accès à ${m.church?.name ?? 'cette église'}.`,
                                        confirmLabel: 'Suspendre',
                                        withReason: { label: 'Motif', required: true },
                                      });
                                      if (confirmed) setStatus.mutate({ membershipId: m.id, status: 'suspended', reason });
                                    }}
                                  >
                                    <PauseCircle size={15} />
                                  </IconButton>
                                ))}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td data-label="Inscrit le">{formatDate(u.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={list.data.total} onChange={setPage} />
        </>
      )}
    </>
  );
};
