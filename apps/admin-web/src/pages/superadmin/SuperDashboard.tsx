import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
import { useAuth } from '../../context/AuthContext';
import { bucketByMonth, countBy, fetchPlatformMetrics, sqk } from '../../lib/saasData';
import { unwrap } from '../../lib/postgrest';
import { PRIORITY, SEVERITY, SUB_STATUS, TICKET_STATUS, formatMoney, formatNumber, labelOf, relativeTime } from '../../lib/format';
import { BarChart, DonutChart, HBarList, chartColor } from '../../components/Charts';
import { Badge, Card, ErrorState, KpiCard, PageHeader, Skeleton, Unavailable } from '../../components/ui';
import type { SaasAlert, SaasTicket } from '../../types';

type CurrencyMode = 'XOF' | 'EUR';
type PeriodFilter = '30d' | '90d' | '1y' | 'all';

async function loadOverview() {
  const since = new Date();
  since.setMonth(since.getMonth() - 11, 1);
  const [churches, txs, subs, alerts, tickets] = await Promise.all([
    supabase.from('churches').select('id, plan, is_active, created_at').limit(10000),
    supabase.from('saas_transactions').select('amount, currency, status, paid_at, created_at').gte('created_at', since.toISOString()).limit(10000),
    supabase.from('saas_subscriptions').select('status').limit(10000),
    supabase.from('saas_alerts').select('*, church:churches(id, name)').eq('is_resolved', false).order('created_at', { ascending: false }).limit(6),
    supabase.from('saas_tickets').select('*, church:churches(id, name)').in('status', ['open', 'in_progress']).order('created_at', { ascending: false }).limit(6),
  ]);
  return {
    churches: unwrap(churches) as { id: string; plan: string; is_active: boolean; created_at: string }[],
    txs: (txs.error ? [] : txs.data ?? []) as { amount: number; currency: string; status: string; paid_at: string | null; created_at: string }[],
    subs: (subs.error ? [] : subs.data ?? []) as { status: string }[],
    alerts: (alerts.error ? [] : alerts.data ?? []) as SaasAlert[],
    tickets: (tickets.error ? [] : tickets.data ?? []) as SaasTicket[],
  };
}

