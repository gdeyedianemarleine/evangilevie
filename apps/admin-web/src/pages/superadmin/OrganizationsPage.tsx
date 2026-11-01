import React, { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, Download, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { logSaasAudit, sqk } from '../../lib/saasData';
import { DataError, ilikeOr, PAGE_SIZE, rangeFor, unwrap } from '../../lib/postgrest';
import { countRows } from '../../lib/api';
import { SUB_STATUS, formatDate, formatNumber, labelOf } from '../../lib/format';
import { ROLE_LABELS } from '../../lib/permissions';
import { exportCsv } from '../../lib/csv';
import { useDebounce } from '../../lib/hooks';
import {
  Badge,
  Button,
  Card,
  DescriptionList,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  KpiCard,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  SkeletonRows,
  Toolbar,
  useConfirm,
} from '../../components/ui';
import { useToast } from '../../components/Toast';
import type { Church, SaasPlan, SaasSubscription } from '../../types';

const usePlans = () =>
  useQuery({
    queryKey: sqk.plans,
    queryFn: async () => unwrap(await supabase.from('saas_plans').select('*').order('sort_order')) as SaasPlan[],
  });

export const OrganizationsPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [plan, setPlan] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Church | 'new' | null>(null);
  const [detail, setDetail] = useState<Church | null>(null);
  const toast = useToast();
  const term = useDebounce(search);
  const plans = usePlans();
  useEffect(() => setPage(1), [term, plan, status]);

  const build = (count = true) => {
    let q = supabase.from('churches').select('*', count ? { count: 'exact' } : undefined);
    const or = ilikeOr(['name', 'city', 'country', 'slug'], term);
    if (or) q = q.or(or);
    if (plan) q = q.eq('plan', plan);
    if (status) q = q.eq('is_active', status === 'active');
    return q;
  };

  const list = useQuery({
    queryKey: [...sqk.churches, { term, plan, status, page }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const [a, b] = rangeFor(page);
      const res = await build().order('created_at', { ascending: false }).range(a, b);
      if (res.error) throw new DataError(res.error.message, res.error.code);
      return { rows: (res.data ?? []) as Church[], total: res.count ?? 0 };
    },
  });

  const onExport = async () => {
    try {
      const rows = unwrap(await build(false).order('name').limit(10000)) as Church[];
      exportCsv('eglises', rows, [
        { header: 'Nom', value: (r) => r.name },
        { header: 'Ville', value: (r) => r.city },
        { header: 'Pays', value: (r) => r.country },
        { header: 'Formule', value: (r) => r.plan },
        { header: 'Active', value: (r) => (r.is_active ? 'oui' : 'non') },
        { header: 'Créée le', value: (r) => formatDate(r.created_at) },
      ]);
      await logSaasAudit('churches.exported', 'church', null, { count: rows.length });
    } catch (e) {
      toast.error(e);
    }
  };

  const planName = (code: string) => plans.data?.find((p) => p.code === code)?.name ?? code;

  return (
    <>
      <PageHeader
        eyebrow="Organisations"
        title="Églises & organisations"
        subtitle="Recherche, statut des espaces, formules et abonnements."
        actions={
          <>
            <Button variant="secondary" icon={<Download size={16} />} onClick={onExport}>
              Exporter
            </Button>
            <Button icon={<Plus size={16} />} onClick={() => setEditing('new')}>
              Nouvelle église
            </Button>
          </>
        }
      />
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Nom, ville, pays…" />
        <Select label="Formule" value={plan} onChange={(e) => setPlan(e.target.value)} options={[{ value: '', label: 'Toutes formules' }, ...(plans.data ?? []).map((p) => ({ value: p.code, label: p.name }))]} />
        <Select
          label="Statut"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[
            { value: '', label: 'Tous statuts' },
            { value: 'active', label: 'Actives' },
            { value: 'suspended', label: 'Suspendues' },
          ]}
        />
      </Toolbar>
      {list.isLoading ? (
        <SkeletonRows />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.rows.length ? (
        <EmptyState icon={<Building2 size={26} />} title="Aucune église" />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table responsive">
              <thead>
                <tr>
                  <th>Église</th>
                  <th>Localisation</th>
                  <th>Formule</th>
                  <th>Statut</th>
                  <th>Créée le</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((c) => (
                  <tr key={c.id} className="clickable" onClick={() => setDetail(c)}>
                    <td data-label="Église">
                      <strong>{c.name}</strong>
                      {c.contact_email && <span className="cell-sub" style={{ display: 'block' }}>{c.contact_email}</span>}
                    </td>
                    <td data-label="Localisation">{[c.city, c.country].filter(Boolean).join(', ') || '—'}</td>
                    <td data-label="Formule">
                      <Badge tone="gold">{planName(c.plan)}</Badge>
                    </td>
                    <td data-label="Statut">{c.is_active ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Suspendue</Badge>}</td>
                    <td data-label="Créée le">{formatDate(c.created_at)}</td>
                    <td className="row-actions">
                      <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setDetail(c); }}>
                        Détails
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={list.data.total} onChange={setPage} />
        </>
      )}
      {editing && <ChurchForm church={editing === 'new' ? undefined : editing} plans={plans.data ?? []} onClose={() => setEditing(null)} />}
      {detail && <ChurchDetail church={detail} planName={planName} onClose={() => setDetail(null)} onEdit={() => { setEditing(detail); setDetail(null); }} />}
    </>
  );
};

