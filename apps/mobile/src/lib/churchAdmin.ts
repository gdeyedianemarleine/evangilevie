// ====================================================================
// ÉVANGILE CONNECT — SERVICE D'ADMINISTRATION DE L'ÉGLISE
// Opérations réservées aux administrateurs (droits appliqués par RLS
// côté PostgreSQL : les membres ne peuvent pas exécuter ces requêtes).
// ====================================================================

import { db as supabase, throwIfError } from './postgrest';
import { Church, ChurchMember } from '../types/database.types';
import { ChurchRole, DEFAULT_CHURCH_ROLE } from './permissions';
import { AppError } from './errors';
import { generateInviteCode, uuidv4 } from './uuid';
import { api } from './api';

export interface ChurchUpdatePayload {
  name?: string;
  slug?: string;
  city?: string;
  country?: string;
  contact_email?: string | null;
  phone?: string | null;
  logo_url?: string | null;
  is_active?: boolean;
  description?: string | null;
  denomination?: string | null;
  settings?: Record<string, unknown> | null;
  address?: string | null;
}

/** Met à jour l'identité et les contacts de l'église (admin uniquement). */
export async function updateChurch(
  churchId: string,
  payload: ChurchUpdatePayload,
): Promise<Church> {
  const clean: Record<string, unknown> = {};

  if (payload.name !== undefined) clean.name = payload.name.trim();
  if (payload.slug !== undefined) clean.slug = payload.slug.trim();
  if (payload.city !== undefined) clean.city = payload.city.trim();
  if (payload.country !== undefined) clean.country = payload.country.trim();
  if (payload.contact_email !== undefined) {
    clean.contact_email = payload.contact_email?.trim() || null;
  }
  if (payload.phone !== undefined) clean.phone = payload.phone?.trim() || null;
  if (payload.logo_url !== undefined) clean.logo_url = payload.logo_url?.trim() || null;
  // `is_active` et `plan` sont immuables côté client (géré par la plateforme).
  if (payload.description !== undefined) clean.description = payload.description?.trim() || null;
  if (payload.denomination !== undefined) {
    clean.denomination = payload.denomination?.trim() || null;
  }
  if (payload.address !== undefined) clean.address = payload.address?.trim() || null;
  if (payload.settings !== undefined) clean.settings = payload.settings;

  if (Object.keys(clean).length === 0) {
    throw new Error('Aucune modification à enregistrer.');
  }

  const { data, error } = await supabase
    .from('churches')
    .update(clean)
    .eq('id', churchId)
    .select()
    .single();

  if (error) throw error;
  if (!data) throw new Error("Impossible de mettre à jour l'église.");

  return data as Church;
}

/** Liste les membres de l'église avec leur profil (admin uniquement). */
export async function getChurchMembers(churchId: string): Promise<ChurchMember[]> {
  const { data: memberRows, error } = await supabase
    .from('church_members')
    .select('*')
    .eq('church_id', churchId)
    .order('created_at', { ascending: true });

  if (error) throw error;

  const members = (memberRows || []) as Array<Record<string, any>>;
  if (!members.length) return [];

  const userIds = members.map((m) => m.user_id).filter(Boolean);
  const { data: profileRows } = await supabase
    .from('profiles')
    .select('*')
    .in('id', userIds);

  const profilesById = new Map<string, any>(
    ((profileRows || []) as Array<Record<string, any>>).map((p) => [p.id, p]),
  );

  return members.map((m) => ({
    id: m.id,
    church_id: m.church_id,
    user_id: m.user_id,
    role: m.role,
    denied_permissions: m.denied_permissions,
    status: m.status,
    created_at: m.created_at,
    profile: profilesById.get(m.user_id) ?? null,
  })) as unknown as ChurchMember[];
}

export async function updateMemberRights(member: ChurchMember, denied: string[]): Promise<void> {
  if (!member.denied_permissions || member.role === 'super_admin' || member.status !== 'active') {
    throw new AppError('Modification des droits indisponible.');
  }
  const result = await supabase.from('church_members').update({ denied_permissions: denied })
    .eq('church_id', member.church_id).eq('id', member.id).eq('role', member.role).eq('status', 'active')
    .eq('denied_permissions', `{${member.denied_permissions.join(',')}}`).select('id').maybeSingle();
  if (!throwIfError(result)) throw new AppError('Accès refusé ou adhésion modifiée. Actualisez la liste des membres.');
}

/** Change le rôle d'un membre (admin uniquement). */
export async function updateMemberRole(
  churchId: string,
  userId: string,
  role: ChurchRole,
): Promise<void> {
  const { error } = await supabase
    .from('church_members')
    .update({ role })
    .eq('church_id', churchId)
    .eq('user_id', userId).neq('role', 'super_admin').select('id').single();

  if (error) throw error;
}

/** Active (approuve) une adhésion en attente (admin uniquement). */
export async function approveMember(churchId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('church_members')
    .update({ status: 'active' }).eq('status', 'pending')
    .eq('church_id', churchId)
    .eq('user_id', userId).neq('role', 'super_admin').select('id').single();

  if (error) throw error;
}

/** Retire un membre de l'église (admin uniquement). */
export async function removeMember(churchId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('church_members')
    .delete()
    .eq('church_id', churchId)
    .eq('user_id', userId).neq('role', 'super_admin').select('id').single();

  if (error) throw error;
}

export interface ChurchInvitation {
  id: string;
  church_id: string;
  email: string;
  role: ChurchRole;
  token: string;
  expires_at: string;
  accepted_at?: string | null;
  created_at: string;
}

