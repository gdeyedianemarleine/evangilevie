import type { SuperAdminRole } from '../types';

export const PLATFORM_ROLES: Record<SuperAdminRole, string> = {
  super_admin: 'Super-administrateur',
  platform_admin: 'Administrateur plateforme',
  platform_moderator: 'Modérateur de contenus',
  billing_manager: 'Gestionnaire facturation',
  support_agent: 'Agent support',
  auditor: 'Auditeur (lecture)',
};

export function platformRoleOf(value: unknown): SuperAdminRole | null {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PLATFORM_ROLES, value) ? value as SuperAdminRole : null;
}

export const PLATFORM_HOME: Record<SuperAdminRole, string> = {
  super_admin: '/admin',
  platform_admin: '/admin',
  platform_moderator: '/admin/moderation',
  billing_manager: '/admin/billing',
  support_agent: '/admin/support',
  auditor: '/admin/audit-logs',
};

export function canOpenPlatform(role: SuperAdminRole | null, path: string): boolean {
  if (!role) return false;
  const route = path.toLowerCase().replace(/\/+$/, '');
  if (role === 'super_admin') return true;
  if (role === 'platform_admin') return /^\/admin(\/(activity|alerts|organizations|users|modules|subscriptions|billing|analytics|media|moderation|notifications|support|security|infrastructure|settings|audit-logs))?$/.test(route);
  return route === PLATFORM_HOME[role];
}
