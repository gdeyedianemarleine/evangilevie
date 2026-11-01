import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Database, RefreshCw, Server, Timer } from 'lucide-react';
import { checkSupabaseHealth } from '../../lib/supabaseHealth';
import { sqk } from '../../lib/saasData';
import { formatDateTime, formatNumber } from '../../lib/format';
import { HBarList } from '../../components/Charts';
import { Badge, BadgeTone, Button, Card, ErrorState, KpiCard, Notice, PageHeader, SkeletonRows } from '../../components/ui';

const STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  ok: { label: 'Disponible', tone: 'success' },
  missing: { label: 'Migration absente', tone: 'warning' },
  denied: { label: 'Accès refusé', tone: 'danger' },
  error: { label: 'Erreur', tone: 'danger' },
};

export const InfrastructurePage: React.FC = () => {
  const q = useQuery({ queryKey: sqk.health, queryFn: checkSupabaseHealth, staleTime: 0 });
  const d = q.data;
  const ok = d?.tables.filter((t) => t.status === 'ok').length ?? 0;
  const avg = d && d.tables.length ? Math.round(d.tables.reduce((s, t) => s + t.latencyMs, 0) / d.tables.length) : 0;

  return (
    <>
      <PageHeader
        eyebrow="Système"
        title="Infrastructure"
        subtitle="Disponibilité de l’API Supabase et présence des tables attendues par les migrations."
        actions={
          <Button variant="secondary" icon={<RefreshCw size={16} />} loading={q.isFetching} onClick={() => q.refetch()}>
            Relancer le diagnostic
          </Button>
        }
      />
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {d?.errorMessage && <Notice tone="danger">{d.errorMessage}</Notice>}
      <div className="kpi-grid">
        <KpiCard label="API Supabase" value={d ? (d.isConnected ? 'En ligne' : 'Hors ligne') : '—'} icon={<Server size={18} />} loading={q.isLoading} tone={d?.isConnected ? 'success' : 'danger'} />
        <KpiCard label="Tables disponibles" value={d ? `${ok} / ${d.tables.length}` : '—'} icon={<Database size={18} />} loading={q.isLoading} />
        <KpiCard label="Latence moyenne" value={`${formatNumber(avg)} ms`} icon={<Timer size={18} />} loading={q.isLoading} tone="gold" />
        <KpiCard label="Latence auth" value={d?.authLatencyMs != null ? `${d.authLatencyMs} ms` : '—'} loading={q.isLoading} tone="midnight" />
      </div>
      <div className="split">
        <Card title="Tables" subtitle={d ? `Vérifié le ${formatDateTime(d.checkedAt)}` : undefined}>
          {q.isLoading ? (
            <SkeletonRows rows={6} cols={3} />
          ) : (
            <div className="table-wrap">
              <table className="table responsive">
                <thead>
                  <tr>
                    <th>Table</th>
                    <th>État</th>
                    <th>Latence</th>
                  </tr>
                </thead>
                <tbody>
                  {d?.tables.map((t) => (
                    <tr key={t.table}>
                      <td data-label="Table">
                        <code>{t.table}</code>
                      </td>
                      <td data-label="État">
                        <Badge tone={STATUS[t.status].tone}>{STATUS[t.status].label}</Badge>
                      </td>
                      <td data-label="Latence">{t.latencyMs} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title="Latence par table (ms)">
          {q.isLoading ? (
            <SkeletonRows rows={4} cols={2} />
          ) : (
            <HBarList
              data={(d?.tables ?? []).map((t) => ({ label: t.table, value: t.latencyMs })).sort((a, b) => b.value - a.value).slice(0, 10)}
              label="Latence par table"
              color="var(--chart-3)"
              format={(n) => `${n}`}
            />
          )}
        </Card>
      </div>
    </>
  );
};
