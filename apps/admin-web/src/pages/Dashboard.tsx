import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, CalendarClock, CheckCircle2, Flag, HeartHandshake, MapPin, Plus, Radio, ShieldCheck, UserCheck, Users, UsersRound } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useChurch } from '../context/AuthContext';
import { countRows, qk } from '../lib/api';
import { unwrap } from '../lib/postgrest';
import { bucketByMonth, bucketByWeek, countBy } from '../lib/saasData';
import { CAMPAIGN_STATUS, formatDate, formatNumber, labelOf } from '../lib/format';
import { AreaChart, DonutChart, HBarList, Progress } from '../components/Charts';
import { Badge, Card, EmptyState, ErrorState, KpiCard, PageHeader, Select, Skeleton } from '../components/ui';
import type { Campaign, CampaignReport, EvangelismGroup } from '../types';

const PERIODS = [
  { value: '30', label: '30 derniers jours' },
  { value: '90', label: '3 derniers mois' },
  { value: '365', label: '12 derniers mois' },
];

function goalOf(c: Campaign): number | null {
  const g = (c.target_goals ?? {}) as Record<string, unknown>;
  const v = g.encounters ?? g.encounters_target ?? g.rencontres;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

async function loadDashboard(churchId: string, days: number) {
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const nowIso = new Date().toISOString();
  const byChurch = (q: any) => q.eq('church_id', churchId);

  const [
    activeMembers,
    activeGroups,
    campaignsTotal,
    campaignsDone,
    peopleTotal,
    followPending,
    followDone,
    consentsActive,
    peopleRows,
    followRows,
    reportRows,
    groups,
    campaigns,
    upcoming,
    statsRes,
  ] = await Promise.all([
    countRows('church_members', (q) => byChurch(q).eq('status', 'active')),
    countRows('evangelism_groups', (q) => byChurch(q).eq('is_active', true)),
    countRows('campaigns', (q) => byChurch(q).neq('status', 'cancelled')),
    countRows('campaigns', (q) => byChurch(q).eq('status', 'completed')),
    countRows('evangelized_people', byChurch),
    countRows('follow_ups', (q) => byChurch(q).eq('status', 'pending')),
    countRows('follow_ups', (q) => byChurch(q).eq('status', 'completed').gte('completed_at', since)),
    countRows('contact_consents', (q) => byChurch(q).eq('consent_given', true).is('revoked_at', null)),
    supabase.from('evangelized_people').select('id, created_at, group_id').eq('church_id', churchId).gte('created_at', since).limit(5000),
    supabase.from('follow_ups').select('status, scheduled_date').eq('church_id', churchId).gte('scheduled_date', since).limit(5000),
    supabase
      .from('campaign_reports')
      .select('campaign_id, participants_count, encounters_count, report_date, status')
      .eq('church_id', churchId)
      .gte('report_date', since.slice(0, 10))
      .limit(2000),
    supabase.from('evangelism_groups').select('id, name').eq('church_id', churchId),
    supabase
      .from('campaigns')
      .select('id, title, status, start_date, target_goals')
      .eq('church_id', churchId)
      .gte('start_date', since)
      .order('start_date', { ascending: false })
      .limit(200),
    supabase
      .from('campaigns')
      .select('id, title, status, start_date, location')
      .eq('church_id', churchId)
      .gte('start_date', nowIso)
      .in('status', ['draft', 'scheduled'])
      .order('start_date', { ascending: true })
      .limit(5),
    // RPC agrégée (20261022000003_frontend_rpc.sql) : compteurs à l'échelle de l'église,
    // indépendants du périmètre RLS de lecture des fiches. Repli sur les comptages directs.
    supabase.rpc('get_dashboard_stats', { p_church_id: churchId, p_from: since, p_to: null }),
  ]);
  const [seriesRes, groupRes, overviewRes] = await Promise.all([
    supabase.rpc('get_activity_timeseries', { p_church_id: churchId, p_granularity: days > 120 ? 'month' : 'week', p_from: since, p_to: null }),
    supabase.rpc('get_group_breakdown', { p_church_id: churchId }),
    supabase.rpc('get_campaigns_overview', { p_church_id: churchId, p_from: since, p_to: null }),
  ]);
  const fmtLabel = new Intl.DateTimeFormat('fr-FR', days > 120 ? { month: 'short' } : { day: '2-digit', month: 'short' });
  const series = seriesRes.error
    ? null
    : ((seriesRes.data ?? []) as { period_start: string; encounters: number }[]).map((r) => ({
        label: fmtLabel.format(new Date(`${r.period_start}T00:00:00`)).replace('.', ''),
        value: Number(r.encounters),
      }));
  const groupBreakdown = groupRes.error
    ? null
    : ((groupRes.data ?? []) as { group_name: string; encounters_count: number }[]).map((g) => ({ label: g.group_name, value: Number(g.encounters_count) }));
  const overview = overviewRes.error
    ? null
    : ((overviewRes.data ?? []) as { campaign_id: string; title: string; participants: number; reported_encounters: number; target_encounters: number | null }[]);
  const stats = (statsRes.error ? null : statsRes.data) as Record<string, number | null> | null;
  const pick = (key: string, fallback: number | null) => (stats && typeof stats[key] === 'number' ? (stats[key] as number) : fallback);

  return {
    activeMembers: pick('active_members', activeMembers),
    activeGroups: pick('active_groups', activeGroups),
    campaignsTotal,
    campaignsDone,
    peopleTotal,
    followPending: pick('follow_ups_pending', followPending),
    followDone: pick('follow_ups_done', followDone),
    consentsActive: pick('people_with_active_consent', consentsActive),
    encountersPeriod: pick('encounters', null),
    series,
    groupBreakdown,
    overview,
    goalRate: stats && typeof stats.goal_completion_rate === 'number' ? Math.round(stats.goal_completion_rate * 100) : null,
    people: unwrap(peopleRows) as { id: string; created_at: string; group_id: string | null }[],
    follow: unwrap(followRows) as { status: string; scheduled_date: string }[],
    reports: unwrap(reportRows) as Pick<CampaignReport, 'campaign_id' | 'participants_count' | 'encounters_count' | 'report_date' | 'status'>[],
    groups: unwrap(groups) as Pick<EvangelismGroup, 'id' | 'name'>[],
    campaigns: unwrap(campaigns) as Campaign[],
    upcoming: unwrap(upcoming) as Campaign[],
  };
}

export const Dashboard: React.FC = () => {
  const { churchId, church, profile, isDemoMode } = useChurch();
  const [period, setPeriod] = useState('30');
  const days = Number(period);
  const q = useQuery({
    queryKey: qk.dashboard(churchId, days),
    queryFn: async () => {
      if (isDemoMode) {
        const now = Date.now();
        return {
          activeMembers: 84,
          activeGroups: 6,
          campaignsTotal: 14,
          campaignsDone: 11,
          peopleTotal: 312,
          followPending: 19,
          followDone: 68,
          consentsActive: 289,
          encountersPeriod: 94,
          series: [
            { label: 'Sem. 1', value: 18 },
            { label: 'Sem. 2', value: 24 },
            { label: 'Sem. 3', value: 21 },
            { label: 'Sem. 4', value: 31 },
          ],
          groupBreakdown: [
            { label: 'Équipe Plateau & Centre', value: 34 },
            { label: 'Jeunesse en Mission', value: 26 },
            { label: 'Groupe Cocody Est', value: 19 },
            { label: 'Équipe Campus Universitaire', value: 15 },
          ],
          overview: [
            { campaign_id: 'c1', title: 'Grande Sortie Cocody', participants: 42, reported_encounters: 48, target_encounters: 50 },
            { campaign_id: 'c2', title: 'Mission Campus & Jeunesse', participants: 28, reported_encounters: 31, target_encounters: 35 },
            { campaign_id: 'c3', title: 'Impact Quartier Riviera', participants: 19, reported_encounters: 15, target_encounters: 25 },
          ],
          goalRate: 86,
          people: [{ id: 'p1', created_at: new Date(now - 86400_000).toISOString(), group_id: 'g1' }],
          follow: [
            ...Array.from({ length: 19 }, () => ({ status: 'pending', scheduled_date: new Date(now).toISOString() })),
            ...Array.from({ length: 68 }, () => ({ status: 'completed', scheduled_date: new Date(now).toISOString() })),
            ...Array.from({ length: 5 }, () => ({ status: 'cancelled', scheduled_date: new Date(now).toISOString() })),
          ],
          reports: [],
          groups: [],
          campaigns: [
            {
              id: 'c1',
              church_id: churchId,
              group_id: null,
              title: 'Grande Sortie Cocody',
              description: null,
              location: 'Cocody Centre',
              start_date: new Date(now - 7 * 86400_000).toISOString(),
              end_date: null,
              target_goals: { encounters: 50 },
              status: 'completed' as const,
              created_by: null,
              created_at: new Date(now - 14 * 86400_000).toISOString(),
            },
            {
              id: 'c2',
              church_id: churchId,
              group_id: null,
              title: 'Mission Campus & Jeunesse',
              description: null,
              location: 'Campus Universitaire',
              start_date: new Date(now - 3 * 86400_000).toISOString(),
              end_date: null,
              target_goals: { encounters: 35 },
              status: 'completed' as const,
              created_by: null,
              created_at: new Date(now - 10 * 86400_000).toISOString(),
            },
          ],
          upcoming: [
            {
              id: 'u1',
              church_id: churchId,
              group_id: null,
              title: 'Sortie Évangélisation Samedi Matin',
              description: null,
              location: 'Place de la République',
              start_date: new Date(now + 2 * 86400_000).toISOString(),
              end_date: null,
              target_goals: { encounters: 40 },
              status: 'scheduled' as const,
              created_by: null,
              created_at: new Date(now).toISOString(),
            },
            {
              id: 'u2',
              church_id: churchId,
              group_id: null,
              title: 'Veillée & Partage Biblique',
              description: null,
              location: 'Parvis de l’Assemblée',
              start_date: new Date(now + 5 * 86400_000).toISOString(),
              end_date: null,
              target_goals: { encounters: 30 },
              status: 'scheduled' as const,
              created_by: null,
              created_at: new Date(now).toISOString(),
            },
          ],
        };
      }
      return loadDashboard(churchId, days);
    },
  });
  const d = q.data;

  const encounterSeries = d?.series
    ? d.series
    : d
    ? days > 120
      ? bucketByMonth(d.people, (p) => p.created_at)
      : bucketByWeek(d.people, (p) => p.created_at, days)
    : [];

  const followCounts = d ? countBy(d.follow, (f) => f.status) : {};
  const groupName = new Map(d?.groups.map((g) => [g.id, g.name]) ?? []);
  const byGroup = d?.groupBreakdown
    ? d.groupBreakdown.filter((g) => g.value > 0).sort((a, b) => b.value - a.value).slice(0, 6)
    : d
    ? Object.entries(countBy(d.people, (p) => (p.group_id ? groupName.get(p.group_id) ?? 'Groupe archivé' : 'Sans groupe')))
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6)
    : [];

  const reportsByCampaign = new Map<string, { participants: number; encounters: number }>();
  d?.reports.forEach((r) => {
    const cur = reportsByCampaign.get(r.campaign_id) ?? { participants: 0, encounters: 0 };
    cur.participants += r.participants_count ?? 0;
    cur.encounters += r.encounters_count ?? 0;
    reportsByCampaign.set(r.campaign_id, cur);
  });
  const participation = d?.overview
    ? d.overview.map((c) => ({ label: c.title, value: Number(c.participants) })).filter((x) => x.value > 0).slice(0, 6)
    : (d?.campaigns ?? [])
    .map((c) => ({ label: c.title, value: reportsByCampaign.get(c.id)?.participants ?? 0 }))
    .filter((x) => x.value > 0)
    .slice(0, 6);
  const goals = (d?.campaigns ?? [])
    .map((c) => ({ c, goal: goalOf(c), done: reportsByCampaign.get(c.id)?.encounters ?? 0 }))
    .filter((x) => x.goal !== null)
    .slice(0, 5);
  const goalRate =
    d?.goalRate != null
      ? d.goalRate
      : goals.length > 0
      ? Math.round((goals.reduce((s, g) => s + Math.min(1, g.done / (g.goal as number)), 0) / goals.length) * 100)
      : null;

  const hello = profile?.full_name ? `Bonjour ${profile.full_name.split(' ')[0]}` : 'Bonjour';

  return (
    <>
      <PageHeader
        eyebrow={church.name}
        title={hello}
        subtitle="Vue d’ensemble de la mission, calculée à partir des données réelles de votre église."
        actions={<Select label="Période" value={period} onChange={(e) => setPeriod(e.target.value)} options={PERIODS} />}
      />

      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}

      <section className="hero-banner" aria-label="Actions rapides et encouragement">
        <div className="hero-banner-main">
          <div className="hero-verse-pill">
            <BookOpen size={14} />
            <span>« Car je n’ai point honte de l’Évangile : c’est une puissance de Dieu pour le salut de quiconque croit. » — Romains 1:16</span>
          </div>
          <h2>Coordonnez vos équipes et le suivi spirituel</h2>
          <p>Accédez directement aux actions essentielles de votre assemblée tout en veillant au respect du consentement de chaque personne rencontrée.</p>
        </div>
        <div className="hero-quick-grid">
          <Link to="/people" className="hero-action-btn primary">
            <Plus size={16} /> Personnes rencontrées
          </Link>
          <Link to="/follow-ups" className="hero-action-btn">
            <HeartHandshake size={16} /> Suivis à effectuer
          </Link>
          <Link to="/campaigns" className="hero-action-btn">
            <Flag size={16} /> Campagnes & sorties
          </Link>
          <Link to="/media" className="hero-action-btn gold">
            <Radio size={16} /> Médias & directs
          </Link>
        </div>
      </section>

      <div className="kpi-grid">
        <KpiCard label="Membres actifs" value={formatNumber(d?.activeMembers)} icon={<Users size={18} />} loading={q.isLoading} />
        <KpiCard label="Groupes actifs" value={formatNumber(d?.activeGroups)} icon={<UsersRound size={18} />} loading={q.isLoading} tone="midnight" />
        <KpiCard
          label="Campagnes organisées"
          value={formatNumber(d?.campaignsTotal)}
          hint={d ? `${formatNumber(d.campaignsDone)} sorties réalisées` : undefined}
          icon={<Flag size={18} />}
          loading={q.isLoading}
          tone="gold"
        />
        <KpiCard
          label="Rencontres sur la période"
          value={formatNumber(d?.encountersPeriod ?? d?.people.length)}
          hint={d ? `${formatNumber(d.peopleTotal)} au total` : undefined}
          icon={<UserCheck size={18} />}
          loading={q.isLoading}
        />
        <KpiCard label="Suivis en attente" value={formatNumber(d?.followPending)} icon={<HeartHandshake size={18} />} loading={q.isLoading} tone="gold" />
        <KpiCard label="Suivis réalisés (période)" value={formatNumber(d?.followDone)} icon={<CheckCircle2 size={18} />} loading={q.isLoading} tone="success" />
        <KpiCard label="Consentements actifs" value={formatNumber(d?.consentsActive)} icon={<ShieldCheck size={18} />} loading={q.isLoading} tone="success" />
        <KpiCard
          label="Objectifs atteints"
          value={goalRate === null ? '—' : `${goalRate} %`}
          hint={goalRate === null ? 'Aucun objectif défini' : `${goals.length} campagne(s) avec objectif`}
          icon={<CalendarClock size={18} />}
          loading={q.isLoading}
          tone="midnight"
        />
      </div>

      <div className="split" style={{ marginBottom: 20 }}>
        <Card title="Évolution des rencontres" subtitle={days > 120 ? 'Par mois' : 'Par semaine'}>
          {q.isLoading ? (
            <Skeleton height={200} />
          ) : d && d.people.length === 0 ? (
            <EmptyState title="Aucune rencontre sur la période" description="Les fiches enregistrées depuis l’application apparaîtront ici." />
          ) : (
            <AreaChart data={encounterSeries} label="Nombre de personnes rencontrées par période" />
          )}
        </Card>
        <Card title="Suivis" subtitle="Planifiés sur la période">
          {q.isLoading ? (
            <Skeleton height={150} />
          ) : (
            <DonutChart
              label="Répartition des suivis par statut"
              centerLabel="suivis"
              data={[
                { label: 'À faire', value: followCounts.pending ?? 0, color: 'var(--chart-2)' },
                { label: 'Réalisés', value: followCounts.completed ?? 0, color: 'var(--chart-3)' },
                { label: 'Annulés', value: followCounts.cancelled ?? 0, color: 'var(--chart-4)' },
              ]}
            />
          )}
        </Card>
      </div>

      <div className="grid-3">
        <Card title="Rencontres par groupe">
          {q.isLoading ? (
            <Skeleton height={120} />
          ) : byGroup.length ? (
            <HBarList data={byGroup} label="Rencontres par groupe" />
          ) : (
            <p className="muted">Aucune donnée sur la période.</p>
          )}
        </Card>
        <Card title="Participation aux campagnes" subtitle="Selon les comptes rendus">
          {q.isLoading ? (
            <Skeleton height={120} />
          ) : participation.length ? (
            <HBarList data={participation} label="Participants par campagne" color="var(--chart-2)" />
          ) : (
            <p className="muted">Aucun compte rendu sur la période.</p>
          )}
        </Card>
        <Card
          title="Prochaines activités"
          actions={
            <Link to="/campaigns" className="btn btn-ghost btn-sm">
              Tout voir
            </Link>
          }
        >
          {q.isLoading ? (
            <Skeleton height={120} />
          ) : d && d.upcoming.length ? (
            <ul className="list-rows">
              {d.upcoming.map((c) => (
                <li key={c.id}>
                  <div>
                    <strong>{c.title}</strong>
                    <div className="cell-sub">
                      {formatDate(c.start_date)}
                      {c.location && (
                        <>
                          {' · '}
                          <MapPin size={11} /> {c.location}
                        </>
                      )}
                    </div>
                  </div>
                  <Badge tone={labelOf(CAMPAIGN_STATUS, c.status).tone}>{labelOf(CAMPAIGN_STATUS, c.status).label}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Aucune activité planifiée.</p>
          )}
        </Card>
      </div>

      {goals.length > 0 && (
        <Card title="Objectifs et résultats par campagne" className="mt-20">
          <ul className="list-rows">
            {goals.map(({ c, goal, done }) => (
              <li key={c.id} style={{ display: 'grid', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <strong>{c.title}</strong>
                  <span className="muted">
                    {formatNumber(done)} / {formatNumber(goal)} rencontres
                  </span>
                </div>
                <Progress value={done} max={goal as number} label={`Objectif ${c.title}`} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
};