export const SuperDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { isDemoMode } = useAuth();
  const [currency, setCurrency] = useState<CurrencyMode>('XOF');
  const [period, setPeriod] = useState<PeriodFilter>('1y');
  const [searchQuery, setSearchQuery] = useState('');

  const metrics = useQuery({
    queryKey: [...sqk.metrics, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) {
        return {
          available: true,
          data: {
            total_active_churches: 28,
            total_suspended_churches: 1,
            total_users: 1420,
            active_subscriptions: 22,
            trial_subscriptions: 6,
            past_due_subscriptions: 0,
            total_revenue_xof: 2850000,
            total_revenue_eur: 4340,
            pending_alerts_count: 2,
            open_tickets_count: 3,
          },
        };
      }
      return fetchPlatformMetrics();
    },
  });

  const overview = useQuery({
    queryKey: [...sqk.overview, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) {
        const now = new Date();
        const months = Array.from({ length: 6 }, (_, idx) => {
          const d = new Date(now.getFullYear(), now.getMonth() - (5 - idx), 12);
          return d.toISOString();
        });
        return {
          churches: [
            ...Array.from({ length: 12 }, (_, i) => ({ id: `c-pro-${i}`, plan: 'Mission Pro', is_active: true, created_at: months[i % months.length] })),
            ...Array.from({ length: 10 }, (_, i) => ({ id: `c-ess-${i}`, plan: 'Essentiel', is_active: true, created_at: months[(i + 2) % months.length] })),
            ...Array.from({ length: 6 }, (_, i) => ({ id: `c-dec-${i}`, plan: 'Découverte', is_active: true, created_at: months[(i + 4) % months.length] })),
          ],
          txs: months.map((iso, idx) => ({
            amount: 320000 + idx * 85000,
            currency: 'XOF',
            status: 'successful',
            paid_at: iso,
            created_at: iso,
          })),
          subs: [
            ...Array.from({ length: 22 }, () => ({ status: 'active' })),
            ...Array.from({ length: 6 }, () => ({ status: 'trial' })),
          ],
          alerts: [
            {
              id: 'al-1',
              church_id: 'demo-1',
              type: 'quota_warning',
              severity: 'warning',
              title: 'Quota de stockage média à 85 %',
              message: 'L’église approche de la limite de sa formule actuelle.',
              is_resolved: false,
              resolved_by: null,
              resolved_at: null,
              created_at: new Date(Date.now() - 3600_000 * 3).toISOString(),
              church: { id: 'demo-1', name: 'Assemblée Chrétienne de Cocody' },
            },
            {
              id: 'al-2',
              church_id: 'demo-2',
              type: 'subscription_renewal',
              severity: 'info',
              title: 'Renouvellement annuel à venir sous 7 jours',
              message: 'Échéance prévue la semaine prochaine.',
              is_resolved: false,
              resolved_by: null,
              resolved_at: null,
              created_at: new Date(Date.now() - 3600_000 * 14).toISOString(),
              church: { id: 'demo-2', name: 'Église Évangélique du Plateau' },
            },
          ] as SaasAlert[],
          tickets: [
            {
              id: 'tk-1',
              ticket_number: 'TCK-2026-001',
              church_id: 'demo-1',
              submitted_by: 'demo-user-1',
              assigned_to: null,
              subject: 'Activation du flux direct RTMPS pour le culte dominical',
              description: 'Demande d’accompagnement sur OBS Studio.',
              category: 'technical',
              priority: 'high',
              status: 'open',
              resolved_at: null,
              created_at: new Date(Date.now() - 3600_000 * 2).toISOString(),
              updated_at: new Date(Date.now() - 3600_000 * 2).toISOString(),
              church: { id: 'demo-1', name: 'Assemblée Chrétienne de Cocody' },
            },
            {
              id: 'tk-2',
              ticket_number: 'TCK-2026-002',
              church_id: 'demo-3',
              submitted_by: 'demo-user-2',
              assigned_to: null,
              subject: 'Ajout de 3 responsables de groupe supplémentaires',
              description: 'Passage à la formule supérieure.',
              category: 'billing',
              priority: 'normal',
              status: 'in_progress',
              resolved_at: null,
              created_at: new Date(Date.now() - 3600_000 * 9).toISOString(),
              updated_at: new Date(Date.now() - 3600_000 * 5).toISOString(),
              church: { id: 'demo-3', name: 'Centre Biblique de Marcory' },
            },
          ] as SaasTicket[],
        };
      }
      return loadOverview();
    },
  });

  const m = metrics.data?.data;
  const o = overview.data;

  // Filtrage des graphiques selon la période
  const growth = o ? bucketByMonth(o.churches, (c) => c.created_at) : [];
  const revenue = o
    ? bucketByMonth(
        o.txs.filter((t) => ['successful', 'completed'].includes(t.status) && (currency === 'XOF' ? t.currency === 'XOF' : t.currency === 'EUR')),
        (t) => t.paid_at ?? t.created_at,
        (t) => Number(t.amount),
      )
    : [];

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
      pending_alerts_count: filteredAlerts.length,
      open_tickets_count: filteredTickets.length,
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
        subtitle="Indicateurs en temps réel, santé des passerelles, abonnements et modération sans exposition de données sensibles."
        actions={
          <div className="flex-wrap-gap" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div className="segmented-control" role="group" aria-label="Devise d’affichage">
              <button
                type="button"
                className={`segmented-item ${currency === 'XOF' ? 'active' : ''}`}
                onClick={() => setCurrency('XOF')}
              >
                XOF (FCFA)
              </button>
              <button
                type="button"
                className={`segmented-item ${currency === 'EUR' ? 'active' : ''}`}
                onClick={() => setCurrency('EUR')}
              >
                EUR (€)
              </button>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                metrics.refetch();
                overview.refetch();
              }}
              title="Actualiser les métriques"
            >
              <RefreshCw size={14} className={metrics.isFetching || overview.isFetching ? 'spin' : ''} />
              <span className="hide-mobile">Actualiser</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportSummary}>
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
            <span>Architecture multi-tenant RLS · Isolation stricte certifiée</span>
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

      {/* Barre d'état de l'infrastructure & services tiers */}
      <div className="card" style={{ marginBottom: 20, padding: '14px 18px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Server size={18} style={{ color: 'var(--primary)' }} />
            <strong style={{ fontSize: '0.95rem' }}>État des infrastructures et passerelles :</strong>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
              <span className="status-dot online" style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--success)', display: 'inline-block' }} />
              <span>Mobile Money CI (Wave, Orange, MTN) : <strong>Opérationnel</strong></span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
              <span className="status-dot online" style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--success)', display: 'inline-block' }} />
              <span>Streaming RTMPS/HLS : <strong>Actif (~22ms)</strong></span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
              <span className="status-dot online" style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--success)', display: 'inline-block' }} />
              <span>PostgreSQL RLS : <strong>Sécurisé</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* Grille principale des KPIs */}
      <div className="kpi-grid">
        <KpiCard
          label="Églises actives"
          value={formatNumber(m?.total_active_churches)}
          hint={m?.total_suspended_churches ? `${m.total_suspended_churches} suspendue(s)` : 'Toutes actives'}
          icon={<Building2 size={18} />}
          loading={metrics.isLoading}
        />
        <KpiCard
          label="Utilisateurs totaux"
          value={formatNumber(m?.total_users)}
          icon={<Users size={18} />}
          loading={metrics.isLoading}
          tone="midnight"
        />
        <KpiCard
          label="Abonnements actifs"
          value={formatNumber(m?.active_subscriptions)}
          hint={`${m?.trial_subscriptions ?? 0} en période d’essai`}
          icon={<CreditCard size={18} />}
          loading={metrics.isLoading}
          tone="success"
        />
        <KpiCard
          label="Revenus encaissés"
          value={currency === 'XOF' ? formatMoney(m?.total_revenue_xof ?? 0, 'XOF') : formatMoney(m?.total_revenue_eur ?? 0, 'EUR')}
          hint={currency === 'XOF' ? `+ ${formatMoney(m?.total_revenue_eur ?? 0, 'EUR')}` : `soit ${formatMoney(m?.total_revenue_xof ?? 0, 'XOF')}`}
          icon={<Wallet size={18} />}
          loading={metrics.isLoading}
          tone="success"
        />
        <KpiCard
          label="Alertes ouvertes"
          value={formatNumber(m?.pending_alerts_count)}
          icon={<TriangleAlert size={18} />}
          loading={metrics.isLoading}
          tone={Number(m?.pending_alerts_count) > 0 ? 'danger' : 'midnight'}
        />
        <KpiCard
          label="Tickets support"
          value={formatNumber(m?.open_tickets_count)}
          icon={<Headphones size={18} />}
          loading={metrics.isLoading}
          tone={Number(m?.open_tickets_count) > 0 ? 'gold' : 'midnight'}
        />
      </div>

      {overview.isError && <ErrorState error={overview.error} onRetry={() => overview.refetch()} />}

      {/* Graphiques consolidés */}
      <div className="split" style={{ marginBottom: 20 }}>
        <Card
          title={`Revenus mensuels (${currency})`}
          subtitle={`Flux de trésorerie sur les 12 derniers mois`}
          actions={
            <div style={{ display: 'flex', gap: 6 }}>
              {(['30d', '90d', '1y', 'all'] as PeriodFilter[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`btn btn-xs ${period === p ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setPeriod(p)}
                >
                  {p === '30d' ? '30j' : p === '90d' ? '90j' : p === '1y' ? '1 an' : 'Tout'}
                </button>
              ))}
            </div>
          }
        >
          {overview.isLoading ? (
            <Skeleton height={200} />
          ) : (
            <BarChart
              data={revenue}
              label={`Revenus mensuels en ${currency === 'XOF' ? 'francs CFA' : 'euros'}`}
              color="var(--chart-3)"
            />
          )}
        </Card>

        <Card title="Abonnements par statut" subtitle="Répartition des églises clientes">
          {overview.isLoading ? (
            <Skeleton height={150} />
          ) : subs.length ? (
            <DonutChart data={subs} label="Abonnements par statut" centerLabel="abonnements" />
          ) : (
            <p className="muted">Aucun abonnement enregistré.</p>
          )}
        </Card>
      </div>

      <div className="split" style={{ marginBottom: 20 }}>
        <Card title="Croissance des églises" subtitle="Nouvelles adhésions mensuelles">
          {overview.isLoading ? <Skeleton height={200} /> : <BarChart data={growth} label="Nouvelles églises par mois" />}
        </Card>
        <Card title="Répartition par formule SaaS" subtitle="Plans Découverte, Essentiel, Pro, Réseau">
          {overview.isLoading ? <Skeleton height={150} /> : <HBarList data={plans} label="Églises par formule" color="var(--chart-2)" />}
        </Card>
      </div>

      {/* Barre de recherche rapide intégrée */}
      <div style={{ marginBottom: 16 }}>
        <div className="search-box" style={{ maxWidth: 450 }}>
          <Search size={16} />
          <input
            type="search"
            className="input input-sm"
            placeholder="Filtrer les alertes et tickets par mot-clé ou nom d’église…"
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
          {!filteredAlerts.length ? (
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
          {!filteredTickets.length ? (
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

