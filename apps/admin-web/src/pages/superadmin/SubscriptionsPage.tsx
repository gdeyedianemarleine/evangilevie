import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CalendarPlus, Check, CreditCard, Minus, Pencil, Plus, XCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { fetchChurchOptions, logSaasAudit, sqk } from '../../lib/saasData';
import { DataError, unwrap } from '../../lib/postgrest';
import { SUB_STATUS, formatDate, formatMoney, labelOf } from '../../lib/format';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Modal,
  PageHeader,
  Select,
  SkeletonRows,
  Tabs,
  Toolbar,
  useConfirm,
} from '../../components/ui';
import { useToast } from '../../components/Toast';
import { FEATURE_LABELS } from './ModulesQuotasPage';
import type { SaasPlan, SaasSubscription } from '../../types';

const usePlans = () => useQuery({ queryKey: sqk.plans, queryFn: async () => unwrap(await supabase.from('saas_plans').select('*').order('sort_order')) as SaasPlan[] });

export const SubscriptionsPage: React.FC = () => {
  const [tab, setTab] = useState('plans');
  return (
    <>
      <PageHeader eyebrow="Commercial" title="Plans & abonnements" subtitle="Catalogue des formules et abonnements des églises." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'plans', label: 'Formules' }, { id: 'subs', label: 'Abonnements' }]} />
      {tab === 'plans' ? <PlansTab /> : <SubsTab />}
    </>
  );
};

