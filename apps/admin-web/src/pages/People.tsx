import { contactFields, personSchema } from '../lib/personForm';
import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  CalendarPlus,
  CheckCircle2,
  Download,
  Eraser,
  Pencil,
  Plus,
  ShieldCheck,
  ShieldOff,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useChurch } from '../context/AuthContext';
import { fetchCampaignOptions, fetchMemberOptions, qk, logChurchAudit } from '../lib/api';
import { ilikeOr, PAGE_SIZE, rangeFor, unwrap, DataError } from '../lib/postgrest';
import {
  actionAllowed,
  anonymizePerson,
  canContact,
  CONSENT_SELECT,
  consentState,
  createPerson,
  latestConsent,
  recordConsent,
  revokeConsent,
  setFollowUpStatus,
} from '../lib/people';
import {
  CONSENT_CHANNELS,
  FOLLOW_UP_ACTION,
  FOLLOW_UP_STATUS,
  TASK_STATUS,
  formatDate,
  formatDateTime,
  fromDateTimeLocal,
  labelOf,
  personName,
} from '../lib/format';
import { exportCsv } from '../lib/csv';
import { useDebounce } from '../lib/hooks';
import {
  Avatar,
  Badge,
  Button,
  Card,
  DescriptionList,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Modal,
  Notice,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  SkeletonRows,
  Tabs,
  Toolbar,
  useConfirm,
} from '../components/ui';
import { useToast } from '../components/Toast';
import type { ContactConsent, EvangelizedPerson, FollowUp } from '../types';

const STATUS_OPTIONS = [{ value: '', label: 'Tous les statuts' }, ...Object.entries(FOLLOW_UP_STATUS).map(([value, v]) => ({ value, label: v.label }))];
const CONSENT_FILTER = [
  { value: '', label: 'Tout consentement' },
  { value: 'active', label: 'Consentement actif' },
  { value: 'revoked', label: 'Consentement retiré' },
];

export const ConsentBadge: React.FC<{ consents?: ContactConsent[] | null; status?: string }> = ({ consents, status }) => {
  const state = status === 'stopped_by_person' ? 'revoked' : consentState(consents);
  if (state === 'active')
    return (
      <Badge tone="success">
        <ShieldCheck size={12} /> Consentement actif
      </Badge>
    );
  if (state === 'revoked')
    return (
      <Badge tone="danger">
        <ShieldOff size={12} /> Retiré
      </Badge>
    );
  return <Badge tone="neutral">Non recueilli</Badge>;
};

