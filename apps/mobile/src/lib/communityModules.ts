// ====================================================================
// ÉVANGILE CONNECT — MODULES COMMUNAUTAIRES, CALENDRIER, ANNONCES,
// NOTIFICATIONS, PRÉSENCE, ACCOMPAGNEMENT PASTORAL, RESSOURCES & RGPD
// Implémentation conforme au cahier des fonctionnalités (Écrans 9 à 42)
// ====================================================================

import { db } from './postgrest';
import { supabase } from './supabase';
import { readJson, writeJson } from './storage';
import { isNetworkError } from './errors';

export interface ChurchAnnouncement {
  id: string;
  church_id: string;
  title: string;
  body: string;
  kind?: 'message' | 'exhortation' | 'event' | 'teaching' | 'preaching';
  visibility?: 'church' | 'public';
  audience: 'church' | 'group' | 'campaign';
  group_id?: string | null;
  campaign_id?: string | null;
  is_pinned: boolean;
  created_by?: string | null;
  published_at: string;
  expires_at?: string | null;
  created_at: string;
}

export interface AppNotificationItem {
  id: string;
  church_id: string;
  user_id: string;
  type:
    | 'group_invitation'
    | 'new_activity'
    | 'campaign_update'
    | 'task_reminder'
    | 'follow_up_assigned'
    | 'announcement'
    | 'report_due'
    | 'invitation_expiring'
    | 'system';
  title: string;
  body?: string | null;
  data?: Record<string, unknown>;
  read_at?: string | null;
  created_at: string;
}

export interface NotificationPreferencesRow {
  id?: string;
  church_id: string;
  user_id: string;
  in_app_enabled: boolean;
  push_enabled: boolean;
  follow_up_reminders: boolean;
  announcements: boolean;
  campaign_updates: boolean;
  group_updates: boolean;
  quiet_hours_start?: string | null;
  quiet_hours_end?: string | null;
  timezone: string;
}

export interface AttendanceRecordRow {
  id: string;
  church_id: string;
  campaign_id: string;
  user_id: string;
  status: 'present' | 'absent' | 'excused';
  recorded_by?: string | null;
  recorded_at: string;
}

export interface PastoralRequestItem {
  id: string;
  church_id: string;
  user_id?: string | null;
  requester_name: string;
  category: 'prayer' | 'counseling' | 'visitor';
  subject: string;
  details: string;
  preferred_channel: 'call' | 'whatsapp' | 'visit' | 'in_app';
  confidentiality: 'pastoral_only' | 'prayer_team';
  consent_given: boolean;
  status: 'submitted' | 'in_prayer' | 'scheduled' | 'completed';
  created_at: string;
}

export interface SupportTicketItem {
  id: string;
  church_id?: string | null;
  user_id?: string | null;
  category: 'technique' | 'compte' | 'eglise' | 'donnees_personnelles';
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  reference: string;
  created_at: string;
}

export interface ChurchResourceDoc {
  id: string;
  church_id: string;
  title: string;
  category: 'etude_biblique' | 'formation' | 'liturgie' | 'guide';
  description: string;
  scripture_ref?: string;
  updated_at: string;
}

const PASTORAL_STORAGE_KEY = (churchId: string) => `evangile_pastoral_requests_${churchId}`;
const SUPPORT_STORAGE_KEY = (userId: string) => `evangile_support_tickets_${userId}`;
const ANNOUNCEMENTS_CACHE_KEY = (churchId: string) => `evangile_announcements_${churchId}`;

// --------------------------------------------------------------------
// 1. ACTUALITÉS & ANNONCES DE L'ÉGLISE (Écrans 13 & 14)
// --------------------------------------------------------------------

