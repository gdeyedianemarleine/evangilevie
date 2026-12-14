import React, { lazy, Suspense } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Loader2, Lock, ShieldOff } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { canOpenPlatform, PLATFORM_HOME } from './lib/platformAccess';
import { Layout } from './components/Layout';
import { SuperAdminLayout } from './components/SuperAdminLayout';
import { Login } from './pages/Login';
import { Onboarding } from './pages/Onboarding';
import { Button, ErrorState, FullScreenLoader } from './components/ui';

const named = <K extends string>(loader: () => Promise<Record<K, React.ComponentType<any>>>, name: K) =>
  lazy(() => loader().then((m) => ({ default: m[name] })));

// Espace église
const Dashboard = named(() => import('./pages/Dashboard'), 'Dashboard');
const People = named(() => import('./pages/People'), 'People');
const FollowUps = named(() => import('./pages/FollowUps'), 'FollowUps');
const Campaigns = named(() => import('./pages/Campaigns'), 'Campaigns');
const Groups = named(() => import('./pages/Groups'), 'Groups');
const Members = named(() => import('./pages/Members'), 'Members');
const Reports = named(() => import('./pages/Reports'), 'Reports');
const MediaManagement = named(() => import('./pages/MediaManagement'), 'MediaManagement');
const Settings = named(() => import('./pages/Settings'), 'Settings');
const AnnouncementsPastoral = named(() => import('./pages/AnnouncementsPastoral'), 'AnnouncementsPastoral');
const FinancesAudit = named(() => import('./pages/FinancesAudit'), 'FinancesAudit');
const PublicShowcase = named(() => import('./pages/PublicShowcase'), 'PublicShowcase');

// Espace super-admin
const sa = () => import('./pages/superadmin');
const SuperDashboard = named(sa, 'SuperDashboard');
const ActivityPage = named(sa, 'ActivityPage');
const AlertsPage = named(sa, 'AlertsPage');
const OrganizationsPage = named(sa, 'OrganizationsPage');
const UsersPage = named(sa, 'UsersPage');
const RolesPermissionsPage = named(sa, 'RolesPermissionsPage');
const ModulesQuotasPage = named(sa, 'ModulesQuotasPage');
const SubscriptionsPage = named(sa, 'SubscriptionsPage');
const BillingPage = named(sa, 'BillingPage');
const AnalyticsReportsPage = named(sa, 'AnalyticsReportsPage');
const MediaStreamingPage = named(sa, 'MediaStreamingPage');
const ModerationPage = named(sa, 'ModerationPage');
const NotificationsAdminPage = named(sa, 'NotificationsAdminPage');
const SupportPage = named(sa, 'SupportPage');
const SecurityPage = named(sa, 'SecurityPage');
const InfrastructurePage = named(sa, 'InfrastructurePage');
const SystemSettingsPage = named(sa, 'SystemSettingsPage');
const AuditLogPage = named(sa, 'AuditLogPage');

const PageLoader = () => (
  <div className="page-loader" role="status">
    <Loader2 className="spin" size={22} aria-hidden="true" />
    <span>Chargement…</span>
  </div>
);

/** Exige une session authentifiée. */
const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { session, loading, contextError, refresh, signOut } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (contextError) {
    return (
      <div className="fullscreen-center">
        <div className="card" style={{ maxWidth: 520 }}>
          <div className="card-body">
            <ErrorState error={{ message: contextError }} onRetry={() => void refresh()} title="Impossible de charger votre profil" />
            <Button variant="ghost" onClick={() => void signOut()} style={{ marginTop: 12 }}>
              Se déconnecter
            </Button>
          </div>
        </div>
      </div>
    );
  }
  return <>{children}</>;
};

/** Exige une appartenance active à une église ; sinon onboarding ou redirection plateforme. */
const RequireChurch: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeChurch, isPlatformAdmin, memberships } = useAuth();
  if (activeChurch) return <>{children}</>;
  if (isPlatformAdmin) return <Navigate to="/admin" replace />;
  return <Onboarding pendingMemberships={memberships.filter((m) => m.status !== 'active')} />;
};

const AccessDenied: React.FC<{ title: string; message: React.ReactNode; back?: string }> = ({ title, message, back = '/' }) => (
  <div className="access-denied card">
    <div className="access-denied-icon" aria-hidden="true">
      <Lock size={28} />
    </div>
    <h2>{title}</h2>
    <p>{message}</p>
    <Link className="btn btn-primary" to={back}>
      Retour à l’accueil
    </Link>
  </div>
);

