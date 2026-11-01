// ====================================================================
// ÉVANGILE CONNECT — COUCHE DONNÉES MÉTIER (MOBILE)
// Toutes les lectures/écritures passent par PostgREST avec la clé
// publique « anon » + jeton utilisateur. Chaque requête est filtrée
// par `church_id` (défense en profondeur) ; l'étanchéité réelle est
// garantie par les politiques RLS en base.
// Les colonnes utilisées correspondent strictement à
// supabase/migrations/*.sql (le schéma SQL fait foi).
// ====================================================================

import { db, throwIfError, QueryBuilder } from './postgrest';
import { AppError } from './errors';
import { canScheduleFollowUp, getLatestConsent, isConsentActive, isActionAllowed, ContactChannel } from './consent';
import { bucketByWeek } from './dates';
import {
  Campaign,
  CampaignParticipant,
  CampaignReport,
  ContactConsent,
  EvangelismGroup,
  EvangelizedPerson,
  FollowUp,
  FollowUpActionType,
  GroupMember,
  Profile,
  SharedVerse,
  BibleFavorite,
  CampaignStatus,
} from '../types/database.types';

const requireChurch = (churchId?: string | null): string => {
  if (!churchId) throw new AppError('Aucune église active sélectionnée.');
  return churchId;
};

/**
 * Vrai si l'erreur indique une fonction RPC / vue absente (migration
 * backend non encore appliquée) : on bascule alors sur la requête directe.
 */
export function isMissingBackendFeature(error?: { code?: string; message?: string; status?: number } | null): boolean {
  if (!error) return false;
  const code = String(error.code ?? '');
  return (
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    code === '42883' ||
    code === '42P01' ||
    error.status === 404 ||
    /could not find the (function|table)|does not exist|schema cache/i.test(error.message ?? '')
  );
}

const clean = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

// ====================================================================
// PROFILS
// ====================================================================
export async function getProfilesByIds(ids: Array<string | null | undefined>): Promise<Map<string, Profile>> {
  const unique = Array.from(new Set(ids.filter(Boolean) as string[]));
  if (!unique.length) return new Map();
  const rows = throwIfError(await db.from<Profile[]>('profiles').select('id,email,full_name,phone,avatar_url,created_at,updated_at').in('id', unique));
  return new Map((rows || []).map((p) => [p.id, p]));
}

export async function updateProfile(userId: string, payload: { fullName: string; phone?: string | null }): Promise<Profile> {
  const row = throwIfError(
    await db
      .from<Profile>('profiles')
      .update({ full_name: payload.fullName.trim(), phone: clean(payload.phone), updated_at: new Date().toISOString() })
      .eq('id', userId)
      .select()
      .single(),
  );
  return row as Profile;
}

export function displayName(profile?: Pick<Profile, 'full_name' | 'email'> | null): string {
  return profile?.full_name?.trim() || profile?.email || 'Membre';
}

export function personDisplayName(person?: Pick<EvangelizedPerson, 'first_name' | 'last_name'> | null): string {
  const name = [person?.first_name, person?.last_name].filter(Boolean).join(' ').trim();
  return name || 'Personne rencontrée';
}

// ====================================================================
// MEMBRES DE L'ÉGLISE (lecture pour sélection : responsables, équipes…)
// ====================================================================
export interface MemberWithProfile {
  id: string;
  user_id: string;
  role: string;
  status: string;
  created_at: string;
  profile: Profile | null;
}

export async function getActiveMembers(churchId: string): Promise<MemberWithProfile[]> {
  const rows = throwIfError(
    await db
      .from<any[]>('church_members')
      .select('id,user_id,role,status,created_at')
      .eq('church_id', requireChurch(churchId))
      .eq('status', 'active')
      .order('created_at', { ascending: true }),
  );
  const profiles = await getProfilesByIds((rows || []).map((r: any) => r.user_id));
  return (rows || []).map((r: any) => ({ ...r, profile: profiles.get(r.user_id) ?? null }));
}

// ====================================================================
// GROUPES / ÉQUIPES D'ÉVANGÉLISATION
// ====================================================================
export async function getEvangelismGroups(churchId: string | undefined): Promise<EvangelismGroup[]> {
  if (!churchId) return [];
  const rows = throwIfError(
    await db.from<EvangelismGroup[]>('evangelism_groups').select('*').eq('church_id', churchId).order('created_at', { ascending: false }),
  );
  const leaders = await getProfilesByIds((rows || []).map((g) => g.leader_id));
  return (rows || []).map((g) => ({ ...g, leader: g.leader_id ? leaders.get(g.leader_id) : undefined }));
}