/**
 * Crée une invitation sécurisée, expirable (7 jours) et à usage unique.
 * Retourne le code à transmettre au futur membre (admin uniquement).
 */
export async function inviteMember(
  churchId: string,
  email: string,
  role: ChurchRole = DEFAULT_CHURCH_ROLE,
  createdBy?: string,
): Promise<{ token: string; expiresAt: string }> {
  if (role === 'super_admin') throw new AppError("Ce rôle ne peut pas être attribué par invitation.");
  const token = generateInviteCode(10);
  const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

  throwIfError(
    await supabase.from('church_invitations').insert({
      church_id: churchId,
      email: email.trim().toLowerCase(),
      role,
      token,
      expires_at: expiresAt,
      created_by: createdBy ?? null,
    }),
  );
  return { token, expiresAt };
}

/** Invitations en cours (admin uniquement). */
export async function getInvitations(churchId: string): Promise<ChurchInvitation[]> {
  return (
    throwIfError(
      await supabase
        .from<ChurchInvitation[]>('church_invitations')
        .select('*')
        .eq('church_id', churchId)
        .is('accepted_at', null)
        .order('created_at', { ascending: false }),
    ) || []
  );
}

/** Révoque une invitation non consommée (admin uniquement). */
export async function revokeInvitation(churchId: string, invitationId: string): Promise<void> {
  throwIfError(await supabase.from('church_invitations').delete().eq('church_id', churchId).eq('id', invitationId));
}

// ====================================================================
// ONBOARDING : CRÉATION D'ESPACE, ADHÉSION, INVITATION
// ====================================================================
export interface CreateChurchInput {
  name: string;
  city: string;
  country?: string;
  denomination?: string;
  address?: string;
  phone?: string;
  email?: string;
  description?: string;
  logo_url?: string;
}

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'eglise'
  );
}

/**
 * Crée l'espace de l'église puis l'adhésion « admin » du créateur.
 * L'identifiant est généré côté client : la politique SELECT de
 * `churches` n'autorise la lecture qu'aux membres, l'insertion se fait
 * donc sans retour de ligne (return=minimal) avant l'adhésion.
 */
export async function createChurchSpace(userId: string, userEmail: string | null | undefined, input: CreateChurchInput): Promise<Church> {
  const id = uuidv4();
  const clean = (v?: string) => (v && v.trim() ? v.trim() : null);
  throwIfError(
    await supabase.from('churches').insert({
      id,
      name: input.name.trim(),
      slug: `${slugify(input.name)}-${Date.now().toString(36)}`,
      city: input.city.trim(),
      country: (input.country || "Côte d'Ivoire").trim(),
      denomination: clean(input.denomination),
      address: clean(input.address),
      phone: clean(input.phone),
      contact_email: clean(input.email) ?? userEmail ?? null,
      description: clean(input.description),
      logo_url: clean(input.logo_url),
      created_by: userId,
    }),
  );

  throwIfError(
    await supabase.from('church_members').insert({ church_id: id, user_id: userId, role: 'admin', status: 'active' }),
  );

  const church = throwIfError(await supabase.from<Church>('churches').select('*').eq('id', id).maybeSingle());
  if (!church) throw new AppError("L'église a été créée mais n'a pas pu être relue. Actualisez votre espace.");
  return church;
}

/** Demande d'adhésion : rôle « member », statut « pending » (validation par un admin). */
export async function requestJoinChurch(churchId: string, userId: string): Promise<void> {
  const res = await supabase.from('church_members').insert({ church_id: churchId, user_id: userId, role: 'member', status: 'pending' });
  if (res.error && !/duplicate|23505|409/i.test(`${res.error.message} ${res.error.code}`)) {
    throwIfError(res);
  }
}

/** Acceptation d'une invitation (RPC sécurisée : rôle défini par l'admin émetteur). */
export async function acceptInvitation(code: string): Promise<{ church_id: string; role: string; status: string }> {
  const res = await supabase.rpc<{ church_id: string; role: string; status: string }>('accept_church_invitation', {
    invite_token: code.trim().toUpperCase(),
  });
  const data = throwIfError(res);
  if (!data?.church_id) throw new AppError("Code d'invitation invalide ou expiré.");
  return data;
}

export interface ChurchDirectoryEntry {
  id: string;
  name: string;
  city?: string | null;
  country?: string | null;
  denomination?: string | null;
  settings?: Record<string, unknown> | null;
  logo_url?: string | null;
}

/**
 * Annuaire des églises actives pour une demande d'adhésion.
 * Les politiques RLS ne permettent pas de lire les églises dont on n'est
 * pas membre : on utilise une fonction RPC publique si elle existe
 * (`list_public_churches`), sinon l'Edge Function `churches-list`.
 * Retourne `null` si aucun annuaire n'est disponible côté serveur.
 */
export async function getChurchDirectory(): Promise<ChurchDirectoryEntry[] | null> {
  const viaRpc = await supabase.rpc<ChurchDirectoryEntry[]>('list_public_churches', {});
  if (!viaRpc.error && Array.isArray(viaRpc.data)) return viaRpc.data;
  if (viaRpc.error?.isNetwork) throw new AppError(viaRpc.error.message, { isNetwork: true });
  try {
    const rows = await api.listChurches();
    return Array.isArray(rows)
      ? rows.map((c: any) => ({ id: c.id, name: c.name, city: c.city, country: c.country, denomination: c.denomination, logo_url: c.logo_url }))
      : null;
  } catch {
    return null;
  }
}
