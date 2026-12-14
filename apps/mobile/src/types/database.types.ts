// ====================================================================
// TYPES TYPESCRIPT — BASE DE DONNÉES ÉVANGILE CONNECT
// ====================================================================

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
export type MemberRole = 'super_admin' | 'admin' | 'group_leader' | 'member';
export type MemberStatus = 'active' | 'suspended' | 'pending';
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
  id: string;
  name: string;
  slug?: string | null;
  logo_url?: string | null;
  city?: string | null;
  country: string;
  contact_email?: string | null;
  email?: string | null;
  phone?: string | null;
  description?: string | null;
  denomination?: string | null;
  address?: string | null;
  created_by?: string | null;
  plan: ChurchPlan;
  is_active: boolean;
  settings?: {
    branding?: ChurchBrandingSettings;
    [key: string]: unknown;
  } | null;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name?: string | null;
  phone?: string | null;
  avatar_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChurchMember {
  denied_permissions?: string[];
  id: string;
  church_id: string;
  user_id: string;
  role: MemberRole;
  status: MemberStatus;
  created_at: string;
  church?: Church;
  profile?: Profile;
}

export interface EvangelismGroup {
  id: string;
  church_id: string;
  name: string;
  description?: string | null;
  leader_id?: string | null;
  target_area?: string | null;
  is_active: boolean;
  settings?: {
    branding?: ChurchBrandingSettings;
    [key: string]: unknown;
  } | null;
  created_at: string;
  updated_at?: string;
  leader?: Profile;
}

export interface GroupMember {
  id: string;
  group_id: string;
  church_id: string;
  user_id: string;
  role_in_group?: string | null;
  joined_at: string;
  profile?: Profile | null;
}

export interface CampaignParticipant {
  id: string;
  campaign_id: string;
  church_id: string;
  user_id: string;
  attended: boolean | null;
  created_at: string;
  profile?: Profile | null;
}

export interface SharedVerse {
  id: string;
  church_id: string;
  user_id: string;
  book: string;
  chapter: number;
  verse: number;
  verse_text: string;
  theme?: string | null;
  created_at: string;
}

export interface UserMediaFavorite {
  id: string;
  user_id: string;
  media_id: string;
  created_at: string;
}

export type CampaignStatus = 'draft' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';

export interface Campaign {
  id: string;
  church_id: string;
  title: string;
  description?: string | null;
  activity_type: string;
  start_date: string;
  end_date?: string | null;
  location?: string | null;
  leader_id?: string | null;
  status: CampaignStatus;
  target_goals?: Record<string, any> | null;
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
  created_at: string;
  updated_at: string;
  consents?: ContactConsent[];
  /** Champs de la vue people_directory (si disponible) */
  consent_active?: boolean | null;
  account_linked?: boolean;
  channels_authorized?: string[] | null;
  next_follow_up_at?: string | null;
  anonymized_at?: string | null;
  /** Compte Évangile Connect relié à la fiche (par la personne elle-même) */
  linked_user_id?: string | null;
  linked_at?: string | null;
}

export interface ContactConsent {
  id: string;
  church_id: string;
  person_id: string;
  consent_given: boolean;
  channels_authorized: string[];
  consented_at?: string | null;
  revoked_at?: string | null;
  revocation_reason?: string | null;
  recorded_by?: string | null;
  created_at: string;
}

export type FollowUpActionType = 'call' | 'message' | 'visit' | 'prayer' | 'bible_study';
export type FollowUpState = 'pending' | 'completed' | 'cancelled';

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
  person?: EvangelizedPerson;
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
  review_comment?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface BibleFavorite {
  id: string;
  user_id: string;
  book: string;
  chapter: number;
  verse: number;
  verse_text: string;
  translation: string;
  personal_note?: string | null;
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
  category?: MediaCategory | null;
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
  visibility?: ContentVisibility;
  created_at: string;
  series?: MediaSeries | null;
  category?: MediaCategory | null;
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

export interface UserMediaProgress {
  id: string;
  user_id: string;
  media_id: string;
  position_seconds: number;
  completed: boolean;
  last_played_at: string;
  media?: MediaItem | null;
}


// ====================================================================
// CONTENUS PUBLICS & ESPACE DES PERSONNES RENCONTRÉES
// ====================================================================

/** 'church' : membres de l'église uniquement ; 'public' : tous les utilisateurs */
export type ContentVisibility = 'church' | 'public';

export type PublicFeedKind = 'message' | 'teaching' | 'preaching' | 'exhortation' | 'event';

/** Élément du fil public (RPC get_public_feed) */
export interface PublicFeedItem {
  id: string;
  source: 'announcement' | 'media';
  kind: PublicFeedKind;
  title: string;
  body?: string | null;
  media_type?: 'audio' | 'video' | null;
  media_url?: string | null;
  thumbnail_url?: string | null;
  duration_seconds?: number | null;
  speaker_name?: string | null;
  church_id: string;
  church_name: string;
  church_city?: string | null;
  published_at: string;
}

/** Église qui accompagne l'utilisateur (RPC get_my_church_follow_ups) */
export interface ChurchFollowUpLink {
  person_id: string;
  church_id: string;
  church_name: string;
  church_city?: string | null;
  church_logo_url?: string | null;
  first_name?: string | null;
  linked_at?: string | null;
  consent_active: boolean;
  unread_count: number;
}

export type PersonMessageKind = 'message' | 'exhortation' | 'verse' | 'teaching';

export interface PersonMessage {
  id: string;
  church_id: string;
  /** null : diffusion à toutes les personnes rencontrées joignables */
  person_id?: string | null;
  sender_id?: string | null;
  direction: 'church' | 'person';
  kind: PersonMessageKind;
  title?: string | null;
  body: string;
  verse_reference?: string | null;
  media_id?: string | null;
  read_at?: string | null;
  created_at: string;
}