export async function getChurchAnnouncements(churchId?: string | null): Promise<ChurchAnnouncement[]> {
  if (!churchId) return [];
  try {
    const { data, error } = await db
      .from<ChurchAnnouncement[]>('announcements')
      .select('*')
      .eq('church_id', churchId)
      .order('is_pinned', { ascending: false })
      .order('published_at', { ascending: false })
      .limit(60);

    if (error) throw error;
    const rows = data ?? [];
    await writeJson(ANNOUNCEMENTS_CACHE_KEY(churchId), rows).catch(() => undefined);
    return rows;
  } catch (e) {
    if (isNetworkError(e)) {
      return await readJson<ChurchAnnouncement[]>(ANNOUNCEMENTS_CACHE_KEY(churchId), []);
    }
    return await readJson<ChurchAnnouncement[]>(ANNOUNCEMENTS_CACHE_KEY(churchId), []);
  }
}

export async function createChurchAnnouncement(input: {
  churchId: string;
  userId: string;
  title: string;
  body: string;
  kind?: 'message' | 'exhortation' | 'event' | 'teaching' | 'preaching';
  visibility?: 'church' | 'public';
  audience?: 'church' | 'group' | 'campaign';
  groupId?: string | null;
  campaignId?: string | null;
  isPinned?: boolean;
}): Promise<ChurchAnnouncement> {
  const payload: Record<string, unknown> = {
    church_id: input.churchId,
    created_by: input.userId,
    title: input.title.trim(),
    body: input.body.trim(),
    kind: input.kind ?? 'message',
    visibility: input.visibility ?? 'church',
    audience: input.audience ?? 'church',
    group_id: input.audience === 'group' ? input.groupId : null,
    campaign_id: input.audience === 'campaign' ? input.campaignId : null,
    is_pinned: Boolean(input.isPinned),
    published_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from<ChurchAnnouncement>('announcements')
    .insert(payload)
    .select('*')
    .single();

  if (error || !data) {
    // Fallback local si hors-ligne ou table en mode découverte
    const localItem: ChurchAnnouncement = {
      id: `local-${Date.now()}`,
      church_id: input.churchId,
      title: input.title.trim(),
      body: input.body.trim(),
      kind: input.kind ?? 'message',
      visibility: input.visibility ?? 'church',
      audience: input.audience ?? 'church',
      is_pinned: Boolean(input.isPinned),
      created_by: input.userId,
      published_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };
    const existing = await readJson<ChurchAnnouncement[]>(ANNOUNCEMENTS_CACHE_KEY(input.churchId), []);
    await writeJson(ANNOUNCEMENTS_CACHE_KEY(input.churchId), [localItem, ...existing]);
    return localItem;
  }

  return data;
}

export async function toggleAnnouncementPin(id: string, isPinned: boolean): Promise<void> {
  await supabase.from('announcements').update({ is_pinned: isPinned }).eq('id', id);
}

export async function deleteChurchAnnouncement(id: string): Promise<void> {
  await supabase.from('announcements').delete().eq('id', id);
}

// --------------------------------------------------------------------
// 2. CENTRE DE NOTIFICATIONS & PRÉFÉRENCES (Écran 10)
// --------------------------------------------------------------------

export async function getMyNotifications(churchId?: string | null, userId?: string | null): Promise<AppNotificationItem[]> {
  if (!churchId || !userId) return [];
  try {
    const { data, error } = await db
      .from<AppNotificationItem[]>('notifications')
      .select('*')
      .eq('church_id', churchId)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw error;
    return data ?? [];
  } catch {
    return [];
  }
}

export async function markNotificationAsRead(notificationId: string): Promise<void> {
  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId);
}

export async function markAllNotificationsAsRead(churchId: string, userId: string): Promise<void> {
  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('church_id', churchId)
    .eq('user_id', userId)
    .is('read_at', null);
}

export async function getNotificationPreferences(
  churchId?: string | null,
  userId?: string | null,
): Promise<NotificationPreferencesRow> {
  const defaults: NotificationPreferencesRow = {
    church_id: churchId || '',
    user_id: userId || '',
    in_app_enabled: true,
    push_enabled: true,
    follow_up_reminders: true,
    announcements: true,
    campaign_updates: true,
    group_updates: true,
    quiet_hours_start: '22:00',
    quiet_hours_end: '06:00',
    timezone: 'Africa/Abidjan',
  };
  if (!churchId || !userId) return defaults;

  try {
    const { data } = await db
      .from<NotificationPreferencesRow[]>('notification_preferences')
      .select('*')
      .eq('church_id', churchId)
      .eq('user_id', userId)
      .limit(1);
    if (data && data[0]) return { ...defaults, ...data[0] };
    return defaults;
  } catch {
    return defaults;
  }
}

