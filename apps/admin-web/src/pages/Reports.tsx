import React, { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, Download, FileCheck, FilePlus2, Undo2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useChurch } from '../context/AuthContext';
import { fetchCampaignOptions, fetchMemberOptions, logChurchAudit, qk } from '../lib/api';
import { DataError, PAGE_SIZE, rangeFor, unwrap } from '../lib/postgrest';
import { FOLLOW_UP_ACTION, REPORT_STATUS, TASK_STATUS, formatDate, formatDateTime, formatNumber, labelOf } from '../lib/format';
import { exportCsv } from '../lib/csv';
import { reviewReport } from '../lib/people';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  KpiCard,
  Modal,
  PageHeader,
  Pagination,
  Select,
  SkeletonRows,
  Toolbar,
  useConfirm,
} from '../components/ui';
import { useToast } from '../components/Toast';
import type { CampaignReport } from '../types';

type ReportRow = CampaignReport & { campaign: { id: string; title: string } | null };

export const Reports: React.FC = () => {
  const { churchId, isChurchAdmin, permissions } = useChurch();
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [campaign, setCampaign] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  useEffect(() => setPage(1), [status, campaign, from, to]);

  const campaigns = useQuery({ queryKey: qk.campaignOptions(churchId), queryFn: () => fetchCampaignOptions(churchId) });
  const members = useQuery({ queryKey: qk.memberOptions(churchId), queryFn: () => fetchMemberOptions(churchId) });
  const memberName = (id?: string | null) => (id ? members.data?.find((m) => m.user_id === id)?.label ?? 'Membre' : '—');

  const build = (columns: string, count = true) => {
    let q = supabase.from('campaign_reports').select(columns, count ? { count: 'exact' } : undefined).eq('church_id', churchId);
    if (status) q = q.eq('status', status);
    if (campaign) q = q.eq('campaign_id', campaign);
    if (from) q = q.gte('report_date', from);
    if (to) q = q.lte('report_date', to);
    return q;
  };

  const list = useQuery({
    queryKey: [...qk.reports(churchId), { status, campaign, from, to, page }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const [a, b] = rangeFor(page);
      const res = await build('*, campaign:campaigns(id, title)').order('report_date', { ascending: false }).range(a, b);
      if (res.error) throw new DataError(res.error.message, res.error.code);
      return { rows: (res.data ?? []) as unknown as ReportRow[], total: res.count ?? 0 };
    },
  });

  const totals = useQuery({
    queryKey: [...qk.reports(churchId), 'totals', { status, campaign, from, to }],
    queryFn: async () => {
      const res = await build('participants_count, encounters_count, status', false).limit(5000);
      const rows = unwrap(res) as unknown as Pick<CampaignReport, 'participants_count' | 'encounters_count' | 'status'>[];
      return {
        count: rows.length,
        participants: rows.reduce((s, r) => s + (r.participants_count ?? 0), 0),
        encounters: rows.reduce((s, r) => s + (r.encounters_count ?? 0), 0),
        pending: rows.filter((r) => r.status === 'submitted').length,
      };
    },
  });

  const review = useMutation({
    mutationFn: ({ id, next, comment }: { id: string; next: 'approved' | 'returned' | 'rejected'; comment?: string }) =>
      reviewReport(churchId, id, next, comment),
    onSuccess: (_, v) => {
      toast.success(v.next === 'approved' ? 'Compte rendu validé.' : v.next === 'returned' ? 'Compte rendu renvoyé pour correction.' : 'Compte rendu refusé.');
      qc.invalidateQueries({ queryKey: qk.reports(churchId) });
    },
    onError: (e) => toast.error(e),
  });

  const exportReports = async () => {
    if (!permissions.exportData) return;
    setExporting('reports');
    try {
      const rows = unwrap(await build('*, campaign:campaigns(title)', false).order('report_date', { ascending: false }).limit(5000)) as unknown as ReportRow[];
      exportCsv('comptes-rendus', rows, [
        { header: 'Date', value: (r) => r.report_date },
        { header: 'Campagne', value: (r) => r.campaign?.title },
        { header: 'Participants', value: (r) => r.participants_count },
        { header: 'Rencontres', value: (r) => r.encounters_count },
        { header: 'Statut', value: (r) => labelOf(REPORT_STATUS, r.status).label },
        { header: 'Rédigé par', value: (r) => memberName(r.submitted_by) },
        { header: 'Synthèse', value: (r) => r.summary },
        { header: 'Difficultés', value: (r) => r.challenges },
        { header: 'Besoins', value: (r) => r.needs_for_next },
      ]);
      await logChurchAudit(churchId, 'reports.exported', 'campaign_report', null, { count: rows.length });
      toast.success(`${rows.length} compte(s) rendu(s) exporté(s).`);
    } catch (e) {
      toast.error(e);
    } finally {
      setExporting(null);
    }
  };

  const exportFollowUps = async () => {
    if (!permissions.exportData) return;
    setExporting('follow');
    try {
      let q = supabase.from('follow_ups').select('scheduled_date, action_type, status, completed_at, assigned_to').eq('church_id', churchId);
      if (from) q = q.gte('scheduled_date', from);
      if (to) q = q.lte('scheduled_date', `${to}T23:59:59`);
      const rows = unwrap(await q.order('scheduled_date', { ascending: false }).limit(5000)) as {
        scheduled_date: string;
        action_type: string;
        status: string;
        completed_at: string | null;
        assigned_to: string | null;
      }[];
      // Minimisation : aucune donnée identifiante de la personne suivie.
      exportCsv('suivis', rows, [
        { header: 'Date prévue', value: (r) => formatDateTime(r.scheduled_date) },
        { header: 'Action', value: (r) => FOLLOW_UP_ACTION[r.action_type] ?? r.action_type },
        { header: 'Statut', value: (r) => labelOf(TASK_STATUS, r.status).label },
        { header: 'Réalisé le', value: (r) => formatDateTime(r.completed_at) },
        { header: 'Assigné à', value: (r) => memberName(r.assigned_to) },
      ]);
      await logChurchAudit(churchId, 'follow_ups.exported', 'follow_up', null, { count: rows.length });
      toast.success(`${rows.length} suivi(s) exporté(s).`);
    } catch (e) {
      toast.error(e);
    } finally {
      setExporting(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Mission"
        title="Comptes rendus & rapports"
        subtitle={permissions.exportData ? "Validation des comptes rendus de sortie et exports CSV." : "Consultez les comptes rendus de sortie accessibles dans votre église."}
        actions={
          <>
            {permissions.exportData && <Button variant="secondary" icon={<Download size={16} />} loading={exporting === 'follow'} onClick={exportFollowUps}>
              Export suivis
            </Button>}
            {permissions.exportData && <Button variant="secondary" icon={<Download size={16} />} loading={exporting === 'reports'} onClick={exportReports}>
              Export comptes rendus
            </Button>}
            {permissions.createReport && <Button icon={<FilePlus2 size={16} />} onClick={() => setCreating(true)}>
              Nouveau compte rendu
            </Button>}
          </>
        }
      />

      <div className="kpi-grid">
        <KpiCard label="Comptes rendus" value={formatNumber(totals.data?.count)} loading={totals.isLoading} icon={<FileCheck size={18} />} />
        <KpiCard label="À valider" value={formatNumber(totals.data?.pending)} loading={totals.isLoading} tone="gold" />
        <KpiCard label="Participants cumulés" value={formatNumber(totals.data?.participants)} loading={totals.isLoading} tone="midnight" />
        <KpiCard label="Rencontres déclarées" value={formatNumber(totals.data?.encounters)} loading={totals.isLoading} tone="success" />
      </div>

      <Toolbar>
        <Select
          label="Statut"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[{ value: '', label: 'Tous les statuts' }, ...Object.entries(REPORT_STATUS).map(([value, v]) => ({ value, label: v.label }))]}
        />
        <Select
          label="Campagne"
          value={campaign}
          onChange={(e) => setCampaign(e.target.value)}
          options={[{ value: '', label: 'Toutes les campagnes' }, ...(campaigns.data ?? []).map((c) => ({ value: c.id, label: c.title }))]}
        />
        <label className="select-wrap">
          <span className="sr-only">Du</span>
          <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Date de début" />
        </label>
        <label className="select-wrap">
          <span className="sr-only">Au</span>
          <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Date de fin" />
        </label>
      </Toolbar>

      {list.isLoading ? (
        <SkeletonRows />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.rows.length ? (
        <EmptyState icon={<FileCheck size={26} />} title="Aucun compte rendu" description="Les comptes rendus de sortie soumis par les équipes apparaîtront ici." />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table responsive">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Campagne</th>
                  <th>Participants</th>
                  <th>Rencontres</th>
                  <th>Rédigé par</th>
                  <th>Statut</th>
                  <th className="text-right">Validation</th>
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((r) => {
                  const st = labelOf(REPORT_STATUS, r.status);
                  return (
                    <tr key={r.id}>
                      <td data-label="Date" className="nowrap">
                        {formatDate(r.report_date)}
                      </td>
                      <td data-label="Campagne">
                        <strong>{r.campaign?.title ?? '—'}</strong>
                        <span className="cell-sub truncate" style={{ display: 'block' }} title={r.summary}>
                          {r.summary}
                        </span>
                      </td>
                      <td data-label="Participants">{formatNumber(r.participants_count)}</td>
                      <td data-label="Rencontres">{formatNumber(r.encounters_count)}</td>
                      <td data-label="Auteur">{memberName(r.submitted_by)}</td>
                      <td data-label="Statut">
                        <Badge tone={st.tone}>{st.label}</Badge>
                        {r.review_comment && <span className="cell-sub" style={{ display: 'block' }}>« {r.review_comment} »</span>}
                      </td>
                      <td className="row-actions">
                        {isChurchAdmin && r.status === 'submitted' && (
                          <>
                            <IconButton label="Valider" disabled={review.isPending} onClick={() => review.mutate({ id: r.id, next: 'approved' })}>
                              <Check size={16} />
                            </IconButton>
                            <IconButton
                              label="Renvoyer en correction"
                              disabled={review.isPending}
                              onClick={async () => {
                                const { confirmed, reason } = await confirm({
                                  title: 'Renvoyer en correction ?',
                                  message: 'L’auteur sera notifié et pourra corriger son compte rendu.',
                                  confirmLabel: 'Renvoyer',
                                  tone: 'primary',
                                  withReason: { label: 'Commentaire pour l’auteur', required: true },
                                });
                                if (confirmed) review.mutate({ id: r.id, next: 'returned', comment: reason });
                              }}
                            >
                              <Undo2 size={16} />
                            </IconButton>
                            <IconButton
                              label="Refuser"
                              tone="danger"
                              disabled={review.isPending}
                              onClick={async () => {
                                const { confirmed, reason } = await confirm({
                                  title: 'Refuser ce compte rendu ?',
                                  message: 'Le compte rendu sera verrouillé avec le statut « Refusé ».',
                                  confirmLabel: 'Refuser',
                                  withReason: { label: 'Motif (facultatif)' },
                                });
                                if (confirmed) review.mutate({ id: r.id, next: 'rejected', comment: reason });
                              }}
                            >
                              <X size={16} />
                            </IconButton>
                          </>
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

      <ReportFormModal open={permissions.createReport && creating} onClose={() => setCreating(false)} />
    </>
  );
};

// --------------------------------------------------------------------
// Formulaire de compte rendu (partagé avec la page Campagnes)
// --------------------------------------------------------------------
const reportSchema = z.object({
  campaign_id: z.string().min(1, 'Choisissez une campagne.'),
  report_date: z.string().min(1, 'Date requise.'),
  participants_count: z.coerce.number().int().min(0).max(100000),
  encounters_count: z.coerce.number().int().min(0).max(100000),
  summary: z.string().trim().min(10, '10 caractères minimum.').max(4000),
  challenges: z.string().trim().max(2000).optional(),
  needs_for_next: z.string().trim().max(2000).optional(),
});
type ReportForm = z.infer<typeof reportSchema>;

export const ReportFormModal: React.FC<{ open: boolean; onClose: () => void; campaignId?: string; onDone?: () => void }> = ({
  open,
  onClose,
  campaignId,
  onDone,
}) => {
  const { churchId, userId } = useChurch();
  const toast = useToast();
  const qc = useQueryClient();
  const campaigns = useQuery({ queryKey: qk.campaignOptions(churchId), queryFn: () => fetchCampaignOptions(churchId), enabled: open });
  const form = useForm<ReportForm>({
    resolver: zodResolver(reportSchema),
    values: {
      campaign_id: campaignId ?? '',
      report_date: new Date().toISOString().slice(0, 10),
      participants_count: 0,
      encounters_count: 0,
      summary: '',
      challenges: '',
      needs_for_next: '',
    },
  });
  const errors = form.formState.errors;
  const m = useMutation({
    mutationFn: async (v: ReportForm) => {
      unwrap(
        await supabase.from('campaign_reports').insert({
          church_id: churchId,
          campaign_id: v.campaign_id,
          submitted_by: userId,
          report_date: v.report_date,
          participants_count: v.participants_count,
          encounters_count: v.encounters_count,
          summary: v.summary,
          challenges: v.challenges || null,
          needs_for_next: v.needs_for_next || null,
          status: 'submitted',
        }),
      );
    },
    onSuccess: () => {
      toast.success('Compte rendu soumis.');
      qc.invalidateQueries({ queryKey: qk.reports(churchId) });
      qc.invalidateQueries({ queryKey: ['dashboard', churchId] });
      onDone?.();
      form.reset();
      onClose();
    },
    onError: (e) => toast.error(e),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nouveau compte rendu"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="report-form" loading={m.isPending}>
            Soumettre
          </Button>
        </>
      }
    >
      <form id="report-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        <div className="grid-2">
          <Field label="Campagne" htmlFor="r-campaign" required error={errors.campaign_id?.message}>
            <select id="r-campaign" className="input" disabled={!!campaignId} {...form.register('campaign_id')}>
              <option value="">Choisir…</option>
              {(campaigns.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date de la sortie" htmlFor="r-date" required error={errors.report_date?.message}>
            <input id="r-date" type="date" className="input" {...form.register('report_date')} />
          </Field>
        </div>
        <div className="grid-2">
          <Field label="Participants" htmlFor="r-part" required error={errors.participants_count?.message}>
            <input id="r-part" type="number" min={0} className="input" {...form.register('participants_count')} />
          </Field>
          <Field label="Personnes rencontrées" htmlFor="r-enc" required error={errors.encounters_count?.message}>
            <input id="r-enc" type="number" min={0} className="input" {...form.register('encounters_count')} />
          </Field>
        </div>
        <Field label="Synthèse" htmlFor="r-summary" required error={errors.summary?.message} hint="Aucune donnée personnelle sur les personnes rencontrées.">
          <textarea id="r-summary" className="input" rows={4} {...form.register('summary')} />
        </Field>
        <Field label="Difficultés rencontrées" htmlFor="r-challenges">
          <textarea id="r-challenges" className="input" rows={2} {...form.register('challenges')} />
        </Field>
        <Field label="Besoins pour la prochaine sortie" htmlFor="r-needs">
          <textarea id="r-needs" className="input" rows={2} {...form.register('needs_for_next')} />
        </Field>
      </form>
    </Modal>
  );
};

