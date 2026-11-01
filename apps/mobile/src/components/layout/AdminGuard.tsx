import React from 'react';
import type { Permission } from '../../lib/permissions';
import { RequirePermission } from './RequirePermission';

interface AdminGuardProps {
  children: React.ReactNode;
  /** Route du bouton « Retour » si l'utilisateur n'a pas les droits */
  fallbackRoute?: string;
  /** Permission exigée (par défaut : configuration de l'église). */
  perm?: Permission;
}

/**
 * Garde d'accès administrateur (rétrocompatibilité).
 * Délègue à <RequirePermission> et à la matrice unique de permissions.
 */
export const AdminGuard: React.FC<AdminGuardProps> = ({ children, fallbackRoute, perm = 'church.settings' }) => (
  <RequirePermission perm={perm} fallbackRoute={fallbackRoute}>
    {children}
  </RequirePermission>
);
