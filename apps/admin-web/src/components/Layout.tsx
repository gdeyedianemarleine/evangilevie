import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Banknote,
  Calendar,
  ChevronsLeft,
  ChevronsRight,
  Church,
  Command,
  FileCheck,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Monitor,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Tv,
  UserCheck,
  Users,
  UsersRound,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocalPreference, useOnlineStatus, useTheme, ThemeMode } from '../lib/hooks';
import { Avatar, Badge, IconButton, useConfirm } from './ui';

export interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  end?: boolean;
  badge?: React.ReactNode;
}
export interface NavSection {
  title?: string;
  items: NavItem[];
}

const THEME_ORDER: ThemeMode[] = ['system', 'light', 'dark'];
const THEME_LABEL: Record<ThemeMode, string> = { system: 'Thème système', light: 'Thème clair', dark: 'Thème sombre' };

interface CommandEntry {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

/** Coque applicative commune (église & super-admin) avec palette de commandes Ctrl+K. */
export const AppShell: React.FC<{
  sections: NavSection[];
  brandTitle: string;
  brandSubtitle: string;
  variant?: 'church' | 'platform';
  topbarExtra?: React.ReactNode;
  footerLink?: { to: string; label: string; icon: React.ReactNode };
}> = ({ sections, brandTitle, brandSubtitle, variant = 'church', topbarExtra, footerLink }) => {
  const { profile, user, roleLabel, signOut } = useAuth();
  const confirm = useConfirm();
  const online = useOnlineStatus();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useLocalPreference<'0' | '1'>('evangile_admin_sidebar', '0');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme, isDark] = useTheme();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [cmdIndex, setCmdIndex] = useState(0);
  const cmdInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMobileOpen(false);
    setCmdOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
        setCmdQuery('');
        setCmdIndex(0);
      } else if (e.key === 'Escape') {
        if (!cmdOpen) setMobileOpen(false);
        setCmdOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cmdOpen]);

  useEffect(() => {
    if (cmdOpen) {
      setTimeout(() => cmdInputRef.current?.focus(), 20);
    }
  }, [cmdOpen]);

  const current = useMemo(() => {
    for (const s of sections)
      for (const i of s.items)
        if (i.end ? location.pathname === i.to : location.pathname.startsWith(i.to) && i.to !== '/') return i;
    return sections[0]?.items[0];
  }, [sections, location.pathname]);

  const commands = useMemo<CommandEntry[]>(() => {
    const list: CommandEntry[] = [];
    for (const s of sections) {
      const group = s.title ?? (variant === 'platform' ? 'Super-administration' : 'Navigation');
      for (const item of s.items) {
        list.push({
          id: `nav:${item.to}`,
          group,
          label: item.label,
          hint: item.to,
          icon: item.icon,
          onSelect: () => {
            navigate(item.to);
            setCmdOpen(false);
          },
        });
      }
    }
    if (footerLink) {
      list.push({
        id: `switch:${footerLink.to}`,
        group: 'Espace de travail',
        label: `Basculer vers ${footerLink.label}`,
        hint: footerLink.to,
        icon: footerLink.icon,
        onSelect: () => {
          navigate(footerLink.to);
          setCmdOpen(false);
        },
      });
    }
    list.push(
      {
        id: 'theme:light',
        group: 'Apparence',
        label: 'Activer le thème clair',
        icon: <Sun size={16} />,
        onSelect: () => {
          setTheme('light');
          setCmdOpen(false);
        },
      },
      {
        id: 'theme:dark',
        group: 'Apparence',
        label: 'Activer le thème sombre',
        icon: <Moon size={16} />,
        onSelect: () => {
          setTheme('dark');
          setCmdOpen(false);
        },
      },
      {
        id: 'theme:system',
        group: 'Apparence',
        label: 'Suivre le thème du système',
        icon: <Monitor size={16} />,
        onSelect: () => {
          setTheme('system');
          setCmdOpen(false);
        },
      },
    );
    return list;
  }, [sections, variant, footerLink, navigate, setTheme]);

  const filteredCommands = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q) || (c.hint && c.hint.toLowerCase().includes(q)),
    );
  }, [commands, cmdQuery]);

  const onSignOut = async () => {
    const { confirmed } = await confirm({
      title: 'Se déconnecter ?',
      message: 'Votre session sera fermée sur cet appareil.',
      confirmLabel: 'Se déconnecter',
      tone: 'primary',
    });
    if (confirmed) await signOut();
  };

  const nextTheme = THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length];
  const displayName = profile?.full_name || user?.email || 'Utilisateur';

  return (
    <div className={`shell shell-${variant} ${collapsed === '1' ? 'is-collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
      <a href="#main" className="skip-link">
        Aller au contenu
      </a>
      <aside className="sidebar" aria-label="Navigation principale">
        <div className="sidebar-brand">
          <div className="brand-mark">{variant === 'platform' ? <ShieldCheck size={18} /> : 'ÉC'}</div>
          <div className="brand-text">
            <strong title={brandTitle}>{brandTitle}</strong>
            <span>{brandSubtitle}</span>
          </div>
          <IconButton label="Fermer le menu" className="only-mobile" onClick={() => setMobileOpen(false)}>
            <X size={18} />
          </IconButton>
        </div>
        <nav className="sidebar-nav">
          {sections.map((section, si) => (
            <div className="nav-section" key={si}>
              {section.title && <p className="nav-title">{section.title}</p>}
              <ul>
                {section.items.map((item) => (
                  <li key={item.to}>
                    <NavLink to={item.to} end={item.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} title={item.label}>
                      <span className="nav-icon" aria-hidden="true">
                        {item.icon}
                      </span>
                      <span className="nav-label">{item.label}</span>
                      {item.badge}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          {footerLink && (
            <Link to={footerLink.to} className="nav-link nav-link-accent" title={footerLink.label}>
              <span className="nav-icon" aria-hidden="true">
                {footerLink.icon}
              </span>
              <span className="nav-label">{footerLink.label}</span>
            </Link>
          )}
          <button
            type="button"
            className="nav-link collapse-btn only-desktop"
            onClick={() => setCollapsed(collapsed === '1' ? '0' : '1')}
            aria-label={collapsed === '1' ? 'Déplier la barre latérale' : 'Replier la barre latérale'}
            aria-expanded={collapsed !== '1'}
          >
            <span className="nav-icon" aria-hidden="true">
              {collapsed === '1' ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
            </span>
            <span className="nav-label">Replier le menu</span>
          </button>
        </div>
      </aside>
      <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />

      <div className="main-area">
        <header className="topbar">
          <IconButton label="Ouvrir le menu" className="only-mobile" onClick={() => setMobileOpen(true)}>
            <Menu size={20} />
          </IconButton>
          <div className="topbar-title">
            <span className="crumb">{brandTitle}</span>
            <span className="crumb-sep" aria-hidden="true">
              /
            </span>
            <strong>{current?.label}</strong>
          </div>

          <button
            type="button"
            className="cmd-trigger"
            onClick={() => {
              setCmdOpen(true);
              setCmdQuery('');
              setCmdIndex(0);
            }}
            aria-label="Recherche et navigation rapide (Ctrl+K)"
          >
            <Search size={15} aria-hidden="true" />
            <span className="cmd-trigger-text">Aller à une section…</span>
            <kbd className="cmd-kbd">
              <Command size={11} />K
            </kbd>
          </button>

          {topbarExtra}
          <div className="topbar-actions">
            {!online && (
              <Badge tone="danger" dot>
                <WifiOff size={12} /> Hors ligne
              </Badge>
            )}
            {footerLink && (
              <Link to={footerLink.to} className="workspace-switch-pill only-desktop" title={`Basculer vers ${footerLink.label}`}>
                {footerLink.icon}
                <span>{footerLink.label}</span>
              </Link>
            )}
            <IconButton label={`${THEME_LABEL[theme]} — passer au ${THEME_LABEL[nextTheme].toLowerCase()}`} onClick={() => setTheme(nextTheme)}>
              {theme === 'system' ? <Monitor size={18} /> : isDark ? <Moon size={18} /> : <Sun size={18} />}
            </IconButton>
            <div className="user-chip" title={user?.email ?? ''}>
              <Avatar name={displayName} size={32} />
              <div className="user-chip-text">
                <strong>{displayName}</strong>
                <span>{variant === 'platform' ? brandSubtitle : roleLabel}</span>
              </div>
            </div>
            <IconButton label="Se déconnecter" onClick={() => void onSignOut()}>
              <LogOut size={18} />
            </IconButton>
          </div>
        </header>
        <main id="main" className="content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>

      {cmdOpen && (
        <div className="overlay" onClick={() => setCmdOpen(false)} role="presentation">
          <div
            className="cmd-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation rapide"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cmd-head">
              <Search size={18} className="muted" aria-hidden="true" />
              <input
                ref={cmdInputRef}
                type="search"
                className="cmd-input"
                placeholder="Rechercher une page, un module ou une action…"
                value={cmdQuery}
                onChange={(e) => {
                  setCmdQuery(e.target.value);
                  setCmdIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setCmdIndex((i) => (filteredCommands.length ? (i + 1) % filteredCommands.length : 0));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setCmdIndex((i) => (filteredCommands.length ? (i - 1 + filteredCommands.length) % filteredCommands.length : 0));
                  } else if (e.key === 'Enter' && filteredCommands[cmdIndex]) {
                    e.preventDefault();
                    filteredCommands[cmdIndex].onSelect();
                  }
                }}
              />
              <kbd className="cmd-kbd">Échap</kbd>
            </div>
            <div className="cmd-list" role="listbox">
              {filteredCommands.length === 0 ? (
                <p className="cmd-empty muted">Aucun résultat pour « {cmdQuery} ».</p>
              ) : (
                filteredCommands.map((cmd, idx) => (
                  <button
                    key={cmd.id}
                    type="button"
                    role="option"
                    aria-selected={idx === cmdIndex}
                    className={`cmd-item ${idx === cmdIndex ? 'active' : ''}`}
                    onMouseEnter={() => setCmdIndex(idx)}
                    onClick={cmd.onSelect}
                  >
                    <span className="cmd-item-icon">{cmd.icon}</span>
                    <div className="cmd-item-body">
                      <strong>{cmd.label}</strong>
                      <span>{cmd.group}</span>
                    </div>
                    <ArrowRight size={15} className="cmd-item-arrow" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/** Layout de l'espace église. */
export const Layout: React.FC = () => {
  const { activeChurch, memberships, switchChurch, isChurchAdmin, isPlatformAdmin } = useAuth();
  const navigate = useNavigate();
  const churches = memberships.filter((m) => m.status === 'active' && m.church && m.church.is_active !== false);

  const sections: NavSection[] = [
    {
      items: [{ label: 'Tableau de bord', to: '/', icon: <LayoutDashboard size={18} />, end: true }],
    },
    {
      title: 'Mission',
      items: [
        { label: 'Personnes rencontrées', to: '/people', icon: <UserCheck size={18} /> },
        { label: 'Suivis', to: '/follow-ups', icon: <HeartHandshake size={18} /> },
        { label: 'Campagnes & sorties', to: '/campaigns', icon: <Calendar size={18} /> },
        { label: 'Groupes', to: '/groups', icon: <UsersRound size={18} /> },
        { label: 'Comptes rendus', to: '/reports', icon: <FileCheck size={18} /> },
        { label: 'Annonces & Pastoral', to: '/announcements', icon: <Megaphone size={18} /> },
      ],
    },
    ...(isChurchAdmin
      ? [
          {
            title: 'Administration',
            items: [
              { label: 'Membres & rôles', to: '/members', icon: <Users size={18} /> },
              { label: 'Finances & Audit', to: '/finances', icon: <Banknote size={18} /> },
              { label: 'Médias & directs', to: '/media', icon: <Tv size={18} /> },
              { label: 'Paramètres', to: '/settings', icon: <Settings size={18} /> },
            ],
          },
        ]
      : []),
  ];

  return (
    <AppShell
      key={activeChurch?.id}
      sections={sections}
      brandTitle={activeChurch?.name ?? 'Mon église'}
      brandSubtitle={activeChurch?.city ? `${activeChurch.city} · Espace église` : 'Espace église'}
      footerLink={isPlatformAdmin ? { to: '/admin', label: 'Super-administration', icon: <ShieldCheck size={18} /> } : undefined}
      topbarExtra={
        churches.length > 1 ? (
          <label className="church-switch">
            <span className="sr-only">Changer d’église</span>
            <select className="input input-sm" value={activeChurch?.id ?? ''} onChange={(e) => {
              switchChurch(e.target.value);
              navigate('/', { replace: true });
            }}>
              {churches.map((m) => (
                <option key={m.church_id} value={m.church_id}>
                  {m.church?.name}
                </option>
              ))}
            </select>
          </label>
        ) : null
      }
    />
  );
};
export { Church };
