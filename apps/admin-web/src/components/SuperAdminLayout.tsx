import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Bell,
  Boxes,
  Building2,
  Church,
  CreditCard,
  FileText,
  Headphones,
  LayoutDashboard,
  Lock,
  Radio,
  Receipt,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  TriangleAlert,
  Users,
} from 'lucide-react';
import { AppShell, NavSection } from './Layout';
import { canOpenPlatform, PLATFORM_ROLES } from '../lib/platformAccess';
import { useAuth } from '../context/AuthContext';
import { fetchPlatformMetrics, sqk } from '../lib/saasData';

export const SuperAdminLayout: React.FC = () => {
  const { activeChurch, platformRole } = useAuth();
  const metrics = useQuery({ enabled: canOpenPlatform(platformRole, '/admin'), queryKey: sqk.metrics, queryFn: fetchPlatformMetrics, refetchInterval: 120_000 });
  const pendingAlerts = Number(metrics.data?.data?.pending_alerts_count ?? 0);
  const openTickets = Number(metrics.data?.data?.open_tickets_count ?? 0);

  const counter = (n: number, label: string) =>
    n > 0 ? (
      <span className="nav-counter" aria-label={`${n} ${label}`}>
        {n > 99 ? '99+' : n}
      </span>
    ) : undefined;

  const sections: NavSection[] = [
    {
      title: 'Pilotage',
      items: [
        { label: 'Tableau de bord', to: '/admin', icon: <LayoutDashboard size={18} />, end: true },
        { label: 'Activité récente', to: '/admin/activity', icon: <Activity size={18} /> },
        { label: 'Alertes', to: '/admin/alerts', icon: <TriangleAlert size={18} />, badge: counter(pendingAlerts, 'alertes non résolues') },
      ],
    },
    {
      title: 'Organisations',
      items: [
        { label: 'Églises', to: '/admin/organizations', icon: <Building2 size={18} /> },
        { label: 'Utilisateurs', to: '/admin/users', icon: <Users size={18} /> },
        { label: 'Rôles plateforme', to: '/admin/roles', icon: <ShieldCheck size={18} /> },
        { label: 'Modules & quotas', to: '/admin/modules', icon: <Boxes size={18} /> },
      ],
    },
    {
      title: 'Commercial',
      items: [
        { label: 'Plans & abonnements', to: '/admin/subscriptions', icon: <CreditCard size={18} /> },
        { label: 'Facturation', to: '/admin/billing', icon: <Receipt size={18} /> },
        { label: 'Statistiques', to: '/admin/analytics', icon: <TrendingUp size={18} /> },
      ],
    },
    {
      title: 'Contenus & support',
      items: [
        { label: 'Médias & directs', to: '/admin/media', icon: <Radio size={18} /> },
        { label: 'Modération', to: '/admin/moderation', icon: <ShieldAlert size={18} /> },
        { label: 'Notifications', to: '/admin/notifications', icon: <Bell size={18} /> },
        { label: 'Support', to: '/admin/support', icon: <Headphones size={18} />, badge: counter(openTickets, 'tickets ouverts') },
      ],
    },
    {
      title: 'Système',
      items: [
        { label: 'Sécurité', to: '/admin/security', icon: <Lock size={18} /> },
        { label: 'Infrastructure', to: '/admin/infrastructure', icon: <Server size={18} /> },
        { label: 'Paramètres', to: '/admin/settings', icon: <Settings size={18} /> },
        { label: 'Journal d’audit', to: '/admin/audit-logs', icon: <FileText size={18} /> },
      ],
    },
  ];

  return (
    <AppShell
      variant="platform"
      key={platformRole}
      sections={sections.map(section => ({
        ...section, items: section.items.filter(item => canOpenPlatform(platformRole, item.to)),
      })).filter(section => section.items.length > 0)}
      brandTitle="Plateforme"
      brandSubtitle={platformRole ? PLATFORM_ROLES[platformRole] : "Plateforme"}
      footerLink={activeChurch ? { to: '/', label: 'Espace église', icon: <Church size={18} /> } : undefined}
    />
  );
};
