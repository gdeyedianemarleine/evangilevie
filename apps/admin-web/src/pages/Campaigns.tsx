import React, { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Ban, CalendarDays, FilePlus2, Flag, MapPin, Pencil, Plus, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useChurch } from '../context/AuthContext';
import { countRows, fetchMemberOptions, logChurchAudit, qk } from '../lib/api';
import { DataError, ilikeOr, PAGE_SIZE, rangeFor, unwrap } from '../lib/postgrest';
import {
  ACTIVITY_TYPES,
  CAMPAIGN_STATUS,
  REPORT_STATUS,
  formatDate,
  formatDateTime,
  formatNumber,
  fromDateTimeLocal,
  labelOf,
  toDateTimeLocal,
} from '../lib/format';
import { useDebounce } from '../lib/hooks';
import { Progress } from '../components/Charts';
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
} from '../components/ui';
import { useToast } from '../components/Toast';
import { ReportFormModal } from './Reports';
import type { Campaign, CampaignReport } from '../types';

const STATUS_FILTER = [{ value: '', label: 'Tous les statuts' }, ...Object.entries(CAMPAIGN_STATUS).map(([value, v]) => ({ value, label: v.label }))];

function goals(c: Campaign) {
  const g = (c.target_goals ?? {}) as Record<string, unknown>;
  const n = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
  return { encounters: n(g.encounters ?? g.encounters_target), participants: n(g.participants ?? g.participants_target) };
}

