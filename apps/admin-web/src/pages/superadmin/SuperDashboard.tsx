import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowUpRight,
  Boxes,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Filter,
  Globe2,
  Headphones,
  Hourglass,
  Layers,
  Radio,
  Receipt,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  TriangleAlert,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { bucketByMonth, countBy, fetchPlatformMetrics, sqk } from '../../lib/saasData';
import { unwrap } from '../../lib/postgrest';
import { PRIORITY, SEVERITY, SUB_STATUS, TICKET_STATUS, formatMoney, formatNumber, labelOf, relativeTime } from '../../lib/format';
import { BarChart, DonutChart, HBarList, chartColor } from '../../components/Charts';
import { Badge, Card, ErrorState, KpiCard, PageHeader, Skeleton, Unavailable } from '../../components/ui';
import type { SaasAlert, SaasTicket } from '../../types';

import { CurrencyMode, Payment, PeriodFilter, periods, revenueSeries, revenueStart } from '../../lib/revenue';

async function loadRevenue(currency: CurrencyMode, period: PeriodFilter, signal: AbortSignal) {
  const now = new Date();
  const since = revenueStart(period, now)?.toISOString();
  const rows: Payment[] = [];
  // La limite PostgREST peut être plus basse que la taille de page demandée.
  for (;;) {
    let query = supabase.from('saas_transactions')
      .select('amount,currency,status,paid_at,created_at', { count: 'exact' })
      .eq('currency', currency).in('status', ['successful', 'completed']);
    if (since) query = query.or(`paid_at.gte.${since},and(paid_at.is.null,created_at.gte.${since})`);
    const result = await query.order('id').range(rows.length, rows.length + 499).abortSignal(signal);
    const page = unwrap(result) as Payment[];
    rows.push(...page);
    if (!page.length || rows.length >= (result.count ?? rows.length)) break;
  }
  return revenueSeries(rows, currency, period, now);
}

async function loadOverview() {
  const [churches, subs, alerts, tickets] = await Promise.all([
    supabase.from('churches').select('id, plan, is_active, created_at').limit(10000),
    supabase.from('saas_subscriptions').select('status').limit(10000),
    supabase.from('saas_alerts').select('*, church:churches(id, name)').eq('is_resolved', false).order('created_at', { ascending: false }).limit(6),
    supabase.from('saas_tickets').select('*, church:churches(id, name)').in('status', ['open', 'in_progress']).order('created_at', { ascending: false }).limit(6),
  ]);
  return {
    churches: unwrap(churches) as { id: string; plan: string; is_active: boolean; created_at: string }[],
    subs: unwrap(subs) as { status: string }[],
    alerts: unwrap(alerts) as SaasAlert[],
    tickets: unwrap(tickets) as SaasTicket[],
  };
}