// --------------------------------------------------------------------
// Liste
// --------------------------------------------------------------------
export const People: React.FC = () => {
  const { churchId, permissions } = useChurch();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [consent, setConsent] = useState('');
  const [campaign, setCampaign] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const term = useDebounce(search);
  const selectedId = params.get('id');

  useEffect(() => setPage(1), [term, status, consent, campaign]);

  const campaigns = useQuery({ queryKey: qk.campaignOptions(churchId), queryFn: () => fetchCampaignOptions(churchId) });

  const buildQuery = (columns: string) => {
    const embed = consent === 'active' ? `contact_consents!inner(${CONSENT_SELECT})` : `contact_consents(${CONSENT_SELECT})`;
    let q = supabase.from('evangelized_people').select(`${columns}, ${embed}`, { count: 'exact' }).eq('church_id', churchId);
    const or = ilikeOr(['first_name', 'last_name', 'general_area'], term);
    if (or) q = q.or(or);
    if (status) q = q.eq('follow_up_status', status);
    if (campaign) q = q.eq('campaign_id', campaign);
    if (consent === 'active') q = q.not('follow_up_status', 'in', '(stopped_by_person,to_delete)').eq('contact_consents.consent_given', true).is('contact_consents.revoked_at', null);
    if (consent === 'revoked') q = q.eq('follow_up_status', 'stopped_by_person');
    return q;
  };

  const list = useQuery({
    queryKey: [...qk.people(churchId), { term, status, consent, campaign, page }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const [from, to] = rangeFor(page);
      const res = await buildQuery('id, first_name, last_name, general_area, follow_up_status, campaign_id, assigned_to, created_at')
        .order('created_at', { ascending: false })
        .range(from, to);
      if (res.error) throw new DataError(res.error.message, res.error.code);
      return { rows: (res.data ?? []) as unknown as EvangelizedPerson[], total: res.count ?? 0 };
    },
  });

  const campaignName = useMemo(() => new Map((campaigns.data ?? []).map((c) => [c.id, c.title])), [campaigns.data]);

  const onExport = async () => {
    if (!permissions.exportData) return;
    setExporting(true);
    try {
      // Minimisation : l'export ne contient ni téléphone, ni e-mail, ni notes.
      const res = await buildQuery('id, first_name, last_name, general_area, follow_up_status, campaign_id, created_at')
        .order('created_at', { ascending: false })
        .limit(5000);
      if (res.error) throw res.error;
      const rows = (res.data ?? []) as unknown as EvangelizedPerson[];
      exportCsv('personnes-rencontrees', rows, [
        { header: 'Prénom', value: (r) => r.first_name },
        { header: 'Nom', value: (r) => r.last_name },
        { header: 'Secteur', value: (r) => r.general_area },
        { header: 'Statut de suivi', value: (r) => labelOf(FOLLOW_UP_STATUS, r.follow_up_status).label },
        { header: 'Consentement', value: (r) => r.follow_up_status === 'stopped_by_person' ? 'revoked' : consentState(r.contact_consents) },
        { header: 'Campagne', value: (r) => (r.campaign_id ? campaignName.get(r.campaign_id) ?? '' : '') },
        { header: 'Enregistré le', value: (r) => formatDate(r.created_at) },
      ]);
      await logChurchAudit(churchId, 'people.exported', 'evangelized_person', null, { count: rows.length });
      toast.success(`${rows.length} fiche(s) exportée(s) (sans coordonnées).`);
    } catch (e) {
      toast.error(e);
    } finally {
      setExporting(false);
    }
  };

  const openPerson = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('id', id);
    else next.delete('id');
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader
        eyebrow="Mission"
        title="Personnes rencontrées"
        subtitle="Fiches minimales, consentement explicite et révocable. Aucun contact sans consentement actif."
        actions={
          <>
            {permissions.exportData && <Button variant="secondary" icon={<Download size={16} />} onClick={onExport} loading={exporting}>
              Exporter CSV
            </Button>}
            {permissions.recordEncounter && <Button icon={<Plus size={16} />} onClick={() => setCreating(true)}>
              Nouvelle fiche
            </Button>}
          </>
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Prénom, nom, secteur…" />
        <Select label="Statut de suivi" value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} />
        <Select label="Consentement" value={consent} onChange={(e) => setConsent(e.target.value)} options={CONSENT_FILTER} />
        <Select
          label="Campagne"
          value={campaign}
          onChange={(e) => setCampaign(e.target.value)}
          options={[{ value: '', label: 'Toutes les campagnes' }, ...(campaigns.data ?? []).map((c) => ({ value: c.id, label: c.title }))]}
        />
        {(search || status || consent || campaign) && (
          <Button variant="secondary" onClick={() => {
            setSearch('');
            setStatus('');
            setConsent('');
            setCampaign('');
            setPage(1);
          }}>Effacer les filtres</Button>
        )}
      </Toolbar>

      {list.isLoading ? (
        <SkeletonRows />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.rows.length ? (
        <EmptyState
          icon={<UserCheck size={26} />}
          title={term || status || consent || campaign ? 'Aucun résultat' : 'Aucune personne rencontrée'}
          description={term || status || consent || campaign ? 'Modifiez vos filtres de recherche.' : 'Les fiches créées depuis l’application mobile ou ici apparaîtront dans cette liste.'}
          action={permissions.recordEncounter && <Button icon={<Plus size={16} />} onClick={() => setCreating(true)}>Nouvelle fiche</Button>}
        />
      ) : (
        <>
          <div className="table-wrap" aria-busy={list.isFetching}>
            <table className="table responsive">
              <thead>
                <tr>
                  <th>Personne</th>
                  <th>Statut de suivi</th>
                  <th>Consentement</th>
                  <th>Campagne</th>
                  <th>Enregistrée le</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((p) => {
                  const st = labelOf(FOLLOW_UP_STATUS, p.follow_up_status);
                  return (
                    <tr key={p.id} className="clickable" onClick={() => openPerson(p.id)}>
                      <td data-label="Personne">
                        <div className="cell-main">
                          <Avatar name={personName(p)} size={30} />
                          <div>
                            <strong>{personName(p)}</strong>
                            {p.general_area && <span className="cell-sub">{p.general_area}</span>}
                          </div>
                        </div>
                      </td>
                      <td data-label="Suivi">
                        <Badge tone={st.tone}>{st.label}</Badge>
                      </td>
                      <td data-label="Consentement">
                        <ConsentBadge consents={p.contact_consents} status={p.follow_up_status} />
                      </td>
                      <td data-label="Campagne" className="truncate">
                        {p.campaign_id ? campaignName.get(p.campaign_id) ?? '—' : '—'}
                      </td>
                      <td data-label="Date" className="nowrap">
                        {formatDate(p.created_at)}
                      </td>
                      <td className="row-actions">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            openPerson(p.id);
                          }}
                        >
                          Ouvrir la fiche
                        </Button>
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

      <PersonFormModal key={String(creating)} open={permissions.recordEncounter && creating} onClose={() => setCreating(false)} onCreated={(id) => openPerson(id)} />
      {selectedId && <PersonSheet key={selectedId} personId={selectedId} onClose={() => openPerson(null)} />}
    </>
  );
};

// --------------------------------------------------------------------
// Création / modification d'une fiche
// --------------------------------------------------------------------
type PersonForm = z.infer<typeof personSchema>;

const PersonFormModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onCreated?: (id: string) => void;
  person?: EvangelizedPerson;
}> = ({ open, onClose, onCreated, person }) => {
  const { churchId } = useChurch();
  const toast = useToast();
  const qc = useQueryClient();
  const isEdit = !!person;
  const channels = person && !person.anonymized_at && canContact(person, person.contact_consents)
    ? latestConsent(person.contact_consents)?.channels_authorized ?? []
    : [];
  const permitted = contactFields(channels);
  const stopped = person && ['stopped_by_person', 'to_delete'].includes(person.follow_up_status);
  const campaigns = useQuery({ queryKey: qk.campaignOptions(churchId), queryFn: () => fetchCampaignOptions(churchId), enabled: open });
  const members = useQuery({ queryKey: qk.memberOptions(churchId), queryFn: () => fetchMemberOptions(churchId), enabled: open });

  const form = useForm<PersonForm>({
    resolver: zodResolver(personSchema),
    values: {
      first_name: person?.first_name ?? '',
      last_name: person?.last_name ?? '',
      phone: permitted.phone ? person?.phone ?? '' : '',
      email: permitted.email ? person?.email ?? '' : '',
      general_area: person?.general_area ?? '',
      campaign_id: person?.campaign_id ?? '',
      assigned_to: person?.assigned_to ?? '',
      follow_up_status: person?.follow_up_status ?? 'none',
      notes: person?.notes ?? '',
      consent_given: channels.length > 0,
      channels,
    },
  });
  const consentGiven = form.watch('consent_given');
  const selected = contactFields(consentGiven ? form.watch('channels') : []);
  const { setValue } = form;
  useEffect(() => {
    if (!consentGiven) setValue('channels', []);
    if (!selected.phone) setValue('phone', '');
    if (!selected.email) setValue('email', '');
  }, [consentGiven, selected.phone, selected.email, setValue]);
  const errors = form.formState.errors;

  const mutation = useMutation({
    mutationFn: async (v: PersonForm) => {
      const payload = {
        first_name: v.first_name,
        last_name: v.last_name || null,
        phone: v.phone || null,
        email: v.email || null,
        general_area: v.general_area || null,
        campaign_id: v.campaign_id || null,
        assigned_to: v.assigned_to || null,
        notes: v.notes || null,
      };
      if (isEdit && person) {
        const rows = unwrap(
          await supabase
            .from('evangelized_people')
            .update({
              ...payload,
              ...(permitted.phone ? {} : { phone: undefined }),
              ...(permitted.email ? {} : { email: undefined }),
              ...(!stopped && v.follow_up_status !== person.follow_up_status ? { follow_up_status: v.follow_up_status } : {}),
            })
            .eq('id', person.id)
            .is('anonymized_at', null)
            .eq('church_id', churchId)
            .select('id'),
        ) as { id: string }[];
        if (!rows.length) throw new DataError('Modification refusée : vous n’êtes ni l’auteur, ni la personne assignée, ni administrateur.', '42501');
        return person.id;
      }
      return createPerson(churchId, payload, { given: v.consent_given, channels: v.channels });
    },
    onSuccess: (id) => {
      toast.success(isEdit ? 'Fiche mise à jour.' : 'Fiche créée.');
      qc.invalidateQueries({ queryKey: qk.people(churchId) });
      qc.invalidateQueries({ queryKey: qk.person(churchId, id) });
      qc.invalidateQueries({ queryKey: ['dashboard', churchId] });
      form.reset();
      onClose();
      if (!isEdit) onCreated?.(id);
    },
    onError: (e) => toast.error(e),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Modifier la fiche' : 'Nouvelle personne rencontrée'}
      description="Ne collectez que le strict nécessaire. Aucune donnée sensible (santé, religion antérieure, situation familiale…) dans les notes."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="person-form" loading={mutation.isPending}>
            {isEdit ? 'Enregistrer' : 'Créer la fiche'}
          </Button>
        </>
      }
    >
      <form id="person-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => mutation.mutate(v))}>
        <div className="form-section">
          <p className="form-section-title">Identité</p>
          <div className="grid-2">
            <Field label="Prénom ou surnom" htmlFor="p-first" required error={errors.first_name?.message}>
              <input id="p-first" className="input" {...form.register('first_name')} />
            </Field>
            <Field label="Nom" htmlFor="p-last" error={errors.last_name?.message}>
              <input id="p-last" className="input" {...form.register('last_name')} />
            </Field>
          </div>
          <Field label="Secteur général" htmlFor="p-area" hint="Quartier ou zone, jamais l’adresse exacte." error={errors.general_area?.message}>
            <input id="p-area" className="input" {...form.register('general_area')} />
          </Field>
        </div>

        {!isEdit && (
          <div className="form-section">
            <p className="form-section-title">Consentement</p>
            <label className="check">
              <input type="checkbox" {...form.register('consent_given')} />
              <span>La personne accepte explicitement d’être recontactée par l’église.</span>
            </label>
            {errors.consent_given && <p className="field-error">{errors.consent_given.message}</p>}
            {consentGiven && (
              <fieldset className="field">
                <legend className="field-label">Canaux autorisés</legend>
                <div className="check-grid">
                  {Object.entries(CONSENT_CHANNELS).map(([value, label]) => (
                    <label key={value} className="check">
                      <input type="checkbox" value={value} {...form.register('channels')} />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
                {errors.channels && <p className="field-error">{errors.channels.message}</p>}
              </fieldset>
            )}
          </div>
        )}

        <div className="form-section">
          <p className="form-section-title">Coordonnées {isEdit ? '' : '(uniquement avec consentement)'}</p>
          <div className="grid-2">
            <Field label="Téléphone" htmlFor="p-phone" error={errors.phone?.message}>
              <input id="p-phone" className="input" inputMode="tel" disabled={!selected.phone} {...form.register('phone')} />
            </Field>
            <Field label="E-mail" htmlFor="p-email" error={errors.email?.message}>
              <input id="p-email" type="email" className="input" disabled={!selected.email} {...form.register('email')} />
            </Field>
          </div>
        </div>

        <div className="form-section">
          <p className="form-section-title">Accompagnement</p>
          <div className="grid-2">
            <Field label="Campagne" htmlFor="p-campaign">
              <select id="p-campaign" className="input" {...form.register('campaign_id')}>
                <option value="">Aucune</option>
                {(campaigns.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Accompagnateur assigné" htmlFor="p-assigned">
              <select id="p-assigned" className="input" {...form.register('assigned_to')}>
                <option value="">Non assigné</option>
                {(members.data ?? []).map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {isEdit && (
            <Field label="Statut de suivi" htmlFor="p-status" hint="Le statut « Arrêté par la personne » est posé automatiquement au retrait du consentement.">
              <select id="p-status" disabled={!!stopped} className="input" {...form.register('follow_up_status')}>
                {Object.entries(FOLLOW_UP_STATUS)
                  .filter(([k]) => !['stopped_by_person', 'to_delete'].includes(k) || k === person?.follow_up_status)
                  .map(([value, v]) => (
                    <option key={value} value={value}>
                      {v.label}
                    </option>
                  ))}
              </select>
            </Field>
          )}
          <Field label="Notes" htmlFor="p-notes" hint="1000 caractères maximum. Restez factuel et respectueux." error={errors.notes?.message}>
            <textarea id="p-notes" className="input" rows={3} {...form.register('notes')} />
          </Field>
        </div>
      </form>
    </Modal>
  );
};

// --------------------------------------------------------------------
// Fiche détaillée (tiroir)
// --------------------------------------------------------------------
const PersonSheet: React.FC<{ personId: string; onClose: () => void }> = ({ personId, onClose }) => {
  const { churchId, permissions, isChurchAdmin, userId } = useChurch();
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [tab, setTab] = useState('profile');
  const [editing, setEditing] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [completing, setCompleting] = useState<FollowUp | null>(null);

  const q = useQuery({
    queryKey: qk.person(churchId, personId),
    queryFn: async () => {
      const [p, f] = await Promise.all([
        supabase
          .from('evangelized_people')
          .select(`*, contact_consents(${CONSENT_SELECT})`)
          .eq('id', personId)
          .eq('church_id', churchId)
          .maybeSingle(),
        supabase.from('follow_ups').select('*').eq('person_id', personId).eq('church_id', churchId).order('scheduled_date', { ascending: false }),
      ]);
      const person = unwrap(p) as EvangelizedPerson | null;
      if (!person) throw new DataError('Fiche introuvable ou inaccessible pour votre église.');
      return { person, followUps: unwrap(f) as FollowUp[] };
    },
  });
  const members = useQuery({ queryKey: qk.memberOptions(churchId), queryFn: () => fetchMemberOptions(churchId) });
  const memberName = (id?: string | null) => (id ? members.data?.find((m) => m.user_id === id)?.label ?? 'Membre' : '—');

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: qk.person(churchId, personId) });
    qc.invalidateQueries({ queryKey: qk.people(churchId) });
    qc.invalidateQueries({ queryKey: qk.followUps(churchId) });
    qc.invalidateQueries({ queryKey: ['dashboard', churchId] });
  };

  const revoke = useMutation({
    mutationFn: (reason?: string) => revokeConsent(churchId, personId, reason),
    onSuccess: () => {
      toast.success('Consentement retiré. Tous les suivis en attente ont été annulés.');
      invalidate();
    },
    onError: (e) => toast.error(e),
  });
  const anonymize = useMutation({
    mutationFn: () => anonymizePerson(churchId, personId),
    onSuccess: () => {
      toast.success('Fiche anonymisée.');
      invalidate();
    },
    onError: (e) => toast.error(e),
  });
  const cancelFollow = useMutation({
    mutationFn: (id: string) => setFollowUpStatus(churchId, id, 'cancelled'),
    onSuccess: () => {
      toast.success('Suivi annulé.');
      invalidate();
    },
    onError: (e) => toast.error(e),
  });

  const person = q.data?.person;
  const consents = person?.contact_consents ?? [];
  const last = latestConsent(consents);
  const contactable = person ? canContact(person, consents) && !person.anonymized_at : false;
  const anonymized = !!person && (!!person.anonymized_at || person.follow_up_status === 'to_delete');
  const canEdit = person ? isChurchAdmin || person.recorded_by === userId || person.assigned_to === userId : false;

  const onRevoke = async () => {
    const { confirmed, reason } = await confirm({
      title: 'Retirer le consentement ?',
      message: 'Tout contact et toute relance seront immédiatement bloqués et les suivis en attente annulés. Cette action est journalisée.',
      confirmLabel: 'Retirer le consentement',
      withReason: { label: 'Motif (facultatif)' },
    });
    if (confirmed) revoke.mutate(reason);
  };
  const onAnonymize = async () => {
    const { confirmed } = await confirm({
      title: 'Anonymiser cette fiche ?',
      message: 'Nom, coordonnées, secteur et notes seront définitivement effacés. Le consentement sera retiré. Action irréversible.',
      confirmLabel: 'Anonymiser',
      requireText: 'ANONYMISER',
    });
    if (confirmed) anonymize.mutate();
  };

  return (
    <Modal open onClose={onClose} variant="drawer" size="lg" title={person ? personName(person) : 'Fiche'} description="Fiche de la personne rencontrée">
      {q.isLoading ? (
        <SkeletonRows rows={5} cols={2} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : person ? (
        <>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Badge tone={labelOf(FOLLOW_UP_STATUS, person.follow_up_status).tone}>{labelOf(FOLLOW_UP_STATUS, person.follow_up_status).label}</Badge>
            <ConsentBadge consents={consents} status={person.follow_up_status} />
            {anonymized && <Badge tone="neutral">Anonymisée le {formatDate(person.anonymized_at ?? person.updated_at)}</Badge>}
            <span style={{ flex: 1 }} />
            {canEdit && !anonymized && (
              <Button variant="secondary" size="sm" icon={<Pencil size={14} />} onClick={() => setEditing(true)}>
                Modifier
              </Button>
            )}
          </div>

          {!contactable && (
            <Notice tone="warning" title="Contact bloqué">
              {consentState(consents) === 'none'
                ? 'Aucun consentement recueilli : aucun appel, message ou visite ne peut être planifié.'
                : 'La personne a retiré son consentement ou demandé l’arrêt : tout contact et toute relance sont bloqués.'}
            </Notice>
          )}

          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'profile', label: 'Fiche' },
              { id: 'consent', label: 'Consentement', count: consents.length },
              { id: 'follow', label: 'Suivis', count: q.data?.followUps.length },
            ]}
          />

          {tab === 'profile' && (
            <DescriptionList
              items={[
                { label: 'Prénom', value: person.first_name },
                { label: 'Nom', value: person.last_name },
                { label: 'Secteur', value: person.general_area },
                { label: 'Téléphone', value: contactable && contactFields(last?.channels_authorized ?? []).phone ? person.phone : person.phone ? 'Masqué (canal non autorisé)' : '—' },
                { label: 'E-mail', value: contactable && contactFields(last?.channels_authorized ?? []).email ? person.email : person.email ? 'Masqué (canal non autorisé)' : '—' },
                { label: 'Accompagnateur', value: memberName(person.assigned_to) },
                { label: 'Enregistrée par', value: memberName(person.recorded_by) },
                { label: 'Enregistrée le', value: formatDateTime(person.created_at) },
                { label: 'Notes', value: person.notes ? <span style={{ whiteSpace: 'pre-wrap' }}>{person.notes}</span> : '—' },
              ]}
            />
          )}

          {tab === 'consent' && (
            <>
              <Card title="État actuel" padded>
                {last && last.consent_given && !last.revoked_at ? (
                  <p>
                    Consentement donné le <strong>{formatDateTime(last.consented_at ?? last.created_at)}</strong> pour :{' '}
                    {(last.channels_authorized ?? []).map((c) => CONSENT_CHANNELS[c] ?? c).join(', ') || 'aucun canal précisé'}.
                  </p>
                ) : (
                  <p className="muted">Aucun consentement actif.</p>
                )}
                <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                  {!anonymized && (
                    <Button variant="secondary" size="sm" icon={<ShieldCheck size={14} />} onClick={() => setConsentOpen(true)}>
                      {last?.consent_given && !last.revoked_at ? 'Mettre à jour les canaux' : 'Enregistrer un consentement'}
                    </Button>
                  )}
                  {consentState(consents) === 'active' && (
                    <Button variant="danger" size="sm" icon={<ShieldOff size={14} />} loading={revoke.isPending} onClick={onRevoke}>
                      Retirer le consentement
                    </Button>
                  )}
                  {(isChurchAdmin || person.recorded_by === userId) && !anonymized && (
                    <Button variant="ghost" size="sm" icon={<Eraser size={14} />} loading={anonymize.isPending} onClick={onAnonymize}>
                      Anonymiser (droit à l’effacement)
                    </Button>
                  )}
                </div>
              </Card>
              <h3 className="form-section-title">Historique horodaté</h3>
              {consents.length === 0 ? (
                <p className="muted">Aucun enregistrement.</p>
              ) : (
                <ul className="timeline">
                  {[...consents]
                    .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))
                    .map((c) => (
                      <li key={c.id}>
                        <span className={`timeline-dot ${c.revoked_at || !c.consent_given ? 'danger' : ''}`} aria-hidden="true" />
                        <div>
                          <strong>{c.revoked_at || !c.consent_given ? 'Consentement retiré / refusé' : 'Consentement donné'}</strong>
                          <div className="timeline-meta">
                            Enregistré le {formatDateTime(c.created_at)}
                            {c.revoked_at && ` · retiré le ${formatDateTime(c.revoked_at)}`}
                            {c.revocation_reason && ` · motif : ${c.revocation_reason}`}
                          </div>
                          {(c.channels_authorized ?? []).length > 0 && (
                            <div className="timeline-meta">Canaux : {(c.channels_authorized ?? []).map((x) => CONSENT_CHANNELS[x] ?? x).join(', ')}</div>
                          )}
                        </div>
                      </li>
                    ))}
                </ul>
              )}
            </>
          )}

          {tab === 'follow' && (
            <>
              <div>
                {permissions.planFollowUp && <Button icon={<CalendarPlus size={16} />} disabled={!contactable} onClick={() => setPlanOpen(true)} title={!contactable ? 'Consentement actif requis' : undefined}>
                  Planifier un suivi
                </Button>}
              </div>
              {q.data?.followUps.length === 0 ? (
                <p className="muted">Aucun suivi pour le moment.</p>
              ) : (
                <ul className="list-rows">
                  {q.data?.followUps.map((f) => {
                    const st = labelOf(TASK_STATUS, f.status);
                    const mine = isChurchAdmin || f.assigned_to === userId;
                    return (
                      <li key={f.id}>
                        <div>
                          <strong>{FOLLOW_UP_ACTION[f.action_type] ?? f.action_type}</strong> · {formatDateTime(f.scheduled_date)}
                          <div className="cell-sub">
                            Assigné à {memberName(f.assigned_to)}
                            {f.result_notes && ` · ${f.result_notes}`}
                          </div>
                        </div>
                        <div className="row-actions">
                          <Badge tone={st.tone}>{st.label}</Badge>
                          {f.status === 'pending' && mine && (
                            <>
                              <IconButton label="Marquer réalisé" disabled={!contactable} onClick={() => setCompleting(f)}>
                                <CheckCircle2 size={16} />
                              </IconButton>
                              <IconButton label="Annuler le suivi" tone="danger" onClick={() => cancelFollow.mutate(f.id)} disabled={cancelFollow.isPending}>
                                <XCircle size={16} />
                              </IconButton>
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}

          <PersonFormModal key={String(editing)} open={editing} onClose={() => setEditing(false)} person={person} />
          <ConsentModal key={String(consentOpen) + person.id} open={consentOpen} onClose={() => setConsentOpen(false)} personId={person.id} initial={contactable ? last?.channels_authorized ?? [] : []} onDone={invalidate} />
          <PlanFollowUpModal
            key={String(planOpen) + person.id + (last?.id ?? '')}
            open={permissions.planFollowUp && planOpen}
            onClose={() => setPlanOpen(false)}
            person={person}
            channels={last?.channels_authorized ?? []}
            onDone={invalidate}
          />
          <CompleteFollowUpModal followUp={completing} onClose={() => setCompleting(null)} onDone={invalidate} />
        </>
      ) : null}
    </Modal>
  );
};

// --------------------------------------------------------------------
// Consentement
// --------------------------------------------------------------------
const consentSchema = z.object({
  channels: z.array(z.string()).min(1, 'Sélectionnez au moins un canal.'),
  attest: z.literal(true, { errorMap: () => ({ message: 'Confirmez que le consentement a été exprimé explicitement.' }) }),
});

const ConsentModal: React.FC<{ open: boolean; onClose: () => void; personId: string; initial: string[]; onDone: () => void }> = ({
  open,
  onClose,
  personId,
  initial,
  onDone,
}) => {
  const { churchId } = useChurch();
  const toast = useToast();
  const form = useForm<z.infer<typeof consentSchema>>({
    resolver: zodResolver(consentSchema),
    values: { channels: initial, attest: false as unknown as true },
  });
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof consentSchema>) => recordConsent(churchId, personId, v.channels),
    onSuccess: () => {
      toast.success('Consentement enregistré et horodaté.');
      onDone();
      onClose();
    },
    onError: (e) => toast.error(e),
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial.length ? 'Modifier les canaux' : 'Enregistrer le consentement'}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="consent-form" loading={m.isPending}>
            Enregistrer
          </Button>
        </>
      }
    >
      <form id="consent-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        {initial.length > 0 && <p>Ce nouvel accord remplace le précédent. Les suivis devenus incompatibles seront annulés.</p>}
        <fieldset className="field">
          <legend className="field-label">Canaux autorisés par la personne</legend>
          <div className="check-grid">
            {Object.entries(CONSENT_CHANNELS).map(([value, label]) => (
              <label key={value} className="check">
                <input type="checkbox" value={value} {...form.register('channels')} />
                <span>{label}</span>
              </label>
            ))}
          </div>
          {form.formState.errors.channels && <p className="field-error">{form.formState.errors.channels.message}</p>}
        </fieldset>
        <label className="check">
          <input type="checkbox" {...form.register('attest')} />
          <span>La personne a exprimé librement et explicitement son accord. Elle peut le retirer à tout moment.</span>
        </label>
        {form.formState.errors.attest && <p className="field-error">{form.formState.errors.attest.message}</p>}
      </form>
    </Modal>
  );
};

// --------------------------------------------------------------------
// Suivis
// --------------------------------------------------------------------
const planSchema = z.object({
  action_type: z.enum(['call', 'message', 'visit', 'prayer', 'bible_study']),
  scheduled_date: z.string().min(1, 'Date requise.').refine((date) => {
    const iso = fromDateTimeLocal(date);
    return iso && Date.parse(iso) > Date.now();
  }, 'Choisissez une date et une heure futures.'),
  assigned_to: z.string().optional(),
  result_notes: z.string().trim().max(500).optional(),
});

const PlanFollowUpModal: React.FC<{
  open: boolean;
  onClose: () => void;
  person: EvangelizedPerson;
  channels: string[];
  onDone: () => void;
}> = ({ open, onClose, person, channels, onDone }) => {
  const { churchId, userId } = useChurch();
  const toast = useToast();
  const members = useQuery({ queryKey: qk.memberOptions(churchId), queryFn: () => fetchMemberOptions(churchId), enabled: open });
  const form = useForm<z.infer<typeof planSchema>>({
    resolver: zodResolver(planSchema),
    defaultValues: { action_type: (Object.keys(FOLLOW_UP_ACTION) as FollowUp['action_type'][]).find((a) => actionAllowed(a, channels)), scheduled_date: '', assigned_to: person.assigned_to ?? userId, result_notes: '' },
  });
  const action = form.watch('action_type');
  const allowed = actionAllowed(action, channels);

  const m = useMutation({
    mutationFn: async (v: z.infer<typeof planSchema>) => {
      if (!canContact(person, person.contact_consents) || person.anonymized_at) throw new Error('Consentement inactif.');
      if (!actionAllowed(v.action_type, channels)) throw new Error('Ce canal n’est pas autorisé par la personne.');
      const iso = fromDateTimeLocal(v.scheduled_date);
      if (!iso) throw new Error('Date invalide.');
      unwrap(
        await supabase.from('follow_ups').insert({
          church_id: churchId,
          person_id: person.id,
          action_type: v.action_type,
          scheduled_date: iso,
          assigned_to: v.assigned_to || null,
          result_notes: v.result_notes || null,
          status: 'pending',
        }),
      );
    },
    onSuccess: () => {
      toast.success('Suivi planifié.');
      form.reset();
      onDone();
      onClose();
    },
    onError: (e) => toast.error(e),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Planifier un suivi"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="plan-form" loading={m.isPending} disabled={!allowed}>
            Planifier
          </Button>
        </>
      }
    >
      <form id="plan-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        <Field label="Type d’action" htmlFor="f-action" required>
          <select id="f-action" className="input" {...form.register('action_type')}>
            {Object.entries(FOLLOW_UP_ACTION).map(([value, label]) => (
              <option key={value} value={value} disabled={!actionAllowed(value as FollowUp['action_type'], channels)}>
                {label}
                {!actionAllowed(value as FollowUp['action_type'], channels) ? ' (canal non autorisé)' : ''}
              </option>
            ))}
          </select>
        </Field>
        {!allowed && <Notice tone="warning">Ce canal n’a pas été autorisé par la personne.</Notice>}
        <Field label="Date prévue" htmlFor="f-date" required error={form.formState.errors.scheduled_date?.message}>
          <input id="f-date" type="datetime-local" className="input" {...form.register('scheduled_date')} />
        </Field>
        <Field label="Assigné à" htmlFor="f-assigned">
          <select id="f-assigned" className="input" {...form.register('assigned_to')}>
            <option value="">Non assigné</option>
            {(members.data ?? []).map((mm) => (
              <option key={mm.user_id} value={mm.user_id}>
                {mm.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Note de préparation" htmlFor="f-notes">
          <textarea id="f-notes" className="input" rows={2} {...form.register('result_notes')} />
        </Field>
      </form>
    </Modal>
  );
};

export const CompleteFollowUpModal: React.FC<{ followUp: FollowUp | null; onClose: () => void; onDone: () => void }> = ({
  followUp,
  onClose,
  onDone,
}) => {
  const { churchId } = useChurch();
  const toast = useToast();
  const [notes, setNotes] = useState('');
  useEffect(() => setNotes(followUp?.result_notes ?? ''), [followUp]);
  const m = useMutation({
    mutationFn: () => setFollowUpStatus(churchId, followUp!.id, 'completed', notes.trim().slice(0, 1000)),
    onSuccess: () => {
      toast.success('Suivi marqué comme réalisé.');
      onDone();
      onClose();
    },
    onError: (e) => toast.error(e),
  });
  return (
    <Modal
      open={!!followUp}
      onClose={onClose}
      title="Clôturer le suivi"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={() => m.mutate()} loading={m.isPending} icon={<CheckCircle2 size={16} />}>
            Marquer réalisé
          </Button>
        </>
      }
    >
      <Field label="Compte rendu (facultatif)" htmlFor="fu-notes" hint="Restez sobre : pas de détails intimes.">
        <textarea id="fu-notes" className="input" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
      </Field>
    </Modal>
  );
};

