// ====================================================================
// ÉVANGILE CONNECT — DESIGN SYSTEM (composants réutilisables)
// ====================================================================

import React, { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Loader2, RefreshCw, Search, X } from 'lucide-react';
import { errorMessage } from '../lib/postgrest';

// --------------------------------------------------------------------
// Boutons
// --------------------------------------------------------------------
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  loading?: boolean;
  icon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', loading, icon, children, className = '', disabled, type, ...rest }, ref) => (
    <button
      ref={ref}
      type={type ?? 'button'}
      className={`btn btn-${variant} ${size === 'sm' ? 'btn-sm' : ''} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Loader2 size={16} className="spin" aria-hidden="true" /> : icon}
      {children && <span>{children}</span>}
    </button>
  ),
);
Button.displayName = 'Button';

export const IconButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; tone?: 'default' | 'danger' }
> = ({ label, tone = 'default', children, className = '', ...rest }) => (
  <button
    type="button"
    className={`icon-btn ${tone === 'danger' ? 'icon-btn-danger' : ''} ${className}`}
    aria-label={label}
    title={label}
    {...rest}
  >
    {children}
  </button>
);

// --------------------------------------------------------------------
// Badges
// --------------------------------------------------------------------
export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'gold' | 'primary';

export const Badge: React.FC<{ tone?: BadgeTone; children: React.ReactNode; dot?: boolean }> = ({
  tone = 'neutral',
  children,
  dot,
}) => (
  <span className={`badge badge-${tone}`}>
    {dot && <span className="badge-dot" aria-hidden="true" />}
    {children}
  </span>
);

// --------------------------------------------------------------------
// Mise en page
// --------------------------------------------------------------------
export const PageHeader: React.FC<{
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: string;
}> = ({ title, subtitle, actions, eyebrow }) => (
  <header className="page-header">
    <div>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1 className="page-title">{title}</h1>
      {subtitle && <p className="page-subtitle">{subtitle}</p>}
    </div>
    {actions && <div className="page-actions">{actions}</div>}
  </header>
);

export const Card: React.FC<{
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
}> = ({ title, subtitle, actions, children, className = '', padded = true }) => (
  <section className={`card ${className}`}>
    {(title || actions) && (
      <div className="card-head">
        <div>
          {title && <h2 className="card-title">{title}</h2>}
          {subtitle && <p className="card-subtitle">{subtitle}</p>}
        </div>
        {actions && <div className="card-actions">{actions}</div>}
      </div>
    )}
    <div className={padded ? 'card-body' : ''}>{children}</div>
  </section>
);

export const KpiCard: React.FC<{
  label: string;
  value: React.ReactNode;
  icon?: React.ReactNode;
  hint?: React.ReactNode;
  tone?: 'primary' | 'gold' | 'success' | 'danger' | 'midnight';
  loading?: boolean;
}> = ({ label, value, icon, hint, tone = 'primary', loading }) => (
  <div className={`kpi kpi-${tone}`}>
    <div className="kpi-top">
      <span className="kpi-label">{label}</span>
      {icon && (
        <span className="kpi-icon" aria-hidden="true">
          {icon}
        </span>
      )}
    </div>
    {loading ? <Skeleton width="60%" height={30} /> : <div className="kpi-value">{value}</div>}
    {hint && <div className="kpi-hint">{hint}</div>}
  </div>
);

export const Toolbar: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="toolbar" role="search">
    {children}
  </div>
);

export const SearchInput: React.FC<{
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  label?: string;
}> = ({ value, onChange, placeholder = 'Rechercher…', label = 'Rechercher' }) => (
  <label className="search-input">
    <Search size={16} aria-hidden="true" />
    <span className="sr-only">{label}</span>
    <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
  </label>
);

export const Select: React.FC<
  React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; options: { value: string; label: string }[]; hideLabel?: boolean }
> = ({ label, options, hideLabel = true, className = '', ...rest }) => {
  const id = useId();
  return (
    <div className={`select-wrap ${className}`}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'field-label'}>
        {label}
      </label>
      <select id={id} className="input" {...rest}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
};

export const Tabs: React.FC<{
  tabs: { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
}> = ({ tabs, value, onChange }) => (
  <div className="tabs" role="tablist">
    {tabs.map((t) => (
      <button
        key={t.id}
        role="tab"
        type="button"
        aria-selected={value === t.id}
        className={`tab ${value === t.id ? 'active' : ''}`}
        onClick={() => onChange(t.id)}
      >
        {t.label}
        {t.count !== undefined && <span className="tab-count">{t.count}</span>}
      </button>
    ))}
  </div>
);

// --------------------------------------------------------------------
// Formulaires
// --------------------------------------------------------------------
export const Field: React.FC<{
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}> = ({ label, htmlFor, error, hint, required, children, className = '' }) => (
  <div className={`field ${error ? 'has-error' : ''} ${className}`}>
    <label className="field-label" htmlFor={htmlFor}>
      {label}
      {required && (
        <span className="required" aria-hidden="true">
          {' '}
          *
        </span>
      )}
    </label>
    {children}
    {hint && !error && <p className="field-hint">{hint}</p>}
    {error && (
      <p className="field-error" role="alert" id={`${htmlFor}-error`}>
        {error}
      </p>
    )}
  </div>
);

// --------------------------------------------------------------------
// États : chargement, vide, erreur, indisponible
// --------------------------------------------------------------------
export const Skeleton: React.FC<{ width?: number | string; height?: number | string; radius?: number }> = ({
  width = '100%',
  height = 14,
  radius = 8,
}) => <span className="skeleton" style={{ width, height, borderRadius: radius }} aria-hidden="true" />;

export const SkeletonRows: React.FC<{ rows?: number; cols?: number }> = ({ rows = 6, cols = 4 }) => (
  <div className="skeleton-rows" role="status" aria-label="Chargement en cours">
    {Array.from({ length: rows }).map((_, r) => (
      <div className="skeleton-row" key={r}>
        {Array.from({ length: cols }).map((__, c) => (
          <Skeleton key={c} width={c === 0 ? '30%' : `${15 + ((r + c) % 3) * 6}%`} />
        ))}
      </div>
    ))}
  </div>
);

export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="empty-state">
    <div className="empty-icon" aria-hidden="true">
      {icon ?? <Inbox size={26} />}
    </div>
    <h3>{title}</h3>
    {description && <p>{description}</p>}
    {action && <div className="empty-action">{action}</div>}
  </div>
);

export const ErrorState: React.FC<{ error: unknown; onRetry?: () => void; title?: string }> = ({
  error,
  onRetry,
  title = 'Impossible de charger les données',
}) => (
  <div className="error-state" role="alert">
    <AlertTriangle size={22} aria-hidden="true" />
    <div>
      <strong>{title}</strong>
      <p>{errorMessage(error)}</p>
    </div>
    {onRetry && (
      <Button variant="secondary" size="sm" icon={<RefreshCw size={14} />} onClick={onRetry}>
        Réessayer
      </Button>
    )}
  </div>
);

export const Notice: React.FC<{ tone?: 'info' | 'warning' | 'danger' | 'success'; children: React.ReactNode; title?: string }> = ({
  tone = 'info',
  title,
  children,
}) => (
  <div className={`notice notice-${tone}`} role={tone === 'danger' ? 'alert' : 'note'}>
    {title && <strong>{title}</strong>}
    <div>{children}</div>
  </div>
);

export const Unavailable: React.FC<{ title: string; table?: string; children?: React.ReactNode }> = ({
  title,
  table,
  children,
}) => (
  <EmptyState
    icon={<AlertTriangle size={26} />}
    title={title}
    description={
      <>
        {children ?? 'Ce module dépend d’une évolution du backend qui n’est pas encore déployée.'}
        {table && (
          <>
            {' '}
            Table attendue : <code>{table}</code>.
          </>
        )}
      </>
    }
  />
);

/** Gère loading / erreur / vide pour une requête TanStack. */
export function QueryState<T>({
  query,
  isEmpty,
  empty,
  skeleton,
  children,
}: {
  query: { isLoading: boolean; isError: boolean; error: unknown; data: T | undefined; refetch: () => unknown };
  isEmpty?: (d: T) => boolean;
  empty?: React.ReactNode;
  skeleton?: React.ReactNode;
  children: (data: T) => React.ReactNode;
}) {
  if (query.isLoading) return <>{skeleton ?? <SkeletonRows />}</>;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  if (query.data === undefined) return null;
  if (isEmpty && isEmpty(query.data)) return <>{empty ?? <EmptyState title="Aucune donnée" />}</>;
  return <>{children(query.data)}</>;
}

// --------------------------------------------------------------------
// Pagination
// --------------------------------------------------------------------
export const Pagination: React.FC<{
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}> = ({ page, pageSize, total, onChange }) => {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) {
    return <div className="pagination muted">{total} résultat{total > 1 ? 's' : ''}</div>;
  }
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className="pagination" aria-label="Pagination">
      <span className="muted">
        {from}–{to} sur {total}
      </span>
      <div className="pagination-buttons">
        <IconButton label="Page précédente" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          <ChevronLeft size={16} />
        </IconButton>
        <span className="page-indicator" aria-current="page">
          {page} / {pages}
        </span>
        <IconButton label="Page suivante" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          <ChevronRight size={16} />
        </IconButton>
      </div>
    </nav>
  );
};

// --------------------------------------------------------------------
// Modale / tiroir (accessibles : Échap, focus initial, restauration)
// --------------------------------------------------------------------
const openPanels: HTMLElement[] = [];
let originalOverflow = '';

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'dialog' | 'drawer';
}> = ({ open, onClose, title, description, children, footer, size = 'md', variant = 'dialog' }) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    if (!panel) return;
    if (!openPanels.length) originalOverflow = document.body.style.overflow;
    openPanels.push(panel);
    const focusables = () =>
      Array.from(
        panel?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
    const first = focusables().find((el) => !el.classList.contains('modal-close')) ?? focusables()[0];
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (openPanels[openPanels.length - 1] !== panel) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
      if (e.key === 'Tab') {
        const list = focusables();
        if (!list.length) return;
        const firstEl = list[0];
        const lastEl = list[list.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      const index = openPanels.indexOf(panel);
      const wasTop = index === openPanels.length - 1;
      if (index !== -1) openPanels.splice(index, 1);
      if (!openPanels.length) document.body.style.overflow = originalOverflow;
      if (wasTop && previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className={`overlay ${variant === 'drawer' ? 'overlay-drawer' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panelRef}
        className={`${variant === 'drawer' ? 'drawer' : 'modal'} modal-${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="modal-head">
          <div>
            <h2 id={titleId} className="modal-title">
              {title}
            </h2>
            {description && <p className="modal-description">{description}</p>}
          </div>
          <IconButton label="Fermer" className="modal-close" onClick={onClose}>
            <X size={18} />
          </IconButton>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
};

// --------------------------------------------------------------------
// Confirmation des actions destructives
// --------------------------------------------------------------------
interface ConfirmOptions {
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  /** Texte à retaper pour confirmer (actions irréversibles). */
  requireText?: string;
  /** Champ de saisie libre (ex. motif). */
  withReason?: { label: string; required?: boolean };
}

type ConfirmFn = (opts: ConfirmOptions) => Promise<{ confirmed: boolean; reason?: string }>;

const ConfirmContext = createContext<ConfirmFn>(async () => ({ confirmed: false }));

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (v: { confirmed: boolean; reason?: string }) => void }) | null>(null);
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState('');
  const inputId = useId();
  const reasonId = useId();

  const confirm = useCallback<ConfirmFn>(
    (opts) =>
      new Promise((resolve) => {
        setTyped('');
        setReason('');
        setState({ ...opts, resolve });
      }),
    [],
  );

  const close = (confirmed: boolean) => {
    state?.resolve({ confirmed, reason: reason.trim() || undefined });
    setState(null);
  };

  const blocked =
    (state?.requireText && typed.trim() !== state.requireText) ||
    (state?.withReason?.required && !reason.trim());

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={!!state}
        onClose={() => close(false)}
        title={state?.title ?? ''}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => close(false)}>
              Annuler
            </Button>
            <Button variant={state?.tone === 'primary' ? 'primary' : 'danger'} disabled={!!blocked} onClick={() => close(true)}>
              {state?.confirmLabel ?? 'Confirmer'}
            </Button>
          </>
        }
      >
        <div className="confirm-message">{state?.message}</div>
        {state?.withReason && (
          <Field label={state.withReason.label} htmlFor={reasonId} required={state.withReason.required}>
            <textarea id={reasonId} className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          </Field>
        )}
        {state?.requireText && (
          <Field label={`Tapez « ${state.requireText} » pour confirmer`} htmlFor={inputId} required>
            <input id={inputId} className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </Field>
        )}
      </Modal>
    </ConfirmContext.Provider>
  );
};

export const useConfirm = () => useContext(ConfirmContext);

// --------------------------------------------------------------------
// Divers
// --------------------------------------------------------------------
export const Avatar: React.FC<{ name?: string | null; size?: number }> = ({ name, size = 34 }) => {
  const letters = (name ?? '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('');
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden="true">
      {letters || '?'}
    </span>
  );
};

export const DescriptionList: React.FC<{ items: { label: string; value: React.ReactNode }[] }> = ({ items }) => (
  <dl className="dl">
    {items.map((i) => (
      <div key={i.label} className="dl-row">
        <dt>{i.label}</dt>
        <dd>{i.value ?? '—'}</dd>
      </div>
    ))}
  </dl>
);

export const FullScreenLoader: React.FC<{ label?: string }> = ({ label = 'Chargement de votre espace…' }) => (
  <div className="fullscreen-center" role="status">
    <Loader2 className="spin" size={28} aria-hidden="true" />
    <p>{label}</p>
  </div>
);
