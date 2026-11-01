import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, Plus, TriangleAlert } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { fetchChurchOptions, logSaasAudit, sqk } from '../../lib/saasData';
import { DataError, unwrap } from '../../lib/postgrest';
import { SEVERITY, formatDateTime, labelOf } from '../../lib/format';
import { Badge, Button, EmptyState, ErrorState, Field, Modal, PageHeader, Select, SkeletonRows, Tabs, Toolbar } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import type { SaasAlert } from '../../types';

const TYPES = ['system', 'quota_warning', 'payment_failed', 'security', 'abuse', 'performance', 'streaming', 'billing', 'database', 'auth', 'backup', 'sms_gateway'];
const TYPE_LABELS: Record<string, string> = {
  system: 'Système',
  quota_warning: 'Quota',
  payment_failed: 'Paiement échoué',
  security: 'Sécurité',
  abuse: 'Abus',
  performance: 'Performance',
  streaming: 'Streaming',
  billing: 'Facturation',
  database: 'Base de données',
  auth: 'Authentification',
  backup: 'Sauvegarde',
  sms_gateway: 'Passerelle SMS',
};

export const AlertsPage: React.FC = () => {
  const toast = useToast();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [tab, setTab] = useState('open');
  const [severity, setSeverity] = useState('');
  const [type, setType] = useState('');
  const [creating, setCreating] = useState(false);

  const q = useQuery({
    queryKey: [...sqk.alerts, { tab, severity, type }],
    queryFn: async () => {
      let query = supabase.from('saas_alerts').select('*, church:churches(id, name)').eq('is_resolved', tab === 'resolved');
      if (severity) query = query.eq('severity', severity);
      if (type) query = query.eq('type', type);
      return unwrap(await query.order('created_at', { ascending: false }).limit(200)) as SaasAlert[];
    },
  });

  const resolve = useMutation({
    mutationFn: async (a: SaasAlert) => {
      const rows = unwrap(
        await supabase
          .from('saas_alerts')
          .update({ is_resolved: true, resolved_at: new Date().toISOString(), resolved_by: user?.id })
          .eq('id', a.id)
          .select('id'),
      ) as unknown[];
      if (!rows.length) throw new DataError('Action refusée.', '42501');
      await logSaasAudit('alert.resolved', 'saas_alert', a.id, { title: a.title });
    },
    onSuccess: () => {
      toast.success('Alerte résolue.');
      qc.invalidateQueries({ queryKey: sqk.alerts });
      qc.invalidateQueries({ queryKey: sqk.metrics });
    },
    onError: (e) => toast.error(e),
  });

  return (
    <>
      <PageHeader
        eyebrow="Pilotage"
        title="Alertes système"
        subtitle="Incidents de paiement, quotas, sécurité et disponibilité."
        actions={<Button icon={<Plus size={16} />} onClick={() => setCreating(true)}>Nouvelle alerte</Button>}
      />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'open', label: 'À traiter' }, { id: 'resolved', label: 'Résolues' }]} />
      <Toolbar>
        <Select
          label="Gravité"
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          options={[{ value: '', label: 'Toutes gravités' }, ...['low', 'medium', 'high', 'critical'].map((s) => ({ value: s, label: labelOf(SEVERITY, s).label }))]}
        />
        <Select label="Type" value={type} onChange={(e) => setType(e.target.value)} options={[{ value: '', label: 'Tous types' }, ...TYPES.map((t) => ({ value: t, label: TYPE_LABELS[t] }))]} />
      </Toolbar>
      {q.isLoading ? (
        <SkeletonRows />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <EmptyState icon={<TriangleAlert size={26} />} title={tab === 'open' ? 'Aucune alerte à traiter' : 'Aucune alerte résolue'} />
      ) : (
        <div className="table-wrap">
          <table className="table responsive">
            <thead>
              <tr>
                <th>Alerte</th>
                <th>Type</th>
                <th>Église</th>
                <th>Gravité</th>
                <th>Date</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((a) => (
                <tr key={a.id}>
                  <td data-label="Alerte">
                    <strong>{a.title}</strong>
                    <span className="cell-sub" style={{ display: 'block' }}>
                      {a.message}
                    </span>
                  </td>
                  <td data-label="Type">{TYPE_LABELS[a.type] ?? a.type}</td>
                  <td data-label="Église">{a.church?.name ?? 'Plateforme'}</td>
                  <td data-label="Gravité">
                    <Badge tone={labelOf(SEVERITY, a.severity).tone}>{labelOf(SEVERITY, a.severity).label}</Badge>
                  </td>
                  <td data-label="Date" className="nowrap">
                    {formatDateTime(a.created_at)}
                    {a.resolved_at && <span className="cell-sub" style={{ display: 'block' }}>Résolue {formatDateTime(a.resolved_at)}</span>}
                  </td>
                  <td className="row-actions">
                    {!a.is_resolved && (
                      <Button size="sm" variant="secondary" icon={<CheckCircle2 size={14} />} onClick={() => resolve.mutate(a)} disabled={resolve.isPending}>
                        Résoudre
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creating && <AlertForm onClose={() => setCreating(false)} />}
    </>
  );
};

const schema = z.object({
  title: z.string().trim().min(3).max(255),
  message: z.string().trim().min(5).max(2000),
  type: z.string().min(1),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  church_id: z.string().optional(),
});

const AlertForm: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const toast = useToast();
  const qc = useQueryClient();
  const churches = useQuery({ queryKey: sqk.churchOptions, queryFn: fetchChurchOptions });
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { title: '', message: '', type: 'system', severity: 'medium', church_id: '' } });
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof schema>) => {
      const row = unwrap(await supabase.from('saas_alerts').insert({ ...v, church_id: v.church_id || null }).select('id').single()) as { id: string };
      await logSaasAudit('alert.created', 'saas_alert', row.id, { title: v.title, severity: v.severity });
    },
    onSuccess: () => {
      toast.success('Alerte créée.');
      qc.invalidateQueries({ queryKey: sqk.alerts });
      qc.invalidateQueries({ queryKey: sqk.metrics });
      onClose();
    },
    onError: (e) => toast.error(e),
  });
  const errors = form.formState.errors;
  return (
    <Modal
      open
      onClose={onClose}
      title="Nouvelle alerte"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="alert-form" loading={m.isPending}>
            Créer
          </Button>
        </>
      }
    >
      <form id="alert-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        <Field label="Titre" htmlFor="al-title" required error={errors.title?.message}>
          <input id="al-title" className="input" {...form.register('title')} />
        </Field>
        <Field label="Message" htmlFor="al-msg" required error={errors.message?.message}>
          <textarea id="al-msg" className="input" rows={3} {...form.register('message')} />
        </Field>
        <div className="grid-2">
          <Field label="Type" htmlFor="al-type">
            <select id="al-type" className="input" {...form.register('type')}>
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Gravité" htmlFor="al-sev">
            <select id="al-sev" className="input" {...form.register('severity')}>
              {['low', 'medium', 'high', 'critical'].map((s) => (
                <option key={s} value={s}>
                  {labelOf(SEVERITY, s).label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Église concernée" htmlFor="al-church" hint="Laisser vide pour une alerte plateforme.">
          <select id="al-church" className="input" {...form.register('church_id')}>
            <option value="">Plateforme</option>
            {(churches.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      </form>
    </Modal>
  );
};
