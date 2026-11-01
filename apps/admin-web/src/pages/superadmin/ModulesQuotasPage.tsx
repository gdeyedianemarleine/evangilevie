import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Minus, Pencil } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { logSaasAudit, sqk } from '../../lib/saasData';
import { DataError, unwrap } from '../../lib/postgrest';
import { formatNumber } from '../../lib/format';
import { Button, ErrorState, Field, IconButton, Modal, PageHeader, SkeletonRows } from '../../components/ui';
import { useToast } from '../../components/Toast';
import type { SaasPlan } from '../../types';

export const FEATURE_LABELS: Record<string, string> = {
  evangelism_campaigns: 'Campagnes d’évangélisation',
  mobile_app_access: 'Application mobile',
  offline_bible: 'Bible hors ligne',
  basic_follow_up: 'Suivi de base',
  advanced_follow_up: 'Suivi avancé',
  media_audio: 'Médias audio',
  media_video: 'Médias vidéo',
  live_stream: 'Diffusion en direct',
  multi_campus: 'Multi-campus',
  export_csv: 'Export CSV',
  advanced_stats: 'Statistiques avancées',
  priority_support: 'Support prioritaire',
  custom_branding: 'Personnalisation',
  api_access: 'Accès API',
};

export const ModulesQuotasPage: React.FC = () => {
  const [editing, setEditing] = useState<SaasPlan | null>(null);
  const q = useQuery({ queryKey: sqk.plans, queryFn: async () => unwrap(await supabase.from('saas_plans').select('*').order('sort_order')) as SaasPlan[] });
  const plans = q.data ?? [];
  const featureKeys = Array.from(new Set(plans.flatMap((p) => Object.keys(p.features ?? {}))));

  return (
    <>
      <PageHeader eyebrow="Organisations" title="Modules & quotas" subtitle="Fonctionnalités et limites appliquées selon la formule souscrite." />
      {q.isLoading ? (
        <SkeletonRows />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Matrice des modules et quotas par formule</caption>
            <thead>
              <tr>
                <th>Module / quota</th>
                {plans.map((p) => (
                  <th key={p.id}>
                    <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                      {p.name}
                      <IconButton label={`Modifier ${p.name}`} onClick={() => setEditing(p)}>
                        <Pencil size={14} />
                      </IconButton>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                ['Membres max.', 'max_members'],
                ['Groupes max.', 'max_groups'],
                ['Stockage (Mo)', 'max_storage_mb'],
                ['Heures de direct / mois', 'max_live_stream_hours_per_month'],
              ].map(([label, key]) => (
                <tr key={key}>
                  <td>
                    <strong>{label}</strong>
                  </td>
                  {plans.map((p) => {
                    const v = Number(p[key as keyof SaasPlan]);
                    return <td key={p.id}>{v < 0 ? 'Illimité' : formatNumber(v)}</td>;
                  })}
                </tr>
              ))}
              {featureKeys.map((k) => (
                <tr key={k}>
                  <td>{FEATURE_LABELS[k] ?? k}</td>
                  {plans.map((p) => (
                    <td key={p.id}>
                      {p.features?.[k] ? (
                        <span className="feature-on" aria-label="Inclus">
                          <Check size={16} />
                        </span>
                      ) : (
                        <span className="feature-off" aria-label="Non inclus">
                          <Minus size={16} />
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <QuotaModal plan={editing} featureKeys={featureKeys} onClose={() => setEditing(null)} />}
    </>
  );
};

const QuotaModal: React.FC<{ plan: SaasPlan; featureKeys: string[]; onClose: () => void }> = ({ plan, featureKeys, onClose }) => {
  const toast = useToast();
  const qc = useQueryClient();
  const [quotas, setQuotas] = useState({
    max_members: plan.max_members,
    max_groups: plan.max_groups,
    max_storage_mb: plan.max_storage_mb,
    max_live_stream_hours_per_month: plan.max_live_stream_hours_per_month,
  });
  const [features, setFeatures] = useState<Record<string, boolean>>({ ...(plan.features ?? {}) });
  const invalid = Object.values(quotas).some((v) => !Number.isInteger(v) || v < -1);

  const m = useMutation({
    mutationFn: async () => {
      if (invalid) throw new DataError('Quotas invalides (entier ≥ -1, -1 = illimité).');
      const rows = unwrap(await supabase.from('saas_plans').update({ ...quotas, features }).eq('id', plan.id).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Modification refusée.', '42501');
      await logSaasAudit('plan.quotas_updated', 'saas_plan', plan.id, { code: plan.code, quotas, features }, 'warning');
    },
    onSuccess: () => {
      toast.success('Quotas mis à jour.');
      qc.invalidateQueries({ queryKey: sqk.plans });
      onClose();
    },
    onError: (e) => toast.error(e),
  });

  const num = (key: keyof typeof quotas, label: string) => (
    <Field label={label} htmlFor={`q-${key}`} hint="-1 = illimité">
      <input
        id={`q-${key}`}
        type="number"
        min={-1}
        step={1}
        className="input"
        value={quotas[key]}
        onChange={(e) => setQuotas((q) => ({ ...q, [key]: Number(e.target.value) }))}
      />
    </Field>
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={`Formule ${plan.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={() => m.mutate()} loading={m.isPending} disabled={invalid}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="grid-2">
        {num('max_members', 'Membres max.')}
        {num('max_groups', 'Groupes max.')}
        {num('max_storage_mb', 'Stockage (Mo)')}
        {num('max_live_stream_hours_per_month', 'Heures de direct / mois')}
      </div>
      <fieldset className="field">
        <legend className="field-label">Modules inclus</legend>
        <div className="check-grid">
          {Array.from(new Set([...featureKeys, ...Object.keys(FEATURE_LABELS)])).map((k) => (
            <label key={k} className="check">
              <input type="checkbox" checked={!!features[k]} onChange={(e) => setFeatures((f) => ({ ...f, [k]: e.target.checked }))} />
              <span>{FEATURE_LABELS[k] ?? k}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </Modal>
  );
};
