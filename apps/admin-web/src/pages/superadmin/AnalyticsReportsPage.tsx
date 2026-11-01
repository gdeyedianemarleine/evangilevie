import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { bucketByMonth, countBy, sqk } from '../../lib/saasData';
import { unwrap } from '../../lib/postgrest';
import { formatMoney } from '../../lib/format';
import { exportCsv } from '../../lib/csv';
import { AreaChart, BarChart, HBarList } from '../../components/Charts';
import { Button, Card, ErrorState, PageHeader, Skeleton } from '../../components/ui';
import { useToast } from '../../components/Toast';

const CATEGORY: Record<string, string> = {
  support: 'Assistance',
  billing: 'Facturation',
  streaming: 'Streaming',
  access: 'Accès',
  data: 'Données',
  technical: 'Technique',
  feature_request: 'Suggestion',
  incident: 'Incident',
  onboarding: 'Démarrage',
  other: 'Autre',
};

async function load() {
  const [churches, profiles, txs, tickets] = await Promise.all([
    supabase.from('churches').select('created_at, country').limit(20000),
    supabase.from('profiles').select('created_at').limit(50000),
    supabase.from('saas_transactions').select('amount, currency, status, paid_at, created_at').limit(20000),
    supabase.from('saas_tickets').select('category, created_at').limit(20000),
  ]);
  return {
    churches: unwrap(churches) as { created_at: string; country: string | null }[],
    profiles: unwrap(profiles) as { created_at: string }[],
    txs: (txs.error ? [] : txs.data ?? []) as { amount: number; currency: string; status: string; paid_at: string | null; created_at: string }[],
    tickets: (tickets.error ? [] : tickets.data ?? []) as { category: string; created_at: string }[],
  };
}

export const AnalyticsReportsPage: React.FC = () => {
  const toast = useToast();
  const q = useQuery({ queryKey: [...sqk.overview, 'analytics'], queryFn: load });
  const d = q.data;

  const months = d ? bucketByMonth(d.churches, (c) => c.created_at) : [];
  // Croissance cumulée : base = églises créées avant la fenêtre de 12 mois.
  const windowStart = new Date();
  windowStart.setMonth(windowStart.getMonth() - 11, 1);
  windowStart.setHours(0, 0, 0, 0);
  let running = d ? d.churches.filter((c) => new Date(c.created_at) < windowStart).length : 0;
  const cumulative = months.map((m) => ({ label: m.label, value: (running += m.value) }));
  const users = d ? bucketByMonth(d.profiles, (p) => p.created_at) : [];
  const revenue = d
    ? bucketByMonth(
        d.txs.filter((t) => ['successful', 'completed'].includes(t.status) && t.currency === 'XOF'),
        (t) => t.paid_at ?? t.created_at,
        (t) => Number(t.amount),
      )
    : [];
  const countries = d
    ? Object.entries(countBy(d.churches, (c) => c.country ?? 'Non renseigné'))
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 8)
    : [];
  const tickets = d
    ? Object.entries(countBy(d.tickets, (t) => CATEGORY[t.category] ?? t.category))
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value)
    : [];

  const onExport = () => {
    try {
      exportCsv(
        'statistiques-mensuelles',
        months.map((m, i) => ({ mois: m.key, label: m.label, eglises: m.value, cumul: cumulative[i]?.value, utilisateurs: users[i]?.value, revenus_xof: revenue[i]?.value })),
        [
          { header: 'Mois', value: (r) => r.label },
          { header: 'Nouvelles églises', value: (r) => r.eglises },
          { header: 'Églises (cumul)', value: (r) => r.cumul },
          { header: 'Nouveaux utilisateurs', value: (r) => r.utilisateurs },
          { header: 'Revenus XOF', value: (r) => r.revenus_xof },
        ],
      );
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Commercial"
        title="Statistiques agrégées"
        subtitle="Tendances sur 12 mois, sans donnée nominative."
        actions={<Button variant="secondary" icon={<Download size={16} />} onClick={onExport} disabled={!d}>Exporter CSV</Button>}
      />
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      <div className="grid-2" style={{ marginBottom: 20 }}>
        <Card title="Églises (cumul)">{q.isLoading ? <Skeleton height={200} /> : <AreaChart data={cumulative} label="Nombre cumulé d’églises" />}</Card>
        <Card title="Nouveaux utilisateurs / mois">{q.isLoading ? <Skeleton height={200} /> : <BarChart data={users} label="Nouveaux utilisateurs par mois" />}</Card>
      </div>
      <div className="grid-2" style={{ marginBottom: 20 }}>
        <Card title="Revenus encaissés (XOF)" subtitle={d ? `Total 12 mois : ${formatMoney(revenue.reduce((s, r) => s + r.value, 0), 'XOF')}` : undefined}>
          {q.isLoading ? <Skeleton height={200} /> : <BarChart data={revenue} label="Revenus mensuels" color="var(--chart-3)" />}
        </Card>
        <Card title="Églises par pays">{q.isLoading ? <Skeleton height={160} /> : <HBarList data={countries} label="Églises par pays" color="var(--chart-2)" />}</Card>
      </div>
      <Card title="Demandes de support par catégorie">
        {q.isLoading ? <Skeleton height={120} /> : tickets.length ? <HBarList data={tickets} label="Tickets par catégorie" color="var(--chart-4)" /> : <p className="muted">Aucun ticket.</p>}
      </Card>
    </>
  );
};