export async function getGroup(churchId: string, groupId: string): Promise<EvangelismGroup | null> {
  const row = throwIfError(
    await db.from<EvangelismGroup>('evangelism_groups').select('*').eq('church_id', requireChurch(churchId)).eq('id', groupId).maybeSingle(),
  );
  if (!row) return null;
  const leaders = await getProfilesByIds([row.leader_id]);
  return { ...row, leader: row.leader_id ? leaders.get(row.leader_id) : undefined };
}

export async function createEvangelismGroup(params: {
  churchId: string;
  userId: string;
  name: string;
  description?: string;
  targetArea?: string;
}): Promise<EvangelismGroup> {
  const row = throwIfError(
    await db
      .from<EvangelismGroup>('evangelism_groups')
      .insert({
        church_id: requireChurch(params.churchId),
        name: params.name.trim(),
        description: clean(params.description),
        target_area: clean(params.targetArea),
        leader_id: params.userId,
        is_active: true,
      })
      .select()
      .single(),
  );
  // Le créateur est inscrit comme responsable dans l'équipe (si la politique le permet).
  try {
    await addGroupMember({ churchId: params.churchId, groupId: (row as EvangelismGroup).id, userId: params.userId, roleInGroup: 'leader' });
  } catch {}
  return row as EvangelismGroup;
}

export async function updateEvangelismGroup(
  churchId: string,
  groupId: string,
  patch: { name?: string; description?: string | null; targetArea?: string | null; isActive?: boolean; leaderId?: string | null },
): Promise<EvangelismGroup> {
  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.name !== undefined) payload.name = patch.name.trim();
  if (patch.description !== undefined) payload.description = clean(patch.description);
  if (patch.targetArea !== undefined) payload.target_area = clean(patch.targetArea);
  if (patch.isActive !== undefined) payload.is_active = patch.isActive;
  if (patch.leaderId !== undefined) payload.leader_id = patch.leaderId;
  const row = throwIfError(
    await db.from<EvangelismGroup>('evangelism_groups').update(payload).eq('church_id', requireChurch(churchId)).eq('id', groupId).select().single(),
  );
  return row as EvangelismGroup;
}

export async function getGroupMembers(churchId: string, groupId: string): Promise<GroupMember[]> {
  const rows = throwIfError(
    await db
      .from<GroupMember[]>('group_members')
      .select('*')
      .eq('church_id', requireChurch(churchId))
      .eq('group_id', groupId)
      .order('joined_at', { ascending: true }),
  );
  const profiles = await getProfilesByIds((rows || []).map((m) => m.user_id));
  return (rows || []).map((m) => ({ ...m, profile: profiles.get(m.user_id) ?? null }));
}

export async function addGroupMember(params: { churchId: string; groupId: string; userId: string; roleInGroup?: string }): Promise<void> {
  throwIfError(
    await db.from('group_members').insert({
      church_id: requireChurch(params.churchId),
      group_id: params.groupId,
      user_id: params.userId,
      role_in_group: params.roleInGroup ?? 'participant',
    }),
  );
}

export async function removeGroupMember(churchId: string, memberRowId: string): Promise<void> {
  throwIfError(await db.from('group_members').delete().eq('church_id', requireChurch(churchId)).eq('id', memberRowId));
}

// ====================================================================
// CAMPAGNES, PARTICIPANTS & COMPTES RENDUS
// ====================================================================
export async function getCampaigns(churchId: string | undefined): Promise<Campaign[]> {
  if (!churchId) return [];
  const rows = throwIfError(
    await db.from<Campaign[]>('campaigns').select('*').eq('church_id', churchId).order('start_date', { ascending: false }),
  );
  return rows || [];
}

export async function getCampaign(churchId: string, campaignId: string): Promise<Campaign | null> {
  return throwIfError(
    await db.from<Campaign>('campaigns').select('*').eq('church_id', requireChurch(churchId)).eq('id', campaignId).maybeSingle(),
  );
}

export async function createCampaign(params: {
  churchId: string;
  userId: string;
  title: string;
  description?: string;
  location?: string;
  activityType?: string;
  startDate?: string;
  endDate?: string | null;
  status?: 'draft' | 'scheduled';
  targetEncounters?: number | null;
}): Promise<Campaign> {
  const row = throwIfError(
    await db
      .from<Campaign>('campaigns')
      .insert({
        church_id: requireChurch(params.churchId),
        title: params.title.trim(),
        description: clean(params.description),
        location: clean(params.location),
        leader_id: params.userId,
        activity_type: params.activityType || 'evangelisation_rue',
        status: params.status ?? 'scheduled',
        start_date: params.startDate ?? new Date().toISOString(),
        end_date: params.endDate ?? null,
        target_goals: params.targetEncounters ? { encounters: params.targetEncounters } : {},
      })
      .select()
      .single(),
  );
  return row as Campaign;
}

