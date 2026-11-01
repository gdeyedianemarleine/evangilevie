import React, { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download, FileText } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { logSaasAudit, sqk } from '../../lib/saasData';
import { DataError, ilikeOr, PAGE_SIZE, rangeFor, unwrap } from '../../lib/postgrest';
import { SEVERITY, formatDateTime, labelOf } from '../../lib/format';
import { exportCsv } from '../../lib/csv';
import { useDebounce } from '../../lib/hooks';
import {
  Badge,
  Button,
  DescriptionList,
  EmptyState,
  ErrorState,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  SkeletonRows,
  Toolbar,
} from '../../components/ui';
import { useToast } from '../../components/Toast';
import type { SaasAuditLog } from '../../types';

export const AuditLogPage: React.FC = () => {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<SaasAuditLog | null>(null);
  const term = useDebounce(search);
  useEffect(() => setPage(1), [term, severity, from, to]);

  const build = (count = true) => {
    let q = supabase.from('saas_audit_logs').select('*', count ? { count: 'exact' } : undefined);
    const or = ilikeOr(['action', 'target_type', 'actor_email'], term);
    if (or) q = q.or(or);
    if (severity) q = q.eq('severity', severity);
    if (from) q = q.gte('created_at', from);
    if (to) q = q.lte('created_at', `${to}T23:59:59`);
    return q;
  };

  const list = useQuery({
    queryKey: [...sqk.audit, { term, severity, from, to, page }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const [a, b] = rangeFor(page);
      const res = await build().order('created_at', { ascending: false }).range(a, b);
      if (res.error) throw new DataError(res.error.message, res.error.code);
      return { rows: (res.data ?? []) as SaasAuditLog[], total: res.count ?? 0 };
    },
  });

  const onExport = async () => {
    try {
      const rows = unwrap(await build(false).order('created_at', { ascending: false }).limit(10000)) as SaasAuditLog[];
      exportCsv('journal-audit', rows, [
        { header: 'Date', value: (r) => r.created_at },
        { header: 'Action', value: (r) => r.action },
        { header: 'Cible', value: (r) => r.target_type },
        { header: 'ID cible', value: (r) => r.target_id },
        { header: 'Acteur', value: (r) => r.actor_email },
        { header: 'Gravité', value: (r) => r.severity },
        { header: 'Détails', value: (r) => JSON.stringify(r.details ?? {}) },
      ]);
      await logSaasAudit('audit.exported', 'saas_audit_log', null, { count: rows.length }, 'warning');
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Système"
        title="Journal d’audit"
        subtitle="Historique inaltérable des opérations d’administration (append-only)."
        actions={<Button variant="secondary" icon={<Download size={16} />} onClick={onExport}>Exporter CSV</Button>}
      />
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Action, cible, acteur…" />
        <Select
          label="Gravité"
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          options={[{ value: '', label: 'Toutes gravités' }, ...['info', 'warning', 'critical', 'danger'].map((s) => ({ value: s, label: labelOf(SEVERITY, s).label }))]}
        />
        <input type="date" className="input select-wrap" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Depuis le" />
        <input type="date" className="input select-wrap" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Jusqu’au" />
      </Toolbar>
      {list.isLoading ? (
        <SkeletonRows />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.rows.length ? (
        <EmptyState icon={<FileText size={26} />} title="Aucune entrée" />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table responsive">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Action</th>
                  <th>Cible</th>
                  <th>Acteur</th>
                  <th>Gravité</th>
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((l) => (
                  <tr key={l.id} className="clickable" tabIndex={0} onClick={() => setSelected(l)} onKeyDown={(e) => e.key === 'Enter' && setSelected(l)}>
                    <td data-label="Date" className="nowrap">
                      {formatDateTime(l.created_at)}
                    </td>
                    <td data-label="Action">
                      <code>{l.action}</code>
                    </td>
                    <td data-label="Cible">{l.target_type}</td>
                    <td data-label="Acteur">{l.actor_email ?? 'Système'}</td>
                    <td data-label="Gravité">
                      <Badge tone={labelOf(SEVERITY, l.severity).tone}>{labelOf(SEVERITY, l.severity).label}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={list.data.total} onChange={setPage} />
        </>
      )}
      <Modal open={!!selected} onClose={() => setSelected(null)} title="Détail de l’événement" size="lg">
        {selected && (
          <>
            <DescriptionList
              items={[
                { label: 'Date', value: formatDateTime(selected.created_at) },
                { label: 'Action', value: <code>{selected.action}</code> },
                { label: 'Cible', value: `${selected.target_type}${selected.target_id ? ` · ${selected.target_id}` : ''}` },
                { label: 'Acteur', value: selected.actor_email ?? selected.actor_id ?? 'Système' },
                { label: 'Adresse IP', value: selected.ip_address },
                { label: 'Agent', value: selected.user_agent },
              ]}
            />
            <pre className="code-block">{JSON.stringify(selected.details ?? {}, null, 2)}</pre>
          </>
        )}
      </Modal>
    </>
  );
};