const schema = z.object({
  name: z.string().trim().min(3).max(255),
  city: z.string().trim().max(100).optional(),
  country: z.string().trim().min(2).max(100),
  contact_email: z.string().trim().email('E-mail invalide.').optional().or(z.literal('')),
  phone: z.string().trim().max(50).optional(),
  denomination: z.string().trim().max(150).optional(),
  plan: z.string().min(1),
});

const ChurchForm: React.FC<{ church?: Church; plans: SaasPlan[]; onClose: () => void }> = ({ church, plans, onClose }) => {
  const toast = useToast();
  const qc = useQueryClient();
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: church?.name ?? '',
      city: church?.city ?? '',
      country: church?.country ?? 'Côte d’Ivoire',
      contact_email: church?.contact_email ?? '',
      phone: church?.phone ?? '',
      denomination: church?.denomination ?? '',
      plan: church?.plan ?? 'decouverte',
    },
  });
  const watchedName = useDebounce(form.watch('name'));
  const duplicateQuery = useQuery({
    queryKey: ['churches', 'duplicate-check', watchedName],
    enabled: !church && watchedName.trim().length >= 3,
    queryFn: async () => {
      const res = await supabase
        .from('churches')
        .select('id, name, city, country')
        .ilike('name', `%${watchedName.trim()}%`)
        .limit(3);
      return (res.data ?? []) as Pick<Church, 'id' | 'name' | 'city' | 'country'>[];
    },
  });
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof schema>) => {
      const payload = { ...v, city: v.city || null, contact_email: v.contact_email || null, phone: v.phone || null, denomination: v.denomination || null };
      if (church) {
        const rows = unwrap(await supabase.from('churches').update(payload).eq('id', church.id).select('id')) as unknown[];
        if (!rows.length) throw new DataError('Modification refusée.', '42501');
        await logSaasAudit('church.updated', 'church', church.id, { name: v.name });
      } else {
        const row = unwrap(await supabase.from('churches').insert(payload).select('id').single()) as { id: string };
        await logSaasAudit('church.created', 'church', row.id, { name: v.name });
      }
    },
    onSuccess: () => {
      toast.success(church ? 'Église mise à jour.' : 'Église créée.');
      qc.invalidateQueries({ queryKey: sqk.churches });
      qc.invalidateQueries({ queryKey: sqk.churchOptions });
      onClose();
    },
    onError: (e) => toast.error(e),
  });
  const errors = form.formState.errors;
  return (
    <Modal
      open
      onClose={onClose}
      title={church ? 'Modifier l’église' : 'Nouvelle église'}
      description={church ? undefined : 'L’administrateur local devra être invité ou rattaché ensuite.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="church-form" loading={m.isPending}>
            Enregistrer
          </Button>
        </>
      }
    >
      <form id="church-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        {!church && duplicateQuery.data && duplicateQuery.data.length > 0 && (
          <div
            style={{
              backgroundColor: '#FEF3C7',
              border: '1px solid #FDE68A',
              borderRadius: '8px',
              padding: '0.75rem 1rem',
              fontSize: '0.85rem',
              color: '#92400E',
            }}
          >
            <strong>⚠️ Église(s) similaire(s) détectée(s) :</strong>
            <ul style={{ margin: '0.35rem 0 0 1.25rem', padding: 0 }}>
              {duplicateQuery.data.map((dup) => (
                <li key={dup.id}>
                  <strong>{dup.name}</strong> ({[dup.city, dup.country].filter(Boolean).join(', ')})
                </li>
              ))}
            </ul>
          </div>
        )}
        <Field label="Nom" htmlFor="o-name" required error={errors.name?.message}>
          <input id="o-name" className="input" {...form.register('name')} />
        </Field>
        <div className="grid-2">
          <Field label="Ville" htmlFor="o-city">
            <input id="o-city" className="input" {...form.register('city')} />
          </Field>
          <Field label="Pays" htmlFor="o-country" required error={errors.country?.message}>
            <input id="o-country" className="input" {...form.register('country')} />
          </Field>
        </div>
        <div className="grid-2">
          <Field label="E-mail de contact" htmlFor="o-email" error={errors.contact_email?.message}>
            <input id="o-email" type="email" className="input" {...form.register('contact_email')} />
          </Field>
          <Field label="Téléphone" htmlFor="o-phone">
            <input id="o-phone" className="input" {...form.register('phone')} />
          </Field>
        </div>
        <div className="grid-2">
          <Field label="Dénomination" htmlFor="o-denom">
            <input id="o-denom" className="input" {...form.register('denomination')} />
          </Field>
          <Field label="Formule" htmlFor="o-plan">
            <select id="o-plan" className="input" {...form.register('plan')}>
              {plans.map((p) => (
                <option key={p.id} value={p.code}>
                  {p.name}
                </option>
              ))}
              {!plans.some((p) => p.code === 'decouverte') && <option value="decouverte">Découverte</option>}
            </select>
          </Field>
        </div>
      </form>
    </Modal>
  );
};