export async function updateCampaign(
  churchId: string,
  campaignId: string,
  patch: Partial<Pick<Campaign, 'title' | 'description' | 'location' | 'activity_type' | 'start_date' | 'end_date' | 'status' | 'target_goals'>>,
): Promise<Campaign> {
  const row = throwIfError(
    await db
      .from<Campaign>('campaigns')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('church_id', requireChurch(churchId))
      .eq('id', campaignId)
      .select()
      .single(),
  );
  return row as Campaign;
}

export function updateCampaignStatus(churchId: string, campaignId: string, status: CampaignStatus) {
  return updateCampaign(churchId, campaignId, { status });
}

/** Transitions de statut autorisées (Brouillon → Planifiée → En cours → Terminée ; annulation possible). */
export function nextCampaignStatuses(status: CampaignStatus): CampaignStatus[] {
  switch (status) {
    case 'draft':
      return ['scheduled', 'cancelled'];
    case 'scheduled':
      return ['in_progress', 'cancelled', 'draft'];
    case 'in_progress':
      return ['completed', 'cancelled'];
    case 'cancelled':
      return ['draft'];
    default:
      return [];
  }
}

export async function getCampaignParticipants(churchId: string, campaignId: string): Promise<CampaignParticipant[]> {
  const rows = throwIfError(
    await db
      .from<CampaignParticipant[]>('campaign_participants')
      .select('*')
      .eq('church_id', requireChurch(churchId))
      .eq('campaign_id', campaignId)
      .order('created_at', { ascending: true }),
  );
  const profiles = await getProfilesByIds((rows || []).map((p) => p.user_id));
  return (rows || []).map((p) => ({ ...p, profile: profiles.get(p.user_id) ?? null }));
}

export async function joinCampaign(churchId: string, campaignId: string, userId: string): Promise<void> {
  throwIfError(
    await db.from('campaign_participants').insert({ church_id: requireChurch(churchId), campaign_id: campaignId, user_id: userId, attended: false }),
  );
}

export async function leaveCampaign(churchId: string, participantId: string): Promise<void> {
  throwIfError(await db.from('campaign_participants').delete().eq('church_id', requireChurch(churchId)).eq('id', participantId));
}

export async function setParticipantAttendance(churchId: string, participantId: string, attended: boolean): Promise<void> {
  throwIfError(
    await db.from('campaign_participants').update({ attended }).eq('church_id', requireChurch(churchId)).eq('id', participantId),
  );
}

export async function getCampaignReports(churchId: string, campaignId: string): Promise<Array<CampaignReport & { author?: Profile | null }>> {
  const rows = throwIfError(
    await db
      .from<CampaignReport[]>('campaign_reports')
      .select('*')
      .eq('church_id', requireChurch(churchId))
      .eq('campaign_id', campaignId)
      .order('created_at', { ascending: false }),
  );
  const authors = await getProfilesByIds((rows || []).map((r) => r.submitted_by));
  return (rows || []).map((r) => ({ ...r, author: authors.get(r.submitted_by) ?? null }));
}

export async function createCampaignReport(params: {
  churchId: string;
  campaignId: string;
  userId: string;
  groupId?: string | null;
  participantsCount: number;
  encountersCount: number;
  summary: string;
  challenges?: string;
  needsForNext?: string;
  status: 'draft' | 'submitted';
}): Promise<CampaignReport> {
  const row = throwIfError(
    await db
      .from<CampaignReport>('campaign_reports')
      .insert({
        church_id: requireChurch(params.churchId),
        campaign_id: params.campaignId,
        group_id: params.groupId ?? null,
        submitted_by: params.userId,
        participants_count: params.participantsCount,
        encounters_count: params.encountersCount,
        summary: params.summary.trim(),
        challenges: clean(params.challenges),
        needs_for_next: clean(params.needsForNext),
        status: params.status,
      })
      .select()
      .single(),
  );
  return row as CampaignReport;
}

export async function updateReportStatus(
  churchId: string,
  reportId: string,
  status: CampaignReport['status'],
  comment?: string,
): Promise<void> {
  // Décisions de revue réservées aux administrateurs : RPC dédiée si disponible.
  if (status === 'approved' || status === 'returned' || status === 'rejected' || status === 'archived') {
    const viaRpc = await db.rpc('review_campaign_report', {
      p_report_id: reportId,
      p_decision: status,
      p_comment: comment ?? (status === 'returned' ? 'Merci de compléter ou corriger ce compte rendu.' : null),
    });
    if (!viaRpc.error) return;
    if (!isMissingBackendFeature(viaRpc.error)) throwIfError(viaRpc);
    if (status === 'returned') status = 'rejected';
  }
  throwIfError(
    await db
      .from('campaign_reports')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('church_id', requireChurch(churchId))
      .eq('id', reportId),
  );
}

