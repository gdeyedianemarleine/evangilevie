// ====================================================================
// ÉVANGILE CONNECT — TYPES ALIGNÉS SUR supabase/migrations/*.sql
// (le SQL fait foi : toute évolution du schéma doit être reportée ici)
// ====================================================================

export type MemberRole = 'super_admin' | 'admin' | 'group_leader' | 'member';
export type MemberStatus = 'active' | 'suspended' | 'pending';

export type ChurchPlan =
  | 'decouverte'
  | 'essentielle'
  | 'premium'
  | 'media'
  | 'reseau'
  | 'sur_mesure'
  | 'custom'
  | 'eglise'
  | 'organisation';

export type ChurchJoinPolicy = 'invitation' | 'approval' | 'open';

export interface ChurchBrandingSettings {
  display_name?: string | null;
  primary_color?: string | null;
  secondary_color?: string | null;
  accent_color?: string | null;
  cover_url?: string | null;
  welcome_message?: string | null;
  service_times?: string | null;
  join_policy?: ChurchJoinPolicy | null;
  social_links?: {
    facebook?: string | null;
    youtube?: string | null;
    whatsapp?: string | null;
    website?: string | null;
  } | null;
}

export interface Church {
  directory_listed?: boolean;
  id: string;
  name: string;
  slug?: string | null;
  logo_url?: string | null;
  city?: string | null;
  country?: string | null;
  contact_email?: string | null;
  phone?: string | null;
  description?: string | null;
  denomination?: string | null;
  address?: string | null;
  created_by?: string | null;
  plan: ChurchPlan | string;
  is_active: boolean;
  settings?: {
    branding?: ChurchBrandingSettings;
    [key: string]: unknown;
  } | null;
  created_at: string;
  updated_at?: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name?: string | null;
  phone?: string | null;
  avatar_url?: string | null;
  created_at?: string;
}

export interface ChurchMember {
  denied_permissions?: string[];
  id: string;
  church_id: string;
  user_id: string;
  role: MemberRole;
  status: MemberStatus;
  created_at: string;
  updated_at?: string;
  profile?: Profile | null;
}

export interface Membership extends ChurchMember {
  church: Church | null;
}

export interface ChurchInvitation {
  id: string;
  church_id: string;
  email: string;
  role: 'admin' | 'group_leader' | 'member';
  token: string;
  created_by?: string | null;
  expires_at: string;
  accepted_at?: string | null;
  created_at: string;
}

export interface EvangelismGroup {
  id: string;
  church_id: string;
  name: string;
  description?: string | null;
  leader_id?: string | null;
  target_area?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export type CampaignStatus = 'draft' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';

export interface Campaign {
  id: string;
  church_id: string;
  title: string;
  description?: string | null;
  activity_type?: string | null;
  start_date: string;
  end_date?: string | null;
  location?: string | null;
  leader_id?: string | null;
  status: CampaignStatus;
  target_goals?: Record<string, unknown> | null;
  created_at: string;
  updated_at?: string;
}

export type FollowUpStatus =
  | 'none'
  | 'accepted'
  | 'to_plan'
  | 'planned'
  | 'done'
  | 'pending'
  | 'stopped_by_person'
  | 'to_delete';

export type FollowUpActionType = 'call' | 'message' | 'visit' | 'prayer' | 'bible_study';
export type FollowUpState = 'pending' | 'completed' | 'cancelled';

export interface ContactConsent {
  id: string;
  church_id: string;
  person_id: string;
  consent_given: boolean;
  channels_authorized: string[] | null;
  consented_at?: string | null;
  revoked_at?: string | null;
  revocation_reason?: string | null;
  recorded_by?: string | null;
  created_at: string;
}

export interface EvangelizedPerson {
  id: string;
  church_id: string;
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
  email?: string | null;
  general_area?: string | null;
  campaign_id?: string | null;
  group_id?: string | null;
  recorded_by: string;
  assigned_to?: string | null;
  follow_up_status: FollowUpStatus;
  notes?: string | null;
  encountered_at?: string | null;
  anonymized_at?: string | null;
  created_at: string;
  updated_at?: string;
  contact_consents?: ContactConsent[];
}

export interface FollowUp {
  id: string;
  church_id: string;
  person_id: string;
  assigned_to?: string | null;
  scheduled_date: string;
  action_type: FollowUpActionType;
  status: FollowUpState;
  result_notes?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface CampaignReport {
  id: string;
  church_id: string;
  campaign_id: string;
  group_id?: string | null;
  submitted_by: string;
  report_date: string;
  participants_count: number;
  encounters_count: number;
  summary: string;
  challenges?: string | null;
  needs_for_next?: string | null;
  status: 'draft' | 'submitted' | 'approved' | 'rejected' | 'returned' | 'archived';
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  review_comment?: string | null;
  created_at: string;
}

export interface AuditLog {
  id: string;
  church_id?: string | null;
  user_id?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  metadata?: Record<string, unknown> | null;
  ip_address?: string | null;
  created_at: string;
}

export interface MediaCategory {
  id: string;
  church_id?: string | null;
  name: string;
  slug: string;
  icon?: string | null;
  description?: string | null;
  created_at: string;
}

export interface MediaSeries {
  id: string;
  church_id: string;
  category_id?: string | null;
  title: string;
  description?: string | null;
  cover_url?: string | null;
  speaker_name?: string | null;
  episodes_count: number;
  is_published: boolean;
  created_at: string;
}

export interface MediaItem {
  id: string;
  church_id: string;
  series_id?: string | null;
  category_id?: string | null;
  title: string;
  description?: string | null;
  type: 'audio' | 'video';
  media_url: string;
  thumbnail_url?: string | null;
  duration_seconds: number;
  speaker_name?: string | null;
  is_download_allowed: boolean;
  view_count: number;
  is_published: boolean;
  /** 'public' : diffusé dans le fil public de tous les utilisateurs */
  visibility?: 'church' | 'public';
  created_at: string;
}

export interface LiveStream {
  id: string;
  church_id: string;
  title: string;
  description?: string | null;
  stream_url?: string | null;
  preview_image_url?: string | null;
  scheduled_start: string;
  scheduled_end?: string | null;
  status: 'upcoming' | 'live' | 'ended';
  stream_key?: string | null;
  viewer_count?: number;
  is_chat_enabled: boolean;
  created_at: string;
}

export interface LiveChatMessage {
  id: string;
  church_id: string;
  stream_id: string;
  user_id?: string | null;
  user_name: string;
  message: string;
  is_moderated: boolean;
  is_hidden: boolean;
  created_at: string;
}

export * from './saas';