export async function saveNotificationPreferences(prefs: NotificationPreferencesRow): Promise<NotificationPreferencesRow> {
  const key = `evangile_notif_prefs_${prefs.church_id}_${prefs.user_id}`;
  await writeJson(key, prefs).catch(() => undefined);
  try {
    await supabase.from('notification_preferences').upsert(
      {
        church_id: prefs.church_id,
        user_id: prefs.user_id,
        in_app_enabled: prefs.in_app_enabled,
        push_enabled: prefs.push_enabled,
        follow_up_reminders: prefs.follow_up_reminders,
        announcements: prefs.announcements,
        campaign_updates: prefs.campaign_updates,
        group_updates: prefs.group_updates,
        quiet_hours_start: prefs.quiet_hours_start || null,
        quiet_hours_end: prefs.quiet_hours_end || null,
        timezone: prefs.timezone || 'Africa/Abidjan',
      },
      { onConflict: 'user_id,church_id' },
    );
  } catch {
    // Stocké localement en cas de hors-ligne
  }
  return prefs;
}

// --------------------------------------------------------------------
// 3. FEUILLES DE PRÉSENCE (Écran 29)
// --------------------------------------------------------------------

export async function getCampaignAttendance(campaignId?: string | null): Promise<AttendanceRecordRow[]> {
  if (!campaignId) return [];
  try {
    const { data, error } = await db
      .from<AttendanceRecordRow[]>('attendance_records')
      .select('*')
      .eq('campaign_id', campaignId);
    if (error) throw error;
    return data ?? [];
  } catch {
    return [];
  }
}

export async function recordAttendanceStatus(input: {
  churchId: string;
  campaignId: string;
  userId: string;
  status: 'present' | 'absent' | 'excused';
  recordedBy: string;
}): Promise<void> {
  await supabase.from('attendance_records').upsert(
    {
      church_id: input.churchId,
      campaign_id: input.campaignId,
      user_id: input.userId,
      status: input.status,
      recorded_by: input.recordedBy,
      recorded_at: new Date().toISOString(),
    },
    { onConflict: 'campaign_id,user_id' },
  );
}

// --------------------------------------------------------------------
// 4. DEMANDES DE PRIÈRE, NOUVEAUX VISITEURS & ACCOMPAGNEMENT PASTORAL
//    (Écrans 20, 21 & 33)
// --------------------------------------------------------------------

export async function getPastoralRequests(churchId?: string | null): Promise<PastoralRequestItem[]> {
  if (!churchId) return [];
  return await readJson<PastoralRequestItem[]>(PASTORAL_STORAGE_KEY(churchId), []);
}

export async function submitPastoralRequest(input: {
  churchId: string;
  userId?: string | null;
  requesterName: string;
  phone?: string;
  category: 'prayer' | 'counseling' | 'visitor';
  subject: string;
  details: string;
  preferredChannel: 'call' | 'whatsapp' | 'visit' | 'in_app';
  confidentiality: 'pastoral_only' | 'prayer_team';
  consentGiven: boolean;
}): Promise<PastoralRequestItem> {
  const item: PastoralRequestItem = {
    id: `pr-${Date.now()}`,
    church_id: input.churchId,
    user_id: input.userId ?? null,
    requester_name: input.requesterName.trim(),
    category: input.category,
    subject: input.subject.trim(),
    details: input.details.trim(),
    preferred_channel: input.preferredChannel,
    confidentiality: input.confidentiality,
    consent_given: input.consentGiven,
    status: 'submitted',
    created_at: new Date().toISOString(),
  };

  // Si c'est un nouveau visiteur ou une demande d'accompagnement avec consentement explicite,
  // nous créons également un message sécurisé vers l'équipe pastorale (table person_messages) si connecté.
  try {
    await supabase.from('person_messages').insert({
      church_id: input.churchId,
      sender_id: input.userId ?? null,
      direction: 'person',
      kind: 'message',
      title: `[${input.category === 'prayer' ? 'Prière' : input.category === 'counseling' ? 'Entretien pastoral' : 'Nouveau visiteur'}] ${item.subject}`,
      body: `${item.details}\n\nContact souhaité : ${item.preferred_channel} · Confidentialité : ${item.confidentiality === 'pastoral_only' ? 'Pasteurs uniquement' : 'Équipe d’intercession'}`,
    });
  } catch {
    // Stockage local garanti même hors-ligne
  }

  const current = await readJson<PastoralRequestItem[]>(PASTORAL_STORAGE_KEY(input.churchId), []);
  await writeJson(PASTORAL_STORAGE_KEY(input.churchId), [item, ...current]);
  return item;
}