// --------------------------------------------------------------------
const PlansTab: React.FC = () => {
  const q = usePlans();
  const [editing, setEditing] = useState<SaasPlan | 'new' | null>(null);
  if (q.isLoading) return <SkeletonRows rows={3} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return (
    <>
      <Toolbar>
        <span style={{ flex: 1 }} />
        <Button icon={<Plus size={16} />} onClick={() => setEditing('new')}>
          Nouvelle formule
        </Button>
      </Toolbar>
      <div className="grid-3">
        {(q.data ?? []).map((p) => (
          <article key={p.id} className={`plan-card ${p.is_popular ? 'popular' : ''}`}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
              <div>
                <h3>{p.name}</h3>
                <p className="cell-sub">{p.tagline}</p>
              </div>
              <IconButton label={`Modifier ${p.name}`} onClick={() => setEditing(p)}>
                <Pencil size={16} />
              </IconButton>
            </div>
            <div className="plan-price">
              {formatMoney(p.price_xof, 'XOF')} <small className="muted">/ {p.billing_interval.startsWith('y') ? 'an' : 'mois'}</small>
            </div>
            <div className="cell-sub">{formatMoney(p.price_eur, 'EUR')}</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {p.is_active ? <Badge tone="success">Active</Badge> : <Badge>Inactive</Badge>}
              {p.is_public ? <Badge tone="info">Publique</Badge> : <Badge>Privée</Badge>}
              {p.is_popular && <Badge tone="gold">Populaire</Badge>}
            </div>
            <ul className="feature-list">
              {Object.entries(p.features ?? {}).map(([k, v]) => (
                <li key={k} className={v ? 'feature-on' : 'feature-off'}>
                  {v ? <Check size={14} /> : <Minus size={14} />} <span style={{ color: 'var(--text-2)' }}>{FEATURE_LABELS[k] ?? k}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      {editing && <PlanModal plan={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
};

const planSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[a-z0-9_]+$/, 'Minuscules, chiffres et _ uniquement.'),
  name: z.string().trim().min(2).max(100),
  tagline: z.string().trim().max(255).optional(),
  description: z.string().trim().max(2000).optional(),
  price_xof: z.coerce.number().min(0),
  price_eur: z.coerce.number().min(0),
  billing_interval: z.enum(['monthly', 'yearly', 'custom']),
  sort_order: z.coerce.number().int(),
  is_active: z.boolean(),
  is_public: z.boolean(),
  is_popular: z.boolean(),
});

const PlanModal: React.FC<{ plan?: SaasPlan; onClose: () => void }> = ({ plan, onClose }) => {
  const toast = useToast();
  const qc = useQueryClient();
  const form = useForm<z.infer<typeof planSchema>>({
    resolver: zodResolver(planSchema),
    defaultValues: {
      code: plan?.code ?? '',
      name: plan?.name ?? '',
      tagline: plan?.tagline ?? '',
      description: plan?.description ?? '',
      price_xof: plan?.price_xof ?? 0,
      price_eur: plan?.price_eur ?? 0,
      billing_interval: (plan?.billing_interval === 'year' || plan?.billing_interval === 'yearly' ? 'yearly' : plan?.billing_interval === 'custom' ? 'custom' : 'monthly') as 'monthly',
      sort_order: plan?.sort_order ?? 10,
      is_active: plan?.is_active ?? true,
      is_public: plan?.is_public ?? true,
      is_popular: plan?.is_popular ?? false,
    },
  });
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof planSchema>) => {
      const payload = { ...v, tagline: v.tagline || null, description: v.description || null };
      if (plan) {
        const rows = unwrap(await supabase.from('saas_plans').update(payload).eq('id', plan.id).select('id')) as unknown[];
        if (!rows.length) throw new DataError('Modification refusée.', '42501');
        await logSaasAudit('plan.updated', 'saas_plan', plan.id, { code: v.code }, 'warning');
      } else {
        const row = unwrap(await supabase.from('saas_plans').insert({ ...payload, features: {} }).select('id').single()) as { id: string };
        await logSaasAudit('plan.created', 'saas_plan', row.id, { code: v.code });
      }
    },
    onSuccess: () => {
      toast.success('Formule enregistrée.');
      qc.invalidateQueries({ queryKey: sqk.plans });
      onClose();
    },
    onError: (e) => toast.error(e),
  });
  const errors = form.formState.errors;
  return (
    <Modal
      open
      onClose={onClose}
      title={plan ? `Modifier ${plan.name}` : 'Nouvelle formule'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="plan-form" loading={m.isPending}>
            Enregistrer
          </Button>
        </>
      }
    >
      <form id="plan-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        <div className="grid-2">
          <Field label="Code" htmlFor="pl-code" required error={errors.code?.message} hint="Utilisé par churches.plan">
            <input id="pl-code" className="input" disabled={!!plan} {...form.register('code')} />
          </Field>
          <Field label="Nom" htmlFor="pl-name" required error={errors.name?.message}>
            <input id="pl-name" className="input" {...form.register('name')} />
          </Field>
        </div>
        <Field label="Accroche" htmlFor="pl-tag">
          <input id="pl-tag" className="input" {...form.register('tagline')} />
        </Field>
        <Field label="Description" htmlFor="pl-desc">
          <textarea id="pl-desc" className="input" rows={2} {...form.register('description')} />
        </Field>
        <div className="grid-3">
          <Field label="Prix XOF" htmlFor="pl-xof" error={errors.price_xof?.message}>
            <input id="pl-xof" type="number" min={0} className="input" {...form.register('price_xof')} />
          </Field>
          <Field label="Prix EUR" htmlFor="pl-eur" error={errors.price_eur?.message}>
            <input id="pl-eur" type="number" min={0} step="0.01" className="input" {...form.register('price_eur')} />
          </Field>
          <Field label="Facturation" htmlFor="pl-int">
            <select id="pl-int" className="input" {...form.register('billing_interval')}>
              <option value="monthly">Mensuelle</option>
              <option value="yearly">Annuelle</option>
              <option value="custom">Sur devis</option>
            </select>
          </Field>
        </div>
        <Field label="Ordre d’affichage" htmlFor="pl-sort">
          <input id="pl-sort" type="number" className="input" {...form.register('sort_order')} />
        </Field>
        <div className="check-grid">
          <label className="check">
            <input type="checkbox" {...form.register('is_active')} /> <span>Active</span>
          </label>
          <label className="check">
            <input type="checkbox" {...form.register('is_public')} /> <span>Publique</span>
          </label>
          <label className="check">
            <input type="checkbox" {...form.register('is_popular')} /> <span>Mise en avant</span>
          </label>
        </div>
      </form>
    </Modal>
  );
};

// --------------------------------------------------------------------
const SubsTab: React.FC = () => {
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const plans = usePlans();
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const q = useQuery({
    queryKey: [...sqk.subscriptions, { status }],
    queryFn: async () => {
      let query = supabase.from('saas_subscriptions').select('*, church:churches(id, name, city), plan:saas_plans(id, code, name, price_xof)');
      if (status) query = query.eq('status', status);
      return unwrap(await query.order('current_period_end', { ascending: true }).limit(500)) as SaasSubscription[];
    },
  });

  const update = useMutation({
    mutationFn: async ({ s, patch, action }: { s: SaasSubscription; patch: Record<string, unknown>; action: string }) => {
      const rows = unwrap(await supabase.from('saas_subscriptions').update(patch).eq('id', s.id).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Action refusée.', '42501');
      await logSaasAudit(`subscription.${action}`, 'saas_subscription', s.id, { church: s.church?.name, ...patch }, 'warning');
    },
    onSuccess: () => {
      toast.success('Abonnement mis à jour.');
      qc.invalidateQueries({ queryKey: sqk.subscriptions });
      qc.invalidateQueries({ queryKey: sqk.metrics });
      qc.invalidateQueries({ queryKey: sqk.churches });
    },
    onError: (e) => toast.error(e),
  });

  const extend = (s: SaasSubscription) => {
    const end = new Date(s.current_period_end);
    end.setMonth(end.getMonth() + 1);
    update.mutate({ s, patch: { current_period_end: end.toISOString(), status: s.status === 'expired' ? 'active' : s.status }, action: 'extended' });
  };

  const now = Date.now();
  return (
    <>
      <Toolbar>
        <Select
          label="Statut"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[{ value: '', label: 'Tous les statuts' }, ...Object.entries(SUB_STATUS).map(([value, v]) => ({ value, label: v.label }))]}
        />
        <span style={{ flex: 1 }} />
        <Button icon={<Plus size={16} />} onClick={() => setCreating(true)}>
          Nouvel abonnement
        </Button>
      </Toolbar>
      {q.isLoading ? (
        <SkeletonRows />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <EmptyState icon={<CreditCard size={26} />} title="Aucun abonnement" />
      ) : (
        <div className="table-wrap">
          <table className="table responsive">
            <thead>
              <tr>
                <th>Église</th>
                <th>Formule</th>
                <th>Statut</th>
                <th>Échéance</th>
                <th>Renouvellement</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((s) => {
                const soon = new Date(s.current_period_end).getTime() - now < 7 * 86400_000;
                return (
                  <tr key={s.id}>
                    <td data-label="Église">
                      <strong>{s.church?.name ?? '—'}</strong>
                      <span className="cell-sub" style={{ display: 'block' }}>
                        {s.church?.city}
                      </span>
                    </td>
                    <td data-label="Formule">
                      <label>
                        <span className="sr-only">Formule de {s.church?.name}</span>
                        <select
                          className="input input-sm"
                          value={s.plan_id}
                          onChange={async (e) => {
                            const target = plans.data?.find((p) => p.id === e.target.value);
                            const { confirmed } = await confirm({
                              title: 'Changer de formule ?',
                              message: `${s.church?.name} passera à la formule « ${target?.name} ». La formule de l’église est synchronisée automatiquement.`,
                              confirmLabel: 'Changer',
                              tone: 'primary',
                            });
                            if (confirmed) update.mutate({ s, patch: { plan_id: e.target.value }, action: 'plan_changed' });
                          }}
                        >
                          {(plans.data ?? []).map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </td>
                    <td data-label="Statut">
                      <Badge tone={labelOf(SUB_STATUS, s.status).tone}>{labelOf(SUB_STATUS, s.status).label}</Badge>
                    </td>
                    <td data-label="Échéance" className="nowrap">
                      {formatDate(s.current_period_end)} {soon && s.status !== 'canceled' && <Badge tone="warning">Proche</Badge>}
                    </td>
                    <td data-label="Renouvellement">{s.auto_renew && !s.cancel_at_period_end ? 'Automatique' : 'Non'}</td>
                    <td className="row-actions">
                      <IconButton label="Prolonger d’un mois" onClick={() => extend(s)} disabled={update.isPending}>
                        <CalendarPlus size={16} />
                      </IconButton>
                      {s.status !== 'active' && s.status !== 'canceled' && (
                        <IconButton label="Activer" onClick={() => update.mutate({ s, patch: { status: 'active' }, action: 'activated' })}>
                          <Check size={16} />
                        </IconButton>
                      )}
                      {s.status !== 'canceled' && (
                        <IconButton
                          label="Résilier"
                          tone="danger"
                          onClick={async () => {
                            const { confirmed, reason } = await confirm({
                              title: `Résilier l’abonnement de ${s.church?.name} ?`,
                              message: 'L’abonnement passera au statut « Résilié » immédiatement.',
                              confirmLabel: 'Résilier',
                              withReason: { label: 'Motif', required: true },
                            });
                            if (confirmed)
                              update.mutate({
                                s,
                                patch: { status: 'canceled', canceled_at: new Date().toISOString(), auto_renew: false, notes: reason ?? null },
                                action: 'canceled',
                              });
                          }}
                        >
                          <XCircle size={16} />
                        </IconButton>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {creating && <NewSubModal plans={plans.data ?? []} onClose={() => setCreating(false)} />}
    </>
  );
};

const subSchema = z.object({
  church_id: z.string().min(1, 'Choisissez une église.'),
  plan_id: z.string().min(1, 'Choisissez une formule.'),
  status: z.enum(['trialing', 'active']),
  months: z.coerce.number().int().min(1).max(36),
});

const NewSubModal: React.FC<{ plans: SaasPlan[]; onClose: () => void }> = ({ plans, onClose }) => {
  const toast = useToast();
  const qc = useQueryClient();
  const churches = useQuery({ queryKey: sqk.churchOptions, queryFn: fetchChurchOptions });
  const form = useForm<z.infer<typeof subSchema>>({ resolver: zodResolver(subSchema), defaultValues: { church_id: '', plan_id: plans[0]?.id ?? '', status: 'trialing', months: 1 } });
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof subSchema>) => {
      const start = new Date();
      const end = new Date(start);
      end.setMonth(end.getMonth() + v.months);
      const row = unwrap(
        await supabase
          .from('saas_subscriptions')
          .insert({
            church_id: v.church_id,
            plan_id: v.plan_id,
            status: v.status,
            current_period_start: start.toISOString(),
            current_period_end: end.toISOString(),
            trial_ends_at: v.status === 'trialing' ? end.toISOString() : null,
          })
          .select('id')
          .single(),
      ) as { id: string };
      await logSaasAudit('subscription.created', 'saas_subscription', row.id, { church_id: v.church_id, plan_id: v.plan_id });
    },
    onSuccess: () => {
      toast.success('Abonnement créé.');
      qc.invalidateQueries({ queryKey: sqk.subscriptions });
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
      title="Nouvel abonnement"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="sub-form" loading={m.isPending}>
            Créer
          </Button>
        </>
      }
    >
      <form id="sub-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        <Field label="Église" htmlFor="sb-church" required error={errors.church_id?.message}>
          <select id="sb-church" className="input" {...form.register('church_id')}>
            <option value="">Choisir…</option>
            {(churches.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Formule" htmlFor="sb-plan" required error={errors.plan_id?.message}>
          <select id="sb-plan" className="input" {...form.register('plan_id')}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid-2">
          <Field label="Statut initial" htmlFor="sb-status">
            <select id="sb-status" className="input" {...form.register('status')}>
              <option value="trialing">Essai</option>
              <option value="active">Actif</option>
            </select>
          </Field>
          <Field label="Durée (mois)" htmlFor="sb-months" error={errors.months?.message}>
            <input id="sb-months" type="number" min={1} max={36} className="input" {...form.register('months')} />
          </Field>
        </div>
      </form>
    </Modal>
  );
};