export async function countPeopleForCampaign(churchId: string, campaignId: string): Promise<number> {
  const res = await db
    .from('evangelized_people')
    .select('id', { count: 'exact', head: true })
    .eq('church_id', requireChurch(churchId))
    .eq('campaign_id', campaignId);
  return res.count ?? 0;
}

// ====================================================================
// PERSONNES RENCONTRÉES & CONSENTEMENT
// ====================================================================
export interface PeopleFilters {
  search?: string;
  status?: string;
  campaignId?: string;
  assignedTo?: string;
}

/** Échappe la saisie pour un motif ilike PostgREST. */
export function buildSearchPattern(search: string): string {
  return `*${search.trim().replace(/[*,()%\\]/g, ' ').replace(/\s+/g, ' ')}*`;
}

export async function getEvangelizedPeople(churchId: string | undefined, filters: PeopleFilters = {}): Promise<EvangelizedPerson[]> {
  if (!churchId) return [];
  const build = (table: string) => {
    let query = db.from<EvangelizedPerson[]>(table).select('*').eq('church_id', churchId);
    if (filters.status && filters.status !== 'all') query = query.eq('follow_up_status', filters.status);
    if (filters.campaignId) query = query.eq('campaign_id', filters.campaignId);
    if (filters.assignedTo) query = query.eq('assigned_to', filters.assignedTo);
    if (filters.search?.trim()) {
      const p = buildSearchPattern(filters.search);
      query = query.or(`first_name.ilike.${p},last_name.ilike.${p},general_area.ilike.${p}`);
    }
    return query.order('created_at', { ascending: false }).limit(300);
  };
  // Vue « people_directory » : coordonnées masquées sans consentement actif + état du consentement.
  const viaView = await build('people_directory');
  if (!viaView.error) return viaView.data || [];
  if (!isMissingBackendFeature(viaView.error)) throwIfError(viaView);
  return throwIfError(await build('evangelized_people')) || [];
}

export async function registerPersonWithConsent(params: {
  churchId: string;
  userId: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  generalArea?: string;
  notes?: string;
  campaignId?: string | null;
  groupId?: string | null;
  consentGiven: boolean;
  channels: ContactChannel[];
}): Promise<{ person: EvangelizedPerson; consentId: string | null }> {
  const churchId = requireChurch(params.churchId);
  // Création atomique côté serveur (personne + consentement) si la RPC est disponible.
  const viaRpc = await db.rpc<{ person: EvangelizedPerson; consent_id: string | null }>('create_person_with_consent', {
    p_church_id: churchId,
    p_person: {
      first_name: clean(params.firstName),
      last_name: clean(params.lastName),
      phone: params.consentGiven ? clean(params.phone) : null,
      email: params.consentGiven ? clean(params.email) : null,
      general_area: clean(params.generalArea),
      notes: clean(params.notes),
      campaign_id: params.campaignId || null,
      group_id: params.groupId || null,
      assigned_to: params.consentGiven ? params.userId : null,
    },
    p_consent: params.consentGiven ? { given: true, channels: params.channels, collection_method: 'oral' } : null,
  });
  if (!viaRpc.error && viaRpc.data?.person) {
    return { person: viaRpc.data.person, consentId: viaRpc.data.consent_id ?? null };
  }
  if (viaRpc.error && !isMissingBackendFeature(viaRpc.error)) throwIfError(viaRpc);

  // Repli : insertions directes. Minimisation : sans accord, aucune coordonnée conservée.
  const person = throwIfError(
    await db
      .from<EvangelizedPerson>('evangelized_people')
      .insert({
        church_id: churchId,
        first_name: clean(params.firstName),
        last_name: clean(params.lastName),
        phone: params.consentGiven ? clean(params.phone) : null,
        email: params.consentGiven ? clean(params.email) : null,
        general_area: clean(params.generalArea),
        notes: clean(params.notes),
        campaign_id: params.campaignId || null,
        group_id: params.groupId || null,
        recorded_by: params.userId,
        assigned_to: params.consentGiven ? params.userId : null,
        follow_up_status: params.consentGiven ? 'accepted' : 'none',
      })
      .select()
      .single(),
  ) as EvangelizedPerson;

  if (!params.consentGiven) return { person, consentId: null };

  const consent = throwIfError(
    await db
      .from<ContactConsent>('contact_consents')
      .insert({
        church_id: churchId,
        person_id: person.id,
        consent_given: true,
        channels_authorized: params.channels,
        consented_at: new Date().toISOString(),
        recorded_by: params.userId,
      })
      .select()
      .single(),
  ) as ContactConsent;

  return { person, consentId: consent.id };
}