export const Campaigns: React.FC = () => {
  const { churchId, permissions, isChurchAdmin, userId } = useChurch();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [when, setWhen] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Campaign | 'new' | null>(null);
  const [detail, setDetail] = useState<Campaign | null>(null);
  const term = useDebounce(search);
  useEffect(() => setPage(1), [term, status, when]);

  const list = useQuery({
    queryKey: [...qk.campaigns(churchId), { term, status, when, page }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const [from, to] = rangeFor(page);
      let q = supabase.from('campaigns').select('*', { count: 'exact' }).eq('church_id', churchId);
      const or = ilikeOr(['title', 'location'], term);
      if (or) q = q.or(or);
      if (status) q = q.eq('status', status);
      const nowIso = new Date().toISOString();
      if (when === 'upcoming') q = q.gte('start_date', nowIso);
      if (when === 'past') q = q.lt('start_date', nowIso);
      const res = await q.order('start_date', { ascending: when === 'upcoming' }).range(from, to);
      if (res.error) throw new DataError(res.error.message, res.error.code);
      return { rows: (res.data ?? []) as Campaign[], total: res.count ?? 0 };
    },
  });

  return (
    <>
      <PageHeader
        eyebrow="Mission"
        title="Campagnes & sorties"
        subtitle="Planifiez les sorties d’évangélisation, suivez les objectifs et les comptes rendus."
        actions={
          permissions.createCampaign && (
            <Button icon={<Plus size={16} />} onClick={() => setEditing('new')}>
              Nouvelle campagne
            </Button>
          )
        }
      />
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Titre, lieu…" />
        <Select label="Statut" value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_FILTER} />
        <Select
          label="Période"
          value={when}
          onChange={(e) => setWhen(e.target.value)}
          options={[
            { value: '', label: 'Toutes les dates' },
            { value: 'upcoming', label: 'À venir' },
            { value: 'past', label: 'Passées' },
          ]}
        />
      </Toolbar>

      {list.isLoading ? (
        <SkeletonRows />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.rows.length ? (
        <EmptyState
          icon={<Flag size={26} />}
          title="Aucune campagne"
          description={term || status || when ? 'Aucun résultat pour ces filtres.' : 'Créez votre première sortie d’évangélisation.'}
          action={permissions.createCampaign && <Button icon={<Plus size={16} />} onClick={() => setEditing('new')}>Nouvelle campagne</Button>}
        />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table responsive">
              <thead>
                <tr>
                  <th>Campagne</th>
                  <th>Type</th>
                  <th>Dates</th>
                  <th>Lieu</th>
                  <th>Statut</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((c) => {
                  const st = labelOf(CAMPAIGN_STATUS, c.status);
                  return (
                    <tr key={c.id} className="clickable" onClick={() => setDetail(c)}>
                      <td data-label="Campagne">
                        <strong>{c.title}</strong>
                      </td>
                      <td data-label="Type">{ACTIVITY_TYPES[c.activity_type ?? ''] ?? c.activity_type ?? '—'}</td>
                      <td data-label="Dates" className="nowrap">
                        {formatDate(c.start_date)}
                        {c.end_date && ` → ${formatDate(c.end_date)}`}
                      </td>
                      <td data-label="Lieu" className="truncate">
                        {c.location ?? '—'}
                      </td>
                      <td data-label="Statut">
                        <Badge tone={st.tone}>{st.label}</Badge>
                      </td>
                      <td className="row-actions">
                        <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setDetail(c); }}>
                          Détails
                        </Button>
                        {(isChurchAdmin || c.leader_id === userId) && (
                          <IconButton label={`Modifier ${c.title}`} onClick={(e) => { e.stopPropagation(); setEditing(c); }}>
                            <Pencil size={16} />
                          </IconButton>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={list.data.total} onChange={setPage} />
        </>
      )}

      {editing && (editing !== 'new' || permissions.createCampaign) && <CampaignFormModal campaign={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {detail && <CampaignDetail campaign={detail} onClose={() => setDetail(null)} onEdit={() => { setEditing(detail); setDetail(null); }} />}
    </>
  );
};

// --------------------------------------------------------------------
// Formulaire campagne
// --------------------------------------------------------------------
const campaignSchema = z
  .object({
    title: z.string().trim().min(3, '3 caractères minimum.').max(255),
    description: z.string().trim().max(2000).optional(),
    activity_type: z.string().min(1),
    start_date: z.string().min(1, 'Date de début requise.'),
    end_date: z.string().optional(),
    location: z.string().trim().max(255).optional(),
    leader_id: z.string().optional(),
    status: z.enum(['draft', 'scheduled', 'in_progress', 'completed', 'cancelled']),
    goal_encounters: z.coerce.number().int().min(0).max(100000).optional(),
    goal_participants: z.coerce.number().int().min(0).max(10000).optional(),
  })
  .refine((v) => !v.end_date || new Date(v.end_date) >= new Date(v.start_date), {
    path: ['end_date'],
    message: 'La fin doit être postérieure au début.',
  });
type CampaignForm = z.infer<typeof campaignSchema>;

const CampaignFormModal: React.FC<{ campaign?: Campaign; onClose: () => void }> = ({ campaign, onClose }) => {
  const { churchId } = useChurch();
  const toast = useToast();
  const qc = useQueryClient();
  const members = useQuery({ queryKey: qk.memberOptions(churchId), queryFn: () => fetchMemberOptions(churchId) });
  const g = campaign ? goals(campaign) : { encounters: null, participants: null };

  const form = useForm<CampaignForm>({
    resolver: zodResolver(campaignSchema),
    defaultValues: {
      title: campaign?.title ?? '',
      description: campaign?.description ?? '',
      activity_type: campaign?.activity_type ?? 'evangelisation_rue',
      start_date: toDateTimeLocal(campaign?.start_date),
      end_date: toDateTimeLocal(campaign?.end_date),
      location: campaign?.location ?? '',
      leader_id: campaign?.leader_id ?? '',
      status: campaign?.status ?? 'scheduled',
      goal_encounters: g.encounters ?? undefined,
      goal_participants: g.participants ?? undefined,
    },
  });
  const errors = form.formState.errors;

  const m = useMutation({
    mutationFn: async (v: CampaignForm) => {
      const target_goals: Record<string, unknown> = { ...((campaign?.target_goals as Record<string, unknown>) ?? {}) };
      if (v.goal_encounters) target_goals.encounters = v.goal_encounters;
      else delete target_goals.encounters;
      if (v.goal_participants) target_goals.participants = v.goal_participants;
      else delete target_goals.participants;
      const payload = {
        title: v.title,
        description: v.description || null,
        activity_type: v.activity_type,
        start_date: fromDateTimeLocal(v.start_date),
        end_date: fromDateTimeLocal(v.end_date),
        location: v.location || null,
        leader_id: v.leader_id || null,
        status: v.status,
        target_goals,
      };
      if (campaign) {
        const rows = unwrap(await supabase.from('campaigns').update(payload).eq('id', campaign.id).eq('church_id', churchId).select('id')) as unknown[];
        if (!rows.length) throw new DataError('Modification refusée : réservée aux administrateurs et au responsable de la campagne.', '42501');
      } else {
        unwrap(await supabase.from('campaigns').insert({ ...payload, church_id: churchId }));
      }
    },
    onSuccess: () => {
      toast.success(campaign ? 'Campagne mise à jour.' : 'Campagne créée.');
      qc.invalidateQueries({ queryKey: qk.campaigns(churchId) });
      qc.invalidateQueries({ queryKey: qk.campaignOptions(churchId) });
      qc.invalidateQueries({ queryKey: ['dashboard', churchId] });
      onClose();
    },
    onError: (e) => toast.error(e),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={campaign ? 'Modifier la campagne' : 'Nouvelle campagne'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="campaign-form" loading={m.isPending}>
            Enregistrer
          </Button>
        </>
      }
    >
      <form id="campaign-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        <div className="form-section">
          <Field label="Titre" htmlFor="c-title" required error={errors.title?.message}>
            <input id="c-title" className="input" {...form.register('title')} />
          </Field>
          <div className="grid-2">
            <Field label="Type d’activité" htmlFor="c-type" required>
              <select id="c-type" className="input" {...form.register('activity_type')}>
                {Object.entries(ACTIVITY_TYPES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Statut" htmlFor="c-status" required>
              <select id="c-status" className="input" {...form.register('status')}>
                {Object.entries(CAMPAIGN_STATUS).map(([value, v]) => (
                  <option key={value} value={value}>
                    {v.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Description" htmlFor="c-desc" error={errors.description?.message}>
            <textarea id="c-desc" className="input" rows={3} {...form.register('description')} />
          </Field>
        </div>
        <div className="form-section">
          <p className="form-section-title">Organisation</p>
          <div className="grid-2">
            <Field label="Début" htmlFor="c-start" required error={errors.start_date?.message}>
              <input id="c-start" type="datetime-local" className="input" {...form.register('start_date')} />
            </Field>
            <Field label="Fin" htmlFor="c-end" error={errors.end_date?.message}>
              <input id="c-end" type="datetime-local" className="input" {...form.register('end_date')} />
            </Field>
          </div>
          <div className="grid-2">
            <Field label="Lieu" htmlFor="c-location">
              <input id="c-location" className="input" {...form.register('location')} />
            </Field>
            <Field label="Responsable" htmlFor="c-leader">
              <select id="c-leader" className="input" {...form.register('leader_id')}>
                <option value="">Non défini</option>
                {(members.data ?? []).map((mm) => (
                  <option key={mm.user_id} value={mm.user_id}>
                    {mm.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </div>
        <div className="form-section">
          <p className="form-section-title">Objectifs (facultatifs, sans pression)</p>
          <div className="grid-2">
            <Field label="Rencontres visées" htmlFor="c-goal-enc" error={errors.goal_encounters?.message}>
              <input id="c-goal-enc" type="number" min={0} className="input" {...form.register('goal_encounters')} />
            </Field>
            <Field label="Participants attendus" htmlFor="c-goal-part" error={errors.goal_participants?.message}>
              <input id="c-goal-part" type="number" min={0} className="input" {...form.register('goal_participants')} />
            </Field>
          </div>
        </div>
      </form>
    </Modal>
  );
};

// --------------------------------------------------------------------
// Détail campagne & comptes rendus
// --------------------------------------------------------------------
const CampaignDetail: React.FC<{ campaign: Campaign; onClose: () => void; onEdit: () => void }> = ({ campaign, onClose, onEdit }) => {
  const { churchId, permissions, isChurchAdmin, userId } = useChurch();
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [reportOpen, setReportOpen] = useState(false);
  const members = useQuery({ queryKey: qk.memberOptions(churchId), queryFn: () => fetchMemberOptions(churchId) });

  const detail = useQuery({
    queryKey: [...qk.campaigns(churchId), 'detail', campaign.id],
    queryFn: async () => {
      const [encounters, reports] = await Promise.all([
        countRows('evangelized_people', (q) => q.eq('church_id', churchId).eq('campaign_id', campaign.id)),
        supabase.from('campaign_reports').select('*').eq('church_id', churchId).eq('campaign_id', campaign.id).order('report_date', { ascending: false }),
      ]);
      const statsRes = await supabase.rpc('get_campaign_stats', { p_campaign_id: campaign.id });
      const stats = statsRes.error ? null : (statsRes.data as { participants_registered?: number; participants_attended?: number; encounters_visible?: number } | null);
      return { encounters: stats?.encounters_visible ?? encounters ?? 0, reports: unwrap(reports) as CampaignReport[], stats };
    },
  });

  const cancel = useMutation({
    mutationFn: async () => {
      const rows = unwrap(
        await supabase.from('campaigns').update({ status: 'cancelled' }).eq('id', campaign.id).eq('church_id', churchId).select('id'),
      ) as unknown[];
      if (!rows.length) throw new DataError('Action refusée par les règles de sécurité.', '42501');
      await logChurchAudit(churchId, 'campaign.cancelled', 'campaign', campaign.id);
    },
    onSuccess: () => {
      toast.success('Campagne annulée.');
      qc.invalidateQueries({ queryKey: qk.campaigns(churchId) });
      onClose();
    },
    onError: (e) => toast.error(e),
  });

  const g = goals(campaign);
  const reports = detail.data?.reports ?? [];
  const reportedEnc = reports.reduce((s, r) => s + (r.encounters_count ?? 0), 0);
  const reportedPart = reports.reduce((s, r) => s + (r.participants_count ?? 0), 0);
  const canManage = isChurchAdmin || campaign.leader_id === userId;
  const leader = members.data?.find((m) => m.user_id === campaign.leader_id)?.label;

  return (
    <Modal open onClose={onClose} variant="drawer" size="lg" title={campaign.title} description={ACTIVITY_TYPES[campaign.activity_type ?? ''] ?? 'Campagne'}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Badge tone={labelOf(CAMPAIGN_STATUS, campaign.status).tone}>{labelOf(CAMPAIGN_STATUS, campaign.status).label}</Badge>
        <span style={{ flex: 1 }} />
        {canManage && (
          <Button variant="secondary" size="sm" icon={<Pencil size={14} />} onClick={onEdit}>
            Modifier
          </Button>
        )}
        {canManage && campaign.status !== 'cancelled' && campaign.status !== 'completed' && (
          <Button
            variant="ghost"
            size="sm"
            icon={<Ban size={14} />}
            loading={cancel.isPending}
            onClick={async () => {
              const { confirmed } = await confirm({
                title: 'Annuler la campagne ?',
                message: 'La campagne passera au statut « Annulée ». Les fiches et comptes rendus associés sont conservés.',
                confirmLabel: 'Annuler la campagne',
              });
              if (confirmed) cancel.mutate();
            }}
          >
            Annuler la campagne
          </Button>
        )}
      </div>

      <div className="grid-3">
        <KpiCard label="Rencontres enregistrées" value={formatNumber(detail.data?.encounters)} icon={<Users size={16} />} loading={detail.isLoading} />
        <KpiCard label="Rencontres déclarées" value={formatNumber(reportedEnc)} icon={<Flag size={16} />} loading={detail.isLoading} tone="gold" />
        <KpiCard
          label="Participants déclarés"
          value={formatNumber(reportedPart)}
          hint={detail.data?.stats ? `${formatNumber(detail.data.stats.participants_attended)} présents / ${formatNumber(detail.data.stats.participants_registered)} inscrits` : undefined}
          icon={<CalendarDays size={16} />}
          loading={detail.isLoading}
          tone="midnight"
        />
      </div>

      {(g.encounters || g.participants) && (
        <Card title="Objectifs">
          <div className="form-stack">
            {g.encounters && (
              <div>
                <div className="cell-sub">
                  Rencontres : {formatNumber(Math.max(reportedEnc, detail.data?.encounters ?? 0))} / {formatNumber(g.encounters)}
                </div>
                <Progress value={Math.max(reportedEnc, detail.data?.encounters ?? 0)} max={g.encounters} label="Objectif de rencontres" />
              </div>
            )}
            {g.participants && (
              <div>
                <div className="cell-sub">
                  Participants : {formatNumber(reportedPart)} / {formatNumber(g.participants)}
                </div>
                <Progress value={reportedPart} max={g.participants} label="Objectif de participants" />
              </div>
            )}
          </div>
        </Card>
      )}

      <DescriptionList
        items={[
          { label: 'Début', value: formatDateTime(campaign.start_date) },
          { label: 'Fin', value: formatDateTime(campaign.end_date) },
          { label: 'Lieu', value: campaign.location ? <><MapPin size={12} /> {campaign.location}</> : '—' },
          { label: 'Responsable', value: leader ?? '—' },
          { label: 'Description', value: campaign.description ? <span style={{ whiteSpace: 'pre-wrap' }}>{campaign.description}</span> : '—' },
        ]}
      />

      <Card
        title="Comptes rendus"
        actions={
          permissions.createReport && <Button size="sm" icon={<FilePlus2 size={14} />} onClick={() => setReportOpen(true)}>
            Nouveau compte rendu
          </Button>
        }
      >
        {detail.isLoading ? (
          <SkeletonRows rows={2} cols={3} />
        ) : detail.isError ? (
          <ErrorState error={detail.error} onRetry={() => detail.refetch()} />
        ) : reports.length === 0 ? (
          <p className="muted">Aucun compte rendu pour cette campagne.</p>
        ) : (
          <ul className="list-rows">
            {reports.map((r) => (
              <li key={r.id}>
                <div>
                  <strong>{formatDate(r.report_date)}</strong> · {formatNumber(r.participants_count)} participants · {formatNumber(r.encounters_count)} rencontres
                  <div className="cell-sub truncate" style={{ maxWidth: 480 }}>
                    {r.summary}
                  </div>
                </div>
                <Badge tone={labelOf(REPORT_STATUS, r.status).tone}>{labelOf(REPORT_STATUS, r.status).label}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ReportFormModal
        open={permissions.createReport && reportOpen}
        onClose={() => setReportOpen(false)}
        campaignId={campaign.id}
        onDone={() => qc.invalidateQueries({ queryKey: [...qk.campaigns(churchId), 'detail', campaign.id] })}
      />
    </Modal>
  );
};
