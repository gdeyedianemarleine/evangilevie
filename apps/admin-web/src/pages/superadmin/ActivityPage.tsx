import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, Building2, CreditCard, FileText, Headphones } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { sqk } from '../../lib/saasData';
import { unwrap } from '../../lib/postgrest';
import { SEVERITY, TX_STATUS, formatDateTime, formatMoney, labelOf, relativeTime } from '../../lib/format';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, SkeletonRows } from '../../components/ui';

interface Event {
  id: string;
  at: string;
  kind: 'audit' | 'church' | 'ticket' | 'payment';
  title: string;
  detail?: string;
  badge?: { label: string; tone: any };
}

async function loadActivity(): Promise<Event[]> {
  const [audit, churches, tickets, txs] = await Promise.all([
    supabase.from('saas_audit_logs').select('id, action, target_type, actor_email, severity, created_at').order('created_at', { ascending: false }).limit(30),
    supabase.from('churches').select('id, name, city, created_at').order('created_at', { ascending: false }).limit(10),
    supabase.from('saas_tickets').select('id, subject, ticket_number, created_at, church:churches(name)').order('created_at', { ascending: false }).limit(10),
    supabase.from('saas_transactions').select('id, reference, amount, currency, status, created_at, church:churches(name)').order('created_at', { ascending: false }).limit(10),
  ]);
  const ev: Event[] = [];
  (unwrap(audit) as any[]).forEach((a) =>
    ev.push({
      id: `a-${a.id}`,
      at: a.created_at,
      kind: 'audit',
      title: a.action,
      detail: `${a.target_type}${a.actor_email ? ` · par ${a.actor_email}` : ''}`,
      badge: labelOf(SEVERITY, a.severity),
    }),
  );
  (unwrap(churches) as any[]).forEach((c) => ev.push({ id: `c-${c.id}`, at: c.created_at, kind: 'church', title: `Nouvelle église : ${c.name}`, detail: c.city ?? undefined }));
  ((tickets.data ?? []) as any[]).forEach((t) =>
    ev.push({ id: `t-${t.id}`, at: t.created_at, kind: 'ticket', title: `Ticket ${t.ticket_number} : ${t.subject}`, detail: t.church?.name }),
  );
  ((txs.data ?? []) as any[]).forEach((t) =>
    ev.push({
      id: `p-${t.id}`,
      at: t.created_at,
      kind: 'payment',
      title: `Paiement ${formatMoney(t.amount, t.currency)}`,
      detail: `${t.church?.name ?? ''} · ${t.reference}`,
      badge: labelOf(TX_STATUS, t.status),
    }),
  );
  return ev.sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, 60);
}

const ICONS = {
  audit: <FileText size={16} />,
  church: <Building2 size={16} />,
  ticket: <Headphones size={16} />,
  payment: <CreditCard size={16} />,
};

export const ActivityPage: React.FC = () => {
  const q = useQuery({ queryKey: [...sqk.audit, 'activity'], queryFn: loadActivity, refetchInterval: 30_000 });
  return (
    <>
      <PageHeader
        eyebrow="Pilotage"
        title="Activité récente"
        subtitle="Flux consolidé : opérations d’administration, inscriptions, tickets et paiements (actualisé toutes les 30 s)."
        actions={
          <Button variant="secondary" onClick={() => q.refetch()} loading={q.isFetching}>
            Actualiser
          </Button>
        }
      />
      <Card>
        {q.isLoading ? (
          <SkeletonRows />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !q.data?.length ? (
          <EmptyState icon={<Activity size={26} />} title="Aucune activité" />
        ) : (
          <ul className="list-rows">
            {q.data.map((e) => (
              <li key={e.id}>
                <div className="cell-main">
                  <span className="kpi-icon" aria-hidden="true">
                    {ICONS[e.kind]}
                  </span>
                  <div>
                    <strong>{e.title}</strong>
                    <div className="cell-sub">
                      {e.detail && `${e.detail} · `}
                      <time dateTime={e.at} title={formatDateTime(e.at)}>
                        {relativeTime(e.at)}
                      </time>
                    </div>
                  </div>
                </div>
                {e.badge && <Badge tone={e.badge.tone}>{e.badge.label}</Badge>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
};