/** Réservé aux administrateurs de l'église active (le RLS reste l'autorité finale). */
const RequireChurchAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isChurchAdmin, roleLabel } = useAuth();
  if (!isChurchAdmin)
    return (
      <AccessDenied
        title="Accès réservé à l’administrateur"
        message={
          <>
            Vous êtes connecté en tant que <strong>{roleLabel}</strong>. Cette section est réservée aux administrateurs de
            l’église.
          </>
        }
      />
    );
  return <>{children}</>;
};

/** Réservé aux super-administrateurs de la plateforme (saas_super_admins). */
const RequirePlatformAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { platformRole, signOut } = useAuth();
  const { pathname } = useLocation();
  if (platformRole && !canOpenPlatform(platformRole, pathname)) return <Navigate to={PLATFORM_HOME[platformRole]} replace />;
  if (!platformRole)
    return (
      <div className="fullscreen-center">
        <div className="access-denied card">
          <div className="access-denied-icon" aria-hidden="true">
            <ShieldOff size={28} />
          </div>
          <h2>Espace super-administration</h2>
          <p>Votre compte ne dispose pas d’un accès super-administrateur actif sur la plateforme.</p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link className="btn btn-primary" to="/">
              Aller à mon église
            </Link>
            <Button variant="secondary" onClick={() => void signOut()}>
              Se déconnecter
            </Button>
          </div>
        </div>
      </div>
    );
  return <>{children}</>;
};

const S: React.FC<{ children: React.ReactNode }> = ({ children }) => <Suspense fallback={<PageLoader />}>{children}</Suspense>;

export const App: React.FC = () => (
  <Routes>
    <Route path="/login" element={<Login />} />
    <Route path="/public" element={<S><PublicShowcase /></S>} />

    {/* ESPACE SUPER-ADMIN PLATEFORME (/admin/*) */}
    <Route
      path="/admin"
      element={
        <RequireAuth>
          <RequirePlatformAdmin>
            <SuperAdminLayout />
          </RequirePlatformAdmin>
        </RequireAuth>
      }
    >
      <Route index element={<S><SuperDashboard /></S>} />
      <Route path="activity" element={<S><ActivityPage /></S>} />
      <Route path="alerts" element={<S><AlertsPage /></S>} />
      <Route path="organizations" element={<S><OrganizationsPage /></S>} />
      <Route path="users" element={<S><UsersPage /></S>} />
      <Route path="roles" element={<S><RolesPermissionsPage /></S>} />
      <Route path="modules" element={<S><ModulesQuotasPage /></S>} />
      <Route path="subscriptions" element={<S><SubscriptionsPage /></S>} />
      <Route path="billing" element={<S><BillingPage /></S>} />
      <Route path="analytics" element={<S><AnalyticsReportsPage /></S>} />
      <Route path="media" element={<S><MediaStreamingPage /></S>} />
      <Route path="moderation" element={<S><ModerationPage /></S>} />
      <Route path="notifications" element={<S><NotificationsAdminPage /></S>} />
      <Route path="support" element={<S><SupportPage /></S>} />
      <Route path="security" element={<S><SecurityPage /></S>} />
      <Route path="infrastructure" element={<S><InfrastructurePage /></S>} />
      <Route path="settings" element={<S><SystemSettingsPage /></S>} />
      <Route path="audit-logs" element={<S><AuditLogPage /></S>} />
      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Route>

    {/* ESPACE ÉGLISE LOCALE (/) */}
    <Route
      path="/"
      element={
        <RequireAuth>
          <RequireChurch>
            <Layout />
          </RequireChurch>
        </RequireAuth>
      }
    >
      <Route index element={<S><Dashboard /></S>} />
      <Route path="people" element={<S><People /></S>} />
      <Route path="follow-ups" element={<S><FollowUps /></S>} />
      <Route path="campaigns" element={<S><Campaigns /></S>} />
      <Route path="groups" element={<S><Groups /></S>} />
      <Route path="reports" element={<S><Reports /></S>} />
      <Route path="announcements" element={<S><AnnouncementsPastoral /></S>} />
      <Route path="finances" element={<RequireChurchAdmin><S><FinancesAudit /></S></RequireChurchAdmin>} />
      <Route path="members" element={<RequireChurchAdmin><S><Members /></S></RequireChurchAdmin>} />
      <Route path="media" element={<RequireChurchAdmin><S><MediaManagement /></S></RequireChurchAdmin>} />
      <Route path="settings" element={<RequireChurchAdmin><S><Settings /></S></RequireChurchAdmin>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>

    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);
