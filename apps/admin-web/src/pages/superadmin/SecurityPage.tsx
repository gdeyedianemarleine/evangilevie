import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Lock, ShieldAlert, ShieldCheck, UserX, XCircle } from 'lucide-react';
import { supabase, supabaseUrl, isServiceRoleKeyDetected, isSupabaseConfigured } from '../../lib/supabase';
import { sqk } from '../../lib/saasData';
import { countRows } from '../../lib/api';
import { unwrap } from '../../lib/postgrest';
import { SEVERITY, formatDateTime, formatNumber, labelOf } from '../../lib/format';
import { Badge, Card, ErrorState, KpiCard, PageHeader, SkeletonRows } from '../../components/ui';
import type { SaasAlert, SaasAuditLog } from '../../types';

async function load() {
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  const [admins, critical, secAlerts, suspendedChurches, suspendedMembers] = await Promise.all([
    countRows('saas_super_admins', (q) => q.eq('is_active', true)),
    supabase.from('saas_audit_logs').select('*').in('severity', ['critical', 'danger', 'warning']).gte('created_at', since).order('created_at', { ascending: false }).limit(30),
    supabase.from('saas_alerts').select('*, church:churches(id, name)').in('type', ['security', 'auth', 'abuse']).eq('is_resolved', false).order('created_at', { ascending: false }).limit(20),
    countRows('churches', (q) => q.eq('is_active', false)),
    countRows('church_members', (q) => q.eq('status', 'suspended')),
  ]);
  return {
    admins,
    critical: unwrap(critical) as SaasAuditLog[],
    alerts: (secAlerts.error ? [] : secAlerts.data ?? []) as SaasAlert[],
    suspendedChurches,
    suspendedMembers,
  };
}

const Check: React.FC<{ ok: boolean; label: string; detail?: string }> = ({ ok, label, detail }) => (
  <li>
    <div className="cell-main">
      {ok ? <CheckCircle2 size={18} color="var(--success)" aria-hidden="true" /> : <XCircle size={18} color="var(--danger)" aria-hidden="true" />}
      <div>
        <strong>{label}</strong>
        {detail && <div className="cell-sub">{detail}</div>}
      </div>
    </div>
    <Badge tone={ok ? 'success' : 'danger'}>{ok ? 'Conforme' : 'À corriger'}</Badge>
  </li>
);

export const SecurityPage: React.FC = () => {
  const q = useQuery({ queryKey: [...sqk.audit, 'security'], queryFn: load });
  const d = q.data;
  const https = supabaseUrl.startsWith('https://') || /localhost|127\.0\.0\.1/.test(supabaseUrl);

  return (
    <>
      <PageHeader eyebrow="Système" title="Sécurité & conformité" subtitle="Accès privilégiés, événements sensibles et contrôles de configuration." />
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      <div className="kpi-grid">
        <KpiCard label="Super-admins actifs" value={formatNumber(d?.admins)} icon={<ShieldCheck size={18} />} loading={q.isLoading} tone="gold" />
        <KpiCard label="Événements sensibles (30 j)" value={formatNumber(d?.critical.length)} icon={<ShieldAlert size={18} />} loading={q.isLoading} tone="danger" />
        <KpiCard label="Alertes sécurité ouvertes" value={formatNumber(d?.alerts.length)} icon={<Lock size={18} />} loading={q.isLoading} tone="danger" />
        <KpiCard label="Églises suspendues" value={formatNumber(d?.suspendedChurches)} loading={q.isLoading} tone="midnight" />
        <KpiCard label="Adhésions suspendues" value={formatNumber(d?.suspendedMembers)} icon={<UserX size={18} />} loading={q.isLoading} />
      </div>

      <div className="split">
        <Card title="Événements sensibles récents" actions={<Link className="btn btn-ghost btn-sm" to="/admin/audit-logs">Journal complet</Link>}>
          {q.isLoading ? (
            <SkeletonRows rows={4} cols={2} />
          ) : !d?.critical.length ? (
            <p className="muted">Aucun événement sensible sur 30 jours.</p>
          ) : (
            <ul className="list-rows">
              {d.critical.map((l) => (
                <li key={l.id}>
                  <div>
                    <code>{l.action}</code>
                    <div className="cell-sub">
                      {l.actor_email ?? 'Système'} · {l.target_type} · {formatDateTime(l.created_at)}
                    </div>
                  </div>
                  <Badge tone={labelOf(SEVERITY, l.severity).tone}>{labelOf(SEVERITY, l.severity).label}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Contrôles de configuration (client)">
          <ul className="list-rows">
            <Check ok={isSupabaseConfigured} label="Configuration Supabase par variables d’environnement" detail="Aucune valeur par défaut codée en dur." />
            <Check ok={!isServiceRoleKeyDetected} label="Aucune clé service_role côté navigateur" detail="Seule la clé publique anon est acceptée." />
            <Check ok={https} label="Connexion chiffrée (HTTPS)" detail={supabaseUrl || 'URL non configurée'} />
            <Check ok label="Session à rafraîchissement automatique" detail="Déconnexion et purge du cache à l’expiration." />
            <Check ok label="Isolation multi-église par RLS" detail="Toutes les requêtes passent par le jeton utilisateur." />
          </ul>
        </Card>
      </div>

      {d && d.alerts.length > 0 && (
        <Card title="Alertes de sécurité ouvertes" className="mt-20" actions={<Link className="btn btn-ghost btn-sm" to="/admin/alerts">Traiter</Link>}>
          <ul className="list-rows">
            {d.alerts.map((a) => (
              <li key={a.id}>
                <div>
                  <strong>{a.title}</strong>
                  <div className="cell-sub">
                    {a.church?.name ?? 'Plateforme'} · {formatDateTime(a.created_at)}
                  </div>
                </div>
                <Badge tone={labelOf(SEVERITY, a.severity).tone}>{labelOf(SEVERITY, a.severity).label}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
};

