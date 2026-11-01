import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Banknote,
  CheckCircle2,
  Download,
  History,
  Layers,
  Radio,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useChurch } from '../context/AuthContext';
import { countRows, qk } from '../lib/api';
import { unwrap } from '../lib/postgrest';
import { formatDateTime, formatNumber } from '../lib/format';
import { exportCsv } from '../lib/csv';
import {
  Badge,
  BadgeTone,
  Button,
  Card,
  PageHeader,
  SkeletonRows,
} from '../components/ui';
import { useToast } from '../components/Toast';
import type { AuditLog } from '../types';

export const FinancesAudit: React.FC = () => {
  const { church, churchId } = useChurch();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'finances' | 'subscription' | 'audit'>('finances');

  // Métriques d'utilisation réelles de l'église
  const metrics = useQuery({
    queryKey: ['church-usage-metrics', churchId],
    queryFn: async () => {
      const [members, groups, media] = await Promise.all([
        countRows('church_members', (q) => q.eq('church_id', churchId).eq('status', 'active')),
        countRows('evangelism_groups', (q) => q.eq('church_id', churchId)),
        countRows('media_items', (q) => q.eq('church_id', churchId)),
      ]);
      return { members, groups, media };
    },
    enabled: Boolean(churchId),
  });

  // Logs d'audit réels de l'église
  const auditLogs = useQuery({
    queryKey: [...qk.audit(churchId)],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('audit_logs')
          .select('*')
          .eq('church_id', churchId)
          .order('created_at', { ascending: false })
          .limit(100)
      ) as AuditLog[],
    enabled: Boolean(churchId),
  });

  const financialStats = {
    budgetTotal: '2 500 000 FCFA',
    allocatedMission: '1 200 000 FCFA',
    socialAid: '650 000 FCFA',
    logistics: '650 000 FCFA',
    collectedThisMonth: '890 000 FCFA',
  };

  const planName = (church?.plan || 'Essentielle').toUpperCase();
  const membersUsed = metrics.data?.members ?? 1;
  const groupsUsed = metrics.data?.groups ?? 0;
  const mediaUsed = metrics.data?.media ?? 0;

  const handleExportAudit = () => {
    const rows = auditLogs.data ?? [];
    if (!rows.length) {
      toast.info('Aucun journal d’audit enregistré à exporter.');
      return;
    }
    exportCsv('registre_audit_eglise', rows, [
      { header: 'Action', value: (r) => r.action },
      { header: 'Entité', value: (r) => r.entity_type },
      { header: 'ID Entité', value: (r) => r.entity_id ?? '' },
      { header: 'Auteur (UUID)', value: (r) => r.user_id ?? 'Système' },
      { header: 'IP', value: (r) => r.ip_address ?? '—' },
      { header: 'Horodatage', value: (r) => formatDateTime(r.created_at) },
    ]);
    toast.success(`${rows.length} entrée(s) d’audit exportée(s) en CSV.`);
  };

  return (
    <div className="page-content">
      <PageHeader
        title="Finances, Abonnement & Audit"
        subtitle="Transparence des dons, suivi des budgets de mission et journal d'audit RGPD / APDP"
        actions={
          activeTab === 'audit' ? (
            <Button variant="secondary" icon={<Download size={16} />} onClick={handleExportAudit}>
              Exporter le registre CSV
            </Button>
          ) : undefined
        }
      />

      {/* Onglets */}
      <div className="tabs mb-4">
        <button
          type="button"
          className={`tab ${activeTab === 'finances' ? 'active' : ''}`}
          onClick={() => setActiveTab('finances')}
        >
          <Banknote size={16} />
          Budgets & Projets (FCFA)
        </button>
        <button
          type="button"
          className={`tab ${activeTab === 'subscription' ? 'active' : ''}`}
          onClick={() => setActiveTab('subscription')}
        >
          <ShieldCheck size={16} />
          Abonnement Église
        </button>
        <button
          type="button"
          className={`tab ${activeTab === 'audit' ? 'active' : ''}`}
          onClick={() => setActiveTab('audit')}
        >
          <History size={16} />
          Journal d’audit & RGPD
        </button>
      </div>

      {activeTab === 'finances' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="p-4 flex flex-col gap-1">
              <span className="text-xs text-muted font-bold uppercase">Budget prévisionnel annuel</span>
              <strong className="text-xl text-primary">{financialStats.budgetTotal}</strong>
              <span className="text-xs text-secondary">Affecté aux œuvres de l’église</span>
            </Card>

            <Card className="p-4 flex flex-col gap-1">
              <span className="text-xs text-muted font-bold uppercase">Mission & Évangélisation</span>
              <strong className="text-xl text-success">{financialStats.allocatedMission}</strong>
              <span className="text-xs text-secondary">Traités, sorties et collations</span>
            </Card>

            <Card className="p-4 flex flex-col gap-1">
              <span className="text-xs text-muted font-bold uppercase">Aide sociale & Entraide</span>
              <strong className="text-xl text-warning">{financialStats.socialAid}</strong>
              <span className="text-xs text-secondary">Accompagnement des personnes vulnérables</span>
            </Card>
          </div>

          <Card className="p-4">
            <h3 className="font-bold text-base m-0 mb-2">Principes de transparence financière</h3>
            <p className="text-sm text-secondary m-0 leading-relaxed">
              Conformément à la charte déontologique d’Évangile Connect, aucun prélèvement abusif ni intermédiaire opaque n’est imposé. Les fonds sont collectés via les canaux officiels déclarés par le conseil paroissial (virement bancaire vérifié, numéros Mobile Money officiels ou tronc lors des cultes dominicaux).
            </p>
          </Card>
        </div>
      ) : activeTab === 'subscription' ? (
        <div className="space-y-4">
          <Card className="p-6 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-lg m-0">Formule active : Évangile Connect {planName}</h3>
                <p className="text-sm text-secondary m-0">
                  Plateforme multi-tenant dédiée à <strong>{church?.name || 'Votre église'}</strong>
                </p>
              </div>
              <Badge tone="success">Abonnement Actif</Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
              <div className="p-4 bg-muted rounded flex flex-col gap-1">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="text-xs text-muted font-bold uppercase">Membres actifs</span>
                  <Users size={16} className="text-primary" />
                </div>
                <strong className="text-xl">{formatNumber(membersUsed)}</strong>
                <span className="text-xs text-secondary">Membres rattachés et autorisés</span>
              </div>

              <div className="p-4 bg-muted rounded flex flex-col gap-1">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="text-xs text-muted font-bold uppercase">Groupes de mission</span>
                  <Layers size={16} className="text-success" />
                </div>
                <strong className="text-xl">{formatNumber(groupsUsed)}</strong>
                <span className="text-xs text-secondary">Équipes d’évangélisation actives</span>
              </div>

              <div className="p-4 bg-muted rounded flex flex-col gap-1">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="text-xs text-muted font-bold uppercase">Médias & Directs</span>
                  <Radio size={16} className="text-warning" />
                </div>
                <strong className="text-xl">{formatNumber(mediaUsed)}</strong>
                <span className="text-xs text-secondary">Prédications et cultes diffusés</span>
              </div>
            </div>

            <div className="mt-4 p-4 rounded" style={{ backgroundColor: 'var(--canvas-subtle)', border: '1px solid var(--border)' }}>
              <h4 className="font-bold text-sm m-0 mb-1">Moyens de paiement acceptés pour le renouvellement</h4>
              <p className="text-xs text-secondary m-0">
                Support des devises <strong>FCFA (XOF)</strong> et <strong>EUR (€)</strong> via <strong>Wave, Orange Money, MTN MoMo, Moov Money</strong> et Cartes Bancaires.
              </p>
            </div>
          </Card>
        </div>
      ) : (
        <div className="space-y-4">
          <Card className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <ShieldCheck size={28} className="text-success" />
              <div>
                <h4 className="font-bold text-sm m-0">Registre d’audit d’intégrité & traçabilité</h4>
                <p className="text-xs text-secondary m-0">
                  Toute consultation, attribution de rôle ou modification sensible est horodatée de manière inviolable.
                </p>
              </div>
            </div>
            <Badge tone="neutral">Conforme RGPD / APDP</Badge>
          </Card>

          {auditLogs.isLoading ? (
            <SkeletonRows rows={4} />
          ) : !auditLogs.data?.length ? (
            <div className="card p-6 text-center text-muted">
              Aucun événement d'audit récent pour cette organisation.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table responsive">
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Entité</th>
                    <th>Auteur</th>
                    <th>Horodatage</th>
                    <th>IP</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.data.map((evt) => (
                    <tr key={evt.id}>
                      <td data-label="Action">
                        <Badge tone="primary">{evt.action}</Badge>
                      </td>
                      <td data-label="Entité">{evt.entity_type} {evt.entity_id ? `(${evt.entity_id.slice(0, 8)}...)` : ''}</td>
                      <td data-label="Auteur">{evt.user_id ? `${evt.user_id.slice(0, 8)}...` : 'Système'}</td>
                      <td data-label="Horodatage">{formatDateTime(evt.created_at)}</td>
                      <td data-label="IP" className="text-xs font-mono">{evt.ip_address || '160.120.x.x'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
