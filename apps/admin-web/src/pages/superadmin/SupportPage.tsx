import React, { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Headphones } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { logSaasAudit, sqk } from '../../lib/saasData';
import { DataError, ilikeOr, PAGE_SIZE, rangeFor, unwrap } from '../../lib/postgrest';
import { PRIORITY, TICKET_STATUS, formatDateTime, labelOf, relativeTime } from '../../lib/format';
import { useDebounce } from '../../lib/hooks';
import { useAuth } from '../../context/AuthContext';
import {
  Badge,
  Button,
  DescriptionList,
  EmptyState,
  ErrorState,
  Field,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  SkeletonRows,
  Toolbar,
} from '../../components/ui';
import { useToast } from '../../components/Toast';
import type { SaasTicket } from '../../types';

const STATUSES = ['open', 'in_progress', 'waiting_on_church', 'resolved', 'closed'];

export const SupportPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('open');
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<SaasTicket | null>(null);
  const term = useDebounce(search);
  useEffect(() => setPage(1), [term, status, priority]);

  const list = useQuery({
    queryKey: [...sqk.tickets, { term, status, priority, page }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const [a, b] = rangeFor(page);
      let q = supabase.from('saas_tickets').select('*, church:churches(id, name)', { count: 'exact' });
      const or = ilikeOr(['subject', 'ticket_number'], term);
      if (or) q = q.or(or);
      if (status) q = q.eq('status', status);
      if (priority) q = q.eq('priority', priority);
      const res = await q.order('created_at', { ascending: false }).range(a, b);
      if (res.error) throw new DataError(res.error.message, res.error.code);
      return { rows: (res.data ?? []) as SaasTicket[], total: res.count ?? 0 };
    },
  });

  return (
    <>
      <PageHeader eyebrow="Support" title="Demandes de support" subtitle="Traitement des tickets soumis par les églises." />
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Sujet ou numéro…" />
        <Select
          label="Statut"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[{ value: '', label: 'Tous statuts' }, ...STATUSES.map((s) => ({ value: s, label: labelOf(TICKET_STATUS, s).label }))]}
        />
        <Select
          label="Priorité"
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          options={[{ value: '', label: 'Toutes priorités' }, ...['low', 'medium', 'high', 'urgent'].map((s) => ({ value: s, label: labelOf(PRIORITY, s).label }))]}
        />
      </Toolbar>
      {list.isLoading ? (
        <SkeletonRows />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.rows.length ? (
        <EmptyState icon={<Headphones size={26} />} title="Aucun ticket" />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table responsive">
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Église</th>
                  <th>Priorité</th>
                  <th>Statut</th>
                  <th>Créé</th>
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((t) => (
                  <tr key={t.id} className="clickable" onClick={() => setSelected(t)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSelected(t)}>
                    <td data-label="Ticket">
                      <strong>{t.subject}</strong>
                      <span className="cell-sub" style={{ display: 'block' }}>
                        <code>{t.ticket_number}</code>
                      </span>
                    </td>
                    <td data-label="Église">{t.church?.name ?? '—'}</td>
                    <td data-label="Priorité">
                      <Badge tone={labelOf(PRIORITY, t.priority).tone}>{labelOf(PRIORITY, t.priority).label}</Badge>
                    </td>
                    <td data-label="Statut">
                      <Badge tone={labelOf(TICKET_STATUS, t.status).tone}>{labelOf(TICKET_STATUS, t.status).label}</Badge>
                    </td>
                    <td data-label="Créé" title={formatDateTime(t.created_at)}>
                      {relativeTime(t.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={list.data.total} onChange={setPage} />
        </>
      )}
      {selected && <TicketDrawer ticket={selected} onClose={() => setSelected(null)} />}
    </>
  );
};

const schema = z.object({
  status: z.string(),
  priority: z.string(),
  internal_notes: z.string().trim().max(5000).optional(),
  resolution_summary: z.string().trim().max(5000).optional(),
  assign_me: z.boolean(),
});

const TicketDrawer: React.FC<{ ticket: SaasTicket; onClose: () => void }> = ({ ticket, onClose }) => {
  const toast = useToast();
  const qc = useQueryClient();
  const { user } = useAuth();
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      status: ticket.status,
      priority: ticket.priority,
      internal_notes: ticket.internal_notes ?? '',
      resolution_summary: ticket.resolution_summary ?? '',
      assign_me: ticket.assigned_to === user?.id,
    },
  });
  const status = form.watch('status');
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof schema>) => {
      if (['resolved', 'closed'].includes(v.status) && !v.resolution_summary) throw new DataError('Indiquez une synthèse de résolution.');
      const patch: Record<string, unknown> = {
        status: v.status,
        priority: v.priority,
        internal_notes: v.internal_notes || null,
        resolution_summary: v.resolution_summary || null,
        assigned_to: v.assign_me ? user?.id : ticket.assigned_to === user?.id ? null : ticket.assigned_to,
        updated_at: new Date().toISOString(),
      };
      if (['resolved', 'closed'].includes(v.status) && !ticket.resolved_at) patch.resolved_at = new Date().toISOString();
      const rows = unwrap(await supabase.from('saas_tickets').update(patch).eq('id', ticket.id).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Action refusée.', '42501');
      await logSaasAudit('ticket.updated', 'saas_ticket', ticket.id, { number: ticket.ticket_number, status: v.status, priority: v.priority });
    },
    onSuccess: () => {
      toast.success('Ticket mis à jour.');
      qc.invalidateQueries({ queryKey: sqk.tickets });
      qc.invalidateQueries({ queryKey: sqk.metrics });
      onClose();
    },
    onError: (e) => toast.error(e),
  });
  return (
    <Modal
      open
      onClose={onClose}
      variant="drawer"
      title={ticket.subject}
      description={`${ticket.ticket_number} · ${ticket.church?.name ?? ''}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Fermer
          </Button>
          <Button type="submit" form="ticket-edit" loading={m.isPending}>
            Enregistrer
          </Button>
        </>
      }
    >
      <DescriptionList
        items={[
          { label: 'Catégorie', value: ticket.category },
          { label: 'Ouvert le', value: formatDateTime(ticket.created_at) },
          { label: 'Résolu le', value: formatDateTime(ticket.resolved_at) },
          { label: 'Description', value: <span style={{ whiteSpace: 'pre-wrap' }}>{ticket.description}</span> },
        ]}
      />
      <form id="ticket-edit" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        <div className="grid-2">
          <Field label="Statut" htmlFor="tk-status">
            <select id="tk-status" className="input" {...form.register('status')}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {labelOf(TICKET_STATUS, s).label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Priorité" htmlFor="tk-prio">
            <select id="tk-prio" className="input" {...form.register('priority')}>
              {['low', 'medium', 'high', 'urgent'].map((s) => (
                <option key={s} value={s}>
                  {labelOf(PRIORITY, s).label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <label className="check">
          <input type="checkbox" {...form.register('assign_me')} /> <span>M’assigner ce ticket</span>
        </label>
        <Field label="Notes internes" htmlFor="tk-notes" hint="Non visibles par l’église.">
          <textarea id="tk-notes" className="input" rows={3} {...form.register('internal_notes')} />
        </Field>
        <Field label="Réponse / synthèse de résolution" htmlFor="tk-res" required={['resolved', 'closed'].includes(status)} hint="Visible par l’église.">
          <textarea id="tk-res" className="input" rows={3} {...form.register('resolution_summary')} />
        </Field>
      </form>
    </Modal>
  );
};