const ChurchDetail: React.FC<{ church: Church; planName: (c: string) => string; onClose: () => void; onEdit: () => void }> = ({ church, planName, onClose, onEdit }) => {
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: [...sqk.churches, 'detail', church.id],
    queryFn: async () => {
      const [members, people, campaigns, admins, subs] = await Promise.all([
        countRows('church_members', (x) => x.eq('church_id', church.id).eq('status', 'active')),
        countRows('evangelized_people', (x) => x.eq('church_id', church.id)),
        countRows('campaigns', (x) => x.eq('church_id', church.id)),
        supabase.from('church_members').select('id, role, status, profile:profiles(full_name, email)').eq('church_id', church.id).in('role', ['admin', 'super_admin']),
        supabase.from('saas_subscriptions').select('*, plan:saas_plans(id, code, name, price_xof)').eq('church_id', church.id).order('created_at', { ascending: false }).limit(1),
      ]);
      return {
        members,
        people,
        campaigns,
        admins: (unwrap(admins) ?? []) as unknown as { id: string; role: string; status: string; profile: { full_name: string | null; email: string } | null }[],
        sub: ((subs.data ?? [])[0] ?? null) as SaasSubscription | null,
      };
    },
  });

  const toggle = useMutation({
    mutationFn: async (reason?: string) => {
      const next = !church.is_active;
      const rows = unwrap(await supabase.from('churches').update({ is_active: next }).eq('id', church.id).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Action refusée.', '42501');
      await logSaasAudit(next ? 'church.reactivated' : 'church.suspended', 'church', church.id, { name: church.name, reason }, next ? 'info' : 'warning');
    },
    onSuccess: () => {
      toast.success(church.is_active ? 'Espace suspendu.' : 'Espace réactivé.');
      qc.invalidateQueries({ queryKey: sqk.churches });
      onClose();
    },
    onError: (e) => toast.error(e),
  });
  const remove = useMutation({
    mutationFn: async (reason?: string) => {
      const rows = unwrap(await supabase.from('churches').delete().eq('id', church.id).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Suppression refusée.', '42501');
      await logSaasAudit('church.deleted', 'church', church.id, { name: church.name, reason }, 'critical');
    },
    onSuccess: () => {
      toast.success('Église supprimée.');
      qc.invalidateQueries({ queryKey: sqk.churches });
      onClose();
    },
    onError: (e) => toast.error(e),
  });

  return (
    <Modal open onClose={onClose} variant="drawer" size="lg" title={church.name} description={[church.city, church.country].filter(Boolean).join(', ')}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {church.is_active ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Suspendue</Badge>}
        <Badge tone="gold">{planName(church.plan)}</Badge>
        <span style={{ flex: 1 }} />
        <Button size="sm" variant="secondary" icon={<Pencil size={14} />} onClick={onEdit}>
          Modifier
        </Button>
      </div>
      <div className="grid-3">
        <KpiCard label="Membres actifs" value={formatNumber(q.data?.members)} loading={q.isLoading} />
        <KpiCard label="Personnes rencontrées" value={formatNumber(q.data?.people)} loading={q.isLoading} tone="gold" hint="Volume agrégé uniquement" />
        <KpiCard label="Campagnes" value={formatNumber(q.data?.campaigns)} loading={q.isLoading} tone="midnight" />
      </div>
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      <DescriptionList
        items={[
          { label: 'Identifiant', value: <code>{church.id}</code> },
          { label: 'Slug', value: church.slug },
          { label: 'Contact', value: church.contact_email },
          { label: 'Créée le', value: formatDate(church.created_at) },
          {
            label: 'Abonnement',
            value: q.data?.sub ? (
              <>
                {q.data.sub.plan?.name} · <Badge tone={labelOf(SUB_STATUS, q.data.sub.status).tone}>{labelOf(SUB_STATUS, q.data.sub.status).label}</Badge> · jusqu’au{' '}
                {formatDate(q.data.sub.current_period_end)}
              </>
            ) : (
              'Aucun'
            ),
          },
        ]}
      />
      <Card title="Administrateurs">
        {q.data?.admins.length ? (
          <ul className="list-rows">
            {q.data.admins.map((a) => (
              <li key={a.id}>
                <div>
                  <strong>{a.profile?.full_name || a.profile?.email}</strong>
                  <div className="cell-sub">{a.profile?.email}</div>
                </div>
                <Badge tone="gold">{ROLE_LABELS[a.role as keyof typeof ROLE_LABELS] ?? a.role}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Aucun administrateur rattaché.</p>
        )}
      </Card>
      <Card title="Opérations protégées" subtitle="Journalisées dans le journal d’audit SaaS">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button
            variant={church.is_active ? 'secondary' : 'primary'}
            icon={church.is_active ? <Pause size={16} /> : <Play size={16} />}
            loading={toggle.isPending}
            onClick={async () => {
              const { confirmed, reason } = await confirm({
                title: church.is_active ? `Suspendre « ${church.name} » ?` : `Réactiver « ${church.name} » ?`,
                message: church.is_active ? 'Les membres de cette église verront leur espace marqué comme suspendu.' : 'L’espace redeviendra actif.',
                confirmLabel: church.is_active ? 'Suspendre' : 'Réactiver',
                tone: church.is_active ? 'danger' : 'primary',
                withReason: { label: 'Motif (obligatoire)', required: church.is_active },
              });
              if (confirmed) toggle.mutate(reason);
            }}
          >
            {church.is_active ? 'Suspendre l’espace' : 'Réactiver l’espace'}
          </Button>
          <IconButton
            label="Supprimer définitivement"
            tone="danger"
            onClick={async () => {
              const { confirmed, reason } = await confirm({
                title: 'Suppression définitive',
                message: 'Toutes les données de cette église (membres, fiches, campagnes, médias) seront supprimées en cascade. Action irréversible.',
                confirmLabel: 'Supprimer définitivement',
                requireText: church.name,
                withReason: { label: 'Motif (obligatoire)', required: true },
              });
              if (confirmed) remove.mutate(reason);
            }}
          >
            <Trash2 size={16} />
          </IconButton>
        </div>
      </Card>
    </Modal>
  );
};