export interface PersonDetail extends EvangelizedPerson {
  consents: ContactConsent[];
  follow_ups: FollowUp[];
  recorder?: Profile | null;
  assignee?: Profile | null;
  campaign?: Pick<Campaign, 'id' | 'title'> | null;
}

export async function getPersonDetail(churchId: string, personId: string): Promise<PersonDetail | null> {
  const cid = requireChurch(churchId);
  const person = throwIfError(
    await db.from<EvangelizedPerson>('evangelized_people').select('*').eq('church_id', cid).eq('id', personId).maybeSingle(),
  );
  if (!person) return null;

  const [consents, followUps, campaign] = await Promise.all([
    db.from<ContactConsent[]>('contact_consents').select('*').eq('church_id', cid).eq('person_id', personId).order('created_at', { ascending: false }),
    db.from<FollowUp[]>('follow_ups').select('*').eq('church_id', cid).eq('person_id', personId).order('scheduled_date', { ascending: false }),
    person.campaign_id
      ? db.from<Campaign>('campaigns').select('id,title').eq('church_id', cid).eq('id', person.campaign_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  const followUpRows = throwIfError(followUps) || [];
  const profiles = await getProfilesByIds([person.recorded_by, person.assigned_to, ...followUpRows.map((f) => f.assigned_to)]);

  return {
    ...person,
    consents: throwIfError(consents) || [],
    follow_ups: followUpRows,
    recorder: profiles.get(person.recorded_by) ?? null,
    assignee: person.assigned_to ? profiles.get(person.assigned_to) ?? null : null,
    campaign: (campaign.data as any) ?? null,
  };
}

export async function updatePerson(
  churchId: string,
  personId: string,
  patch: { firstName?: string; lastName?: string; phone?: string; email?: string; generalArea?: string; notes?: string; assignedTo?: string | null; followUpStatus?: string },
): Promise<EvangelizedPerson> {
  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.firstName !== undefined) payload.first_name = clean(patch.firstName);
  if (patch.lastName !== undefined) payload.last_name = clean(patch.lastName);
  if (patch.phone !== undefined) payload.phone = clean(patch.phone);
  if (patch.email !== undefined) payload.email = clean(patch.email);
  if (patch.generalArea !== undefined) payload.general_area = clean(patch.generalArea);
  if (patch.notes !== undefined) payload.notes = clean(patch.notes);
  if (patch.assignedTo !== undefined) payload.assigned_to = patch.assignedTo;
  if (patch.followUpStatus !== undefined) payload.follow_up_status = patch.followUpStatus;
  const row = throwIfError(
    await db.from<EvangelizedPerson>('evangelized_people').update(payload).eq('church_id', requireChurch(churchId)).eq('id', personId).select().single(),
  );
  return row as EvangelizedPerson;
}

/** Enregistre un NOUVEAU consentement explicite (horodaté). */
export async function giveContactConsent(params: { churchId: string; personId: string; userId: string; channels: ContactChannel[] }): Promise<ContactConsent> {
  const churchId = requireChurch(params.churchId);
  if (!params.channels.length) throw new AppError('Sélectionnez au moins un canal de contact.');
  const viaRpc = await db.rpc<ContactConsent>('grant_person_consent', {
    p_person_id: params.personId,
    p_channels: params.channels,
    p_collection_method: 'oral',
  });
  if (!viaRpc.error && viaRpc.data) return viaRpc.data;
  if (viaRpc.error && !isMissingBackendFeature(viaRpc.error)) throwIfError(viaRpc);
  const consent = throwIfError(
    await db
      .from<ContactConsent>('contact_consents')
      .insert({
        church_id: churchId,
        person_id: params.personId,
        consent_given: true,
        channels_authorized: params.channels,
        consented_at: new Date().toISOString(),
        recorded_by: params.userId,
      })
      .select()
      .single(),
  ) as ContactConsent;
  try {
    await updatePerson(churchId, params.personId, { followUpStatus: 'accepted' });
  } catch {}
  return consent;
}

/**
 * Retrait du consentement : horodaté, motif facultatif.
 * Le déclencheur SQL `trg_consent_revocation` annule les suivis en attente
 * et passe la fiche en « stopped_by_person ». Le client applique aussi ces
 * effets (au mieux) pour un retour immédiat dans l'interface.
 */
export async function revokeContactConsent(params: { churchId: string; personId: string; consentId: string; reason?: string }): Promise<void> {
  const churchId = requireChurch(params.churchId);
  const viaRpc = await db.rpc('revoke_person_consent', { p_person_id: params.personId, p_reason: clean(params.reason) });
  if (!viaRpc.error) return;
  if (!isMissingBackendFeature(viaRpc.error)) throwIfError(viaRpc);
  throwIfError(
    await db
      .from('contact_consents')
      .update({
        consent_given: false,
        revoked_at: new Date().toISOString(),
        revocation_reason: clean(params.reason) ?? 'Demande de la personne',
        channels_authorized: [],
      })
      .eq('church_id', churchId)
      .eq('id', params.consentId),
  );
  await Promise.allSettled([
    db
      .from('follow_ups')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('church_id', churchId)
      .eq('person_id', params.personId)
      .eq('status', 'pending'),
    db.from('evangelized_people').update({ follow_up_status: 'stopped_by_person' }).eq('church_id', churchId).eq('id', params.personId),
  ]);
}

/**
 * Demande de suppression : anonymisation immédiate des données
 * identifiantes et marquage « to_delete » (la suppression définitive est
 * réalisée par un administrateur selon la politique de conservation).
 */
export async function anonymizePerson(params: { churchId: string; personId: string; consents: ContactConsent[] }): Promise<void> {
  const churchId = requireChurch(params.churchId);
  const viaRpc = await db.rpc('anonymize_person', { p_person_id: params.personId });
  if (!viaRpc.error) return;
  if (!isMissingBackendFeature(viaRpc.error)) throwIfError(viaRpc);
  const latest = getLatestConsent(params.consents);
  if (latest && isConsentActive(latest)) {
    await revokeContactConsent({ churchId, personId: params.personId, consentId: latest.id, reason: 'Demande de suppression des données' });
  }
  throwIfError(
    await db
      .from('evangelized_people')
      .update({
        first_name: null,
        last_name: null,
        phone: null,
        email: null,
        notes: null,
        general_area: null,
        assigned_to: null,
        follow_up_status: 'to_delete',
        updated_at: new Date().toISOString(),
      })
      .eq('church_id', churchId)
      .eq('id', params.personId),
  );
}

// ====================================================================
// SUIVIS & ACCOMPAGNEMENT
// ====================================================================
export interface FollowUpWithPerson extends FollowUp {
  person?: EvangelizedPerson;
  assignee?: Profile | null;
}

export async function getFollowUps(
  churchId: string | undefined,
  filters: { assignedTo?: string; status?: 'pending' | 'completed' | 'cancelled' | 'all'; limit?: number } = {},
): Promise<FollowUpWithPerson[]> {
  if (!churchId) return [];
  let query = db.from<FollowUp[]>('follow_ups').select('*').eq('church_id', churchId);
  if (filters.assignedTo) query = query.eq('assigned_to', filters.assignedTo);
  if (filters.status && filters.status !== 'all') query = query.eq('status', filters.status);
  const rows =
    throwIfError(await query.order('scheduled_date', { ascending: filters.status !== 'completed' }).limit(filters.limit ?? 200)) || [];
  const personIds = Array.from(new Set(rows.map((f) => f.person_id)));
  const [peopleRes, profiles] = await Promise.all([
    personIds.length
      ? db.from<EvangelizedPerson[]>('evangelized_people').select('*').eq('church_id', churchId).in('id', personIds)
      : Promise.resolve({ data: [] as EvangelizedPerson[], error: null }),
    getProfilesByIds(rows.map((f) => f.assigned_to)),
  ]);
  const people = new Map(((peopleRes.data as EvangelizedPerson[]) || []).map((p) => [p.id, p]));
  return rows.map((f) => ({ ...f, person: people.get(f.person_id), assignee: f.assigned_to ? profiles.get(f.assigned_to) ?? null : null }));
}

export async function createFollowUp(params: {
  churchId: string;
  personId: string;
  assignedTo: string;
  actionType: FollowUpActionType;
  scheduledDate: string;
  notes?: string;
  consents: ContactConsent[];
  personStatus?: string | null;
}): Promise<FollowUp> {
  const churchId = requireChurch(params.churchId);
  if (!canScheduleFollowUp(params.consents, params.personStatus)) {
    throw new AppError("Aucun consentement actif : il est impossible de planifier un contact avec cette personne.");
  }
  if (!isActionAllowed(params.consents, params.actionType)) {
    throw new AppError("Ce type d'action n'est pas couvert par les canaux de contact acceptés par la personne.");
  }
  const date = new Date(params.scheduledDate);
  if (Number.isNaN(date.getTime())) throw new AppError('Date de suivi invalide.');

  const row = throwIfError(
    await db
      .from<FollowUp>('follow_ups')
      .insert({
        church_id: churchId,
        person_id: params.personId,
        assigned_to: params.assignedTo,
        action_type: params.actionType,
        scheduled_date: date.toISOString(),
        result_notes: clean(params.notes),
        status: 'pending',
      })
      .select()
      .single(),
  ) as FollowUp;
  try {
    await updatePerson(churchId, params.personId, { followUpStatus: 'planned' });
  } catch {}
  return row;
}

export async function completeFollowUp(params: { churchId: string; followUp: FollowUp; resultNotes: string }): Promise<void> {
  const churchId = requireChurch(params.churchId);
  const notes = [params.followUp.result_notes, `Résultat : ${params.resultNotes.trim()}`].filter(Boolean).join('\n');
  throwIfError(
    await db
      .from('follow_ups')
      .update({ status: 'completed', completed_at: new Date().toISOString(), result_notes: notes, updated_at: new Date().toISOString() })
      .eq('church_id', churchId)
      .eq('id', params.followUp.id),
  );
  // Statut de la fiche : réalisé si plus aucun suivi en attente.
  try {
    const pending = await db
      .from('follow_ups')
      .select('id', { count: 'exact', head: true })
      .eq('church_id', churchId)
      .eq('person_id', params.followUp.person_id)
      .eq('status', 'pending');
    await updatePerson(churchId, params.followUp.person_id, { followUpStatus: (pending.count ?? 0) > 0 ? 'planned' : 'done' });
  } catch {}
}

export async function cancelFollowUp(churchId: string, followUpId: string): Promise<void> {
  throwIfError(
    await db
      .from('follow_ups')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('church_id', requireChurch(churchId))
      .eq('id', followUpId),
  );
}

// ====================================================================
// TABLEAU DE BORD (indicateurs calculés sur données réelles)
// ====================================================================
export interface ChurchDashboardStats {
  members: number;
  groups: number;
  campaigns: number;
  completedCampaigns: number;
  upcomingCampaigns: number;
  encounters: number;
  pendingFollowUps: number;
  completedFollowUps: number;
  myPendingFollowUps: number;
  /** Compatibilité ancienne API */
  followUps: number;
  encountersByWeek: Array<{ label: string; count: number }>;
  nextCampaigns: Campaign[];
  myNextFollowUps: FollowUpWithPerson[];
  /** « personal » : compteurs limités au périmètre du membre (RPC serveur). */
  scope?: 'church' | 'personal';
  overdueFollowUps?: number;
  reportsAwaitingReview?: number;
}

async function countRows(table: string, build: (q: QueryBuilder<any>) => QueryBuilder<any>): Promise<number> {
  const res = await build(db.from(table).select('id', { count: 'exact', head: true }));
  if (res.error) throw new AppError(res.error.message, { code: res.error.code, isNetwork: res.error.isNetwork });
  return res.count ?? 0;
}

export async function getChurchDashboardStats(churchId: string | undefined, userId?: string): Promise<ChurchDashboardStats | null> {
  if (!churchId) return null;
  const nowIso = new Date().toISOString();
  const eightWeeksAgo = new Date(Date.now() - 8 * 7 * 86400000).toISOString();

  const [members, groups, campaigns, completedCampaigns, upcomingCampaigns, encounters, pending, completed, myPending, recentPeople, nextCampaigns, myNext] =
    await Promise.all([
      countRows('church_members', (q) => q.eq('church_id', churchId).eq('status', 'active')),
      countRows('evangelism_groups', (q) => q.eq('church_id', churchId).eq('is_active', true)),
      countRows('campaigns', (q) => q.eq('church_id', churchId)),
      countRows('campaigns', (q) => q.eq('church_id', churchId).eq('status', 'completed')),
      countRows('campaigns', (q) => q.eq('church_id', churchId).in('status', ['scheduled', 'in_progress']).gte('start_date', nowIso)),
      countRows('evangelized_people', (q) => q.eq('church_id', churchId)),
      countRows('follow_ups', (q) => q.eq('church_id', churchId).eq('status', 'pending')),
      countRows('follow_ups', (q) => q.eq('church_id', churchId).eq('status', 'completed')),
      userId
        ? countRows('follow_ups', (q) => q.eq('church_id', churchId).eq('status', 'pending').eq('assigned_to', userId))
        : Promise.resolve(0),
      db.from<Array<{ created_at: string }>>('evangelized_people').select('created_at').eq('church_id', churchId).gte('created_at', eightWeeksAgo).limit(1000),
      db
        .from<Campaign[]>('campaigns')
        .select('*')
        .eq('church_id', churchId)
        .in('status', ['scheduled', 'in_progress'])
        .order('start_date', { ascending: true })
        .limit(3),
      userId ? getFollowUps(churchId, { assignedTo: userId, status: 'pending', limit: 5 }) : Promise.resolve([]),
    ]);

  let weeks: Array<{ label: string; count: number }> = bucketByWeek(
    ((recentPeople.data as Array<{ created_at: string }>) || []).map((r) => r.created_at),
    8,
  );

  // Compteurs serveur (périmètre d'autorisation exact) et série temporelle si les RPC existent.
  const [server, timeseries] = await Promise.all([
    db.rpc<any>('get_dashboard_stats', { p_church_id: churchId }),
    db.rpc<Array<{ period_start: string; encounters: number }>>('get_activity_timeseries', { p_church_id: churchId, p_granularity: 'week' }),
  ]);
  if (!timeseries.error && Array.isArray(timeseries.data) && timeseries.data.length) {
    weeks = timeseries.data.slice(-8).map((row) => {
      const d = new Date(row.period_start);
      return { label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`, count: Number(row.encounters) || 0 };
    });
  }
  if (!server.error && server.data) {
    const d = server.data;
    const num = (v: unknown, fb: number) => (v != null && !Number.isNaN(Number(v)) ? Number(v) : fb);
    return {
      members: num(d.active_members, members),
      groups: num(d.active_groups, groups),
      campaigns: num(d.campaigns_total, campaigns),
      completedCampaigns: num(d.outings_completed, completedCampaigns),
      upcomingCampaigns: num(d.upcoming_activities, upcomingCampaigns),
      encounters: num(d.encounters, encounters),
      pendingFollowUps: num(d.follow_ups_pending, pending),
      completedFollowUps: num(d.follow_ups_done, completed),
      myPendingFollowUps: myPending,
      followUps: num(d.follow_ups_pending, pending) + num(d.follow_ups_done, completed),
      encountersByWeek: weeks,
      nextCampaigns: (nextCampaigns.data as Campaign[]) || [],
      myNextFollowUps: myNext,
      scope: d.scope === 'personal' ? 'personal' : 'church',
      overdueFollowUps: num(d.follow_ups_overdue, 0),
      reportsAwaitingReview: num(d.reports_awaiting_review, 0),
    };
  }

  return {
    members,
    groups,
    campaigns,
    completedCampaigns,
    upcomingCampaigns,
    encounters,
    pendingFollowUps: pending,
    completedFollowUps: completed,
    myPendingFollowUps: myPending,
    followUps: pending + completed,
    encountersByWeek: weeks.map(({ label, count }) => ({ label, count })),
    scope: 'church',
    nextCampaigns: (nextCampaigns.data as Campaign[]) || [],
    myNextFollowUps: myNext,
  };
}

// ====================================================================
// BIBLE : FAVORIS & VERSETS PARTAGÉS
// ====================================================================
export async function getBibleFavorites(userId: string | undefined): Promise<BibleFavorite[]> {
  if (!userId) return [];
  return (
    throwIfError(
      await db.from<BibleFavorite[]>('bible_favorites').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    ) || []
  );
}

export async function addBibleFavorite(params: { userId: string; book: string; chapter: number; verse: number; text: string; note?: string }): Promise<void> {
  throwIfError(
    await db
      .from('bible_favorites')
      .upsert(
        {
          user_id: params.userId,
          book: params.book,
          chapter: params.chapter,
          verse: params.verse,
          verse_text: params.text,
          translation: 'LSG1910',
          personal_note: clean(params.note),
        },
        { onConflict: 'user_id,book,chapter,verse,translation' },
      ),
  );
}

export async function removeBibleFavorite(userId: string, favoriteId: string): Promise<void> {
  throwIfError(await db.from('bible_favorites').delete().eq('user_id', userId).eq('id', favoriteId));
}

export async function shareVerseInChurch(params: {
  churchId: string;
  userId: string;
  book: string;
  chapter: number;
  verse: number;
  text: string;
  theme?: string;
}): Promise<void> {
  throwIfError(
    await db.from('shared_verses').insert({
      church_id: requireChurch(params.churchId),
      user_id: params.userId,
      book: params.book,
      chapter: params.chapter,
      verse: params.verse,
      verse_text: params.text,
      theme: clean(params.theme),
    }),
  );
}

export async function getSharedVerses(churchId: string | undefined): Promise<Array<SharedVerse & { author?: Profile | null }>> {
  if (!churchId) return [];
  const rows =
    throwIfError(
      await db.from<SharedVerse[]>('shared_verses').select('*').eq('church_id', churchId).order('created_at', { ascending: false }).limit(20),
    ) || [];
  const authors = await getProfilesByIds(rows.map((r) => r.user_id));
  return rows.map((r) => ({ ...r, author: authors.get(r.user_id) ?? null }));
}