export const SuperDashboard: React.FC = () => {
  const [currency, setCurrency] = useState<CurrencyMode>('XOF');
  const [period, setPeriod] = useState<PeriodFilter>('1y');
  const [searchQuery, setSearchQuery] = useState('');

  const metrics = useQuery({
    queryKey: [...sqk.metrics],
    queryFn: async () => {
      return fetchPlatformMetrics();
    },
  });

  const overview = useQuery({
    queryKey: [...sqk.overview],
    queryFn: async () => {
      return loadOverview();
    },
  });

  const m = metrics.data?.data;
  const o = overview.isError ? undefined : overview.data;

  // Filtrage des graphiques selon la période
  const growth = o ? bucketByMonth(o.churches, (c) => c.created_at) : [];
  const payments = useQuery({
    queryKey: ['saas', 'revenue', currency, period],
    queryFn: ({ signal }) => loadRevenue(currency, period, signal),
  });
  const revenue = payments.data ?? [];
  const revenueTotal = revenue.reduce((sum, d) => sum + Math.round(d.value * 100), 0) / 100;
  const revenueTitle = period === 'all' ? 'Revenus annuels' : period === '30d' ? 'Revenus journaliers' : 'Revenus mensuels';

  const plans = o
    ? Object.entries(countBy(o.churches, (c) => c.plan))
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value)
    : [];
  const subs = o ? Object.entries(countBy(o.subs, (s) => s.status)).map(([k, value], i) => ({ label: labelOf(SUB_STATUS, k).label, value, color: chartColor(i) })) : [];

  // Filtrage recherche en direct sur alertes et tickets
  const filteredAlerts = useMemo(() => {
    if (!o?.alerts) return [];
    if (!searchQuery.trim()) return o.alerts;
    const q = searchQuery.toLowerCase();
    return o.alerts.filter((a) => a.title.toLowerCase().includes(q) || a.church?.name?.toLowerCase().includes(q));
  }, [o?.alerts, searchQuery]);

  const filteredTickets = useMemo(() => {
    if (!o?.tickets) return [];
    if (!searchQuery.trim()) return o.tickets;
    const q = searchQuery.toLowerCase();
    return o.tickets.filter((t) => t.subject.toLowerCase().includes(q) || t.church?.name?.toLowerCase().includes(q) || t.ticket_number.toLowerCase().includes(q));
  }, [o?.tickets, searchQuery]);

  // Export consolidé du rapport
  const handleExportSummary = () => {
    const reportData = {
      generated_at: new Date().toISOString(),
      platform: 'Évangile Connect SaaS',
      metrics: m,
      plans_distribution: plans,
      revenue: { currency, period, total: revenueTotal, series: revenue },
      pending_alerts_count: m?.pending_alerts_count,
      open_tickets_count: m?.open_tickets_count,
    };
    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rapport_superadmin_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader
        eyebrow="Console d’administration SaaS"
        title="Supervision globale de la plateforme"
        subtitle="Consultez les abonnements, les encaissements et les demandes d’assistance."
        actions={
          <div className="flex-wrap-gap" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div className="segmented-control" role="group" aria-label="Devise d’affichage">
              <button
                type="button"
                className={`segmented-item ${currency === 'XOF' ? 'active' : ''}`}
                aria-pressed={currency === 'XOF'}
                onClick={() => setCurrency('XOF')}
              >
                XOF (FCFA)
              </button>
              <button
                type="button"
                className={`segmented-item ${currency === 'EUR' ? 'active' : ''}`}
                aria-pressed={currency === 'EUR'}
                onClick={() => setCurrency('EUR')}
              >
                EUR (€)
              </button>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                payments.refetch();
                metrics.refetch();
                overview.refetch();
              }}
              title="Actualiser les métriques"
            >
              <RefreshCw size={14} className={metrics.isFetching || overview.isFetching || payments.isFetching ? 'spin' : ''} />
              <span className="hide-mobile">Actualiser</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" aria-label="Exporter le rapport" onClick={handleExportSummary} disabled={!m || !o || !payments.isSuccess}>
              <Download size={14} />
              <span className="hide-mobile">Exporter</span>
            </button>
          </div>
        }
      />

      {metrics.isError && <ErrorState error={metrics.error} onRetry={() => metrics.refetch()} />}
      {metrics.data && !metrics.data.available && <Unavailable title="Vue des métriques absente" table="saas_platform_metrics" />}

      {/* Hero Banner avec raccourcis rapides */}
      <section className="hero-banner" aria-label="Gouvernance plateforme">
        <div className="hero-banner-main">
          <div className="hero-verse-pill">
            <Sparkles size={14} />
            <span>Espace de gestion de la plateforme</span>
          </div>
          <h2>Tableau de bord Super-Administrateur</h2>
          <p>
            Pilotez les églises rattachées, les abonnements, les paiements Mobile Money (Orange, Wave, MTN, Moov) et CB, la santé du réseau de streaming et le support en direct.
          </p>
        </div>
        <div className="hero-quick-grid">
          <Link to="/admin/organizations" className="hero-action-btn primary">
            <Building2 size={16} /> Églises clientes
          </Link>
          <Link to="/admin/subscriptions" className="hero-action-btn">
            <CreditCard size={16} /> Abonnements & plans
          </Link>
          <Link to="/admin/media" className="hero-action-btn">
            <Radio size={16} /> Médias & cultes directs
          </Link>
          <Link to="/admin/support" className="hero-action-btn">
            <Headphones size={16} /> Support technique
          </Link>
          <Link to="/admin/audit-logs" className="hero-action-btn gold">
            <ShieldCheck size={16} /> Journal d’audit
          </Link>
        </div>
      </section>

      <div className="card" style={{ marginBottom: 20, padding: '14px 18px' }} role="status">
        <Server size={16} aria-hidden="true" />{' '}
        {overview.isFetching || metrics.isFetching || payments.isFetching ? 'Actualisation des données…'
          : overview.isError || metrics.isError || payments.isError || !m ? 'Certaines données sont indisponibles.'
          : `Dernière actualisation des indicateurs à ${new Date(metrics.dataUpdatedAt).toLocaleTimeString('fr-FR')}`}
      </div>

      {/* Grille principale des KPIs */}
      <div className="kpi-grid">
        <KpiCard
          label="Églises actives"
          value={m ? formatNumber(m.total_active_churches) : '—'}
          hint={m?.total_suspended_churches != null ? `${m.total_suspended_churches} suspendue(s)` : undefined}
          icon={<Building2 size={18} />}
          loading={metrics.isLoading}
        />
        <KpiCard
          label="Utilisateurs totaux"
          value={m ? formatNumber(m.total_users) : '—'}
          icon={<Users size={18} />}
          loading={metrics.isLoading}
          tone="midnight"
        />
        <KpiCard
          label="Abonnements actifs"
          value={m ? formatNumber(m.active_subscriptions) : '—'}
          hint={m ? `${m.trial_subscriptions ?? 0} en période d’essai` : undefined}
          icon={<CreditCard size={18} />}
          loading={metrics.isLoading}
          tone="success"
        />
        <KpiCard
          label="Revenus encaissés"
          value={payments.isSuccess ? formatMoney(revenueTotal, currency) : '—'}
          hint={periods[period]}
          icon={<Wallet size={18} />}
          loading={payments.isLoading}
          tone="success"
        />
        <KpiCard
          label="Alertes ouvertes"
          value={m ? formatNumber(m.pending_alerts_count) : '—'}
          icon={<TriangleAlert size={18} />}
          loading={metrics.isLoading}
          tone={Number(m?.pending_alerts_count) > 0 ? 'danger' : 'midnight'}
        />
        <KpiCard
          label="Tickets support"
          value={m ? formatNumber(m.open_tickets_count) : '—'}
          icon={<Headphones size={18} />}
          loading={metrics.isLoading}
          tone={Number(m?.open_tickets_count) > 0 ? 'gold' : 'midnight'}
        />
      </div>

      {overview.isError && <ErrorState error={overview.error} onRetry={() => overview.refetch()} />}

      {/* Graphiques consolidés */}
      <div className="split" style={{ marginBottom: 20 }}>
        <Card
          title={`${revenueTitle} (${currency})`}
          subtitle={periods[period]}
          actions={
            <div style={{ display: 'flex', gap: 6 }}>
              {(['30d', '90d', '1y', 'all'] as PeriodFilter[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`btn btn-xs ${period === p ? 'btn-primary' : 'btn-ghost'}`}
                  aria-pressed={period === p}
                  onClick={() => setPeriod(p)}
                >
                  {p === '30d' ? '30j' : p === '90d' ? '90j' : p === '1y' ? '1 an' : 'Tout'}
                </button>
              ))}
            </div>
          }
        >
          {payments.isLoading ? (
            <Skeleton height={200} />
          ) : payments.isError ? (
            <ErrorState error={payments.error} onRetry={() => payments.refetch()} />
          ) : !revenue.length ? (
            <p className="muted">Aucun encaissement dans cette devise.</p>
          ) : (
            <BarChart
              data={revenue}
              label={`${revenueTitle} en ${currency === 'XOF' ? 'francs CFA' : 'euros'}`}
              color="var(--chart-3)"
            />
          )}
        </Card>

        <Card title="Abonnements par statut" subtitle="Répartition des églises clientes">
          {overview.isLoading ? (
            <Skeleton height={150} />
          ) : !o ? <p className="muted">Abonnements indisponibles.</p> : subs.length ? (
            <DonutChart data={subs} label="Abonnements par statut" centerLabel="abonnements" />
          ) : (
            <p className="muted">Aucun abonnement enregistré.</p>
          )}
        </Card>
      </div>

      <div className="split" style={{ marginBottom: 20 }}>
        <Card title="Croissance des églises" subtitle="Nouvelles adhésions mensuelles">
          {overview.isLoading ? <Skeleton height={200} /> : !o ? <p className="muted">Croissance indisponible.</p> : <BarChart data={growth} label="Nouvelles églises par mois" />}
        </Card>
        <Card title="Répartition par formule SaaS" subtitle="Plans Découverte, Essentiel, Pro, Réseau">
          {overview.isLoading ? <Skeleton height={150} /> : !o ? <p className="muted">Répartition indisponible.</p> : <HBarList data={plans} label="Églises par formule" color="var(--chart-2)" />}
        </Card>
      </div>

      {/* Barre de recherche rapide intégrée */}
      <div style={{ marginBottom: 16 }}>
        <div className="search-box" style={{ maxWidth: 450 }}>
          <Search size={16} />
          <input
            type="search"
            className="input input-sm"
            aria-label="Filtrer les alertes et tickets récents"
            placeholder="Filtrer les six dernières alertes et les six derniers tickets…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Lignes d'alertes et de tickets */}
      <div className="grid-2">
        <Card
          title="Alertes système prioritaires"
          subtitle={filteredAlerts.length ? `${filteredAlerts.length} alerte(s) à examiner` : 'Aucune alerte'}
          actions={
            <Link className="btn btn-ghost btn-sm" to="/admin/alerts">
              Gérer les alertes <ArrowUpRight size={14} />
            </Link>
          }
        >
          {!o ? <p className="muted">{overview.isLoading ? 'Chargement…' : 'Alertes indisponibles.'}</p> : !filteredAlerts.length ? (
            <p className="muted">Aucune alerte en attente pour le moment.</p>
          ) : (
            <ul className="list-rows">
              {filteredAlerts.map((a) => (
                <li key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ display: 'block', fontSize: '0.95rem' }}>{a.title}</strong>
                    <div className="cell-sub" style={{ fontSize: '0.85rem' }}>
                      {a.church?.name ?? 'Plateforme'} · {relativeTime(a.created_at)}
                    </div>
                  </div>
                  <Badge tone={labelOf(SEVERITY, a.severity).tone}>{labelOf(SEVERITY, a.severity).label}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="File des demandes d’assistance"
          subtitle={filteredTickets.length ? `${filteredTickets.length} ticket(s) actif(s)` : 'Tous les tickets traités'}
          actions={
            <Link className="btn btn-ghost btn-sm" to="/admin/support">
              Centre de support <ArrowUpRight size={14} />
            </Link>
          }
        >
          {!o ? <p className="muted">{overview.isLoading ? 'Chargement…' : 'Tickets indisponibles.'}</p> : !filteredTickets.length ? (
            <p className="muted">Aucun ticket en attente d’attribution.</p>
          ) : (
            <ul className="list-rows">
              {filteredTickets.map((t) => (
                <li key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="code-pill" style={{ fontSize: '0.75rem', padding: '2px 6px', background: 'var(--surface-sunken)', borderRadius: 4 }}>
                        {t.ticket_number}
                      </span>
                      <strong style={{ fontSize: '0.92rem' }}>{t.subject}</strong>
                    </div>
                    <div className="cell-sub" style={{ fontSize: '0.85rem', marginTop: 2 }}>
                      {t.church?.name ?? '—'} · {relativeTime(t.created_at)}
                    </div>
                  </div>
                  <div className="row-actions" style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <Badge tone={labelOf(PRIORITY, t.priority).tone}>{labelOf(PRIORITY, t.priority).label}</Badge>
                    <Badge tone={labelOf(TICKET_STATUS, t.status).tone}>{labelOf(TICKET_STATUS, t.status).label}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
};