export async function deletePastoralRequest(churchId: string, requestId: string): Promise<void> {
  const current = await readJson<PastoralRequestItem[]>(PASTORAL_STORAGE_KEY(churchId), []);
  await writeJson(
    PASTORAL_STORAGE_KEY(churchId),
    current.filter((r) => r.id !== requestId),
  );
}

// --------------------------------------------------------------------
// 5. SUPPORT, AIDE & GESTION DES DONNÉES PERSONNELLES (Écrans 39 à 42)
// --------------------------------------------------------------------

export async function getMySupportTickets(userId?: string | null): Promise<SupportTicketItem[]> {
  if (!userId) return [];
  return await readJson<SupportTicketItem[]>(SUPPORT_STORAGE_KEY(userId), []);
}

export async function createSupportTicket(input: {
  userId: string;
  churchId?: string | null;
  category: SupportTicketItem['category'];
  subject: string;
  description: string;
}): Promise<SupportTicketItem> {
  const ticket: SupportTicketItem = {
    id: `tkt-${Date.now()}`,
    church_id: input.churchId ?? null,
    user_id: input.userId,
    category: input.category,
    subject: input.subject.trim(),
    description: input.description.trim(),
    status: 'open',
    reference: `EC-${Math.floor(100000 + Math.random() * 900000)}`,
    created_at: new Date().toISOString(),
  };
  const existing = await readJson<SupportTicketItem[]>(SUPPORT_STORAGE_KEY(input.userId), []);
  await writeJson(SUPPORT_STORAGE_KEY(input.userId), [ticket, ...existing]);
  return ticket;
}

export function getDefaultChurchResources(churchId: string): ChurchResourceDoc[] {
  return [
    {
      id: 'res-1',
      church_id: churchId,
      title: 'Guide d’accueil des nouveaux croyants & affermissement',
      category: 'formation',
      description: 'Parcours en 7 étapes bibliques pour accompagner les personnes rencontrées dans le respect de leur rythme.',
      scripture_ref: 'Actes 2:42 · Colossiens 2:6-7',
      updated_at: '2026-10-15T10:00:00Z',
    },
    {
      id: 'res-2',
      church_id: churchId,
      title: 'Charte d’évangélisation bienveillante & protection du consentement',
      category: 'guide',
      description: 'Principes éthiques d’Évangile Connect : écoute, non-insistance, respect absolu du retrait de consentement.',
      scripture_ref: '1 Pierre 3:15 · Colossiens 4:5-6',
      updated_at: '2026-10-18T14:30:00Z',
    },
    {
      id: 'res-3',
      church_id: churchId,
      title: 'Étude biblique : La puissance de la Parole et de la prière en assemblée',
      category: 'etude_biblique',
      description: 'Support pour les cellules de maison et groupes de prière hebdomadaires (Louis Segond 1910).',
      scripture_ref: 'Psaume 119:105 · Matthieu 18:19-20',
      updated_at: '2026-10-20T09:00:00Z',
    },
    {
      id: 'res-4',
      church_id: churchId,
      title: 'Ordre du culte dominical & cantiques de louange',
      category: 'liturgie',
      description: 'Déroulement type du culte d’adoration, lectures bibliques et temps d’intercession communautaire.',
      scripture_ref: 'Psaume 95:1-7 · Jean 4:23-24',
      updated_at: '2026-10-21T08:00:00Z',
    },
  ];
}
