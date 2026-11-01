// ====================================================================
// ÉVANGILE CONNECT — TYPES SaaS (20261020000003_saas_super_admin.sql)
// ====================================================================

export type SuperAdminRole =
  | 'super_admin'
  | 'platform_admin'
  | 'platform_moderator'
  | 'billing_manager'
  | 'support_agent'
  | 'auditor';

export interface SaasSuperAdmin {
  id: string;
  user_id: string;
  email: string;
  full_name?: string | null;
  role: SuperAdminRole;
  is_active: boolean;
  permissions: unknown;
  last_login_at?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface SaasPlan {
  id: string;
  code: string;
  name: string;
  tagline?: string | null;
  description?: string | null;
  price_xof: number;
  price_eur: number;
  billing_interval: 'month' | 'monthly' | 'year' | 'yearly' | 'custom';
  max_members: number;
  max_groups: number;
  max_storage_mb: number;
  max_live_stream_hours_per_month: number;
  features: Record<string, boolean>;
  is_active: boolean;
  is_public: boolean;
  is_popular: boolean;
  sort_order: number;
  created_at: string;
  updated_at?: string;
}

export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled' | 'expired' | 'paused';

export interface SaasSubscription {
  id: string;
  church_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  billing_interval: string;
  current_period_start: string;
  current_period_end: string;
  trial_ends_at?: string | null;
  cancel_at_period_end: boolean;
  canceled_at?: string | null;
  auto_renew: boolean;
  custom_quotas?: Record<string, unknown> | null;
  notes?: string | null;
  created_at: string;
  church?: { id: string; name: string; city?: string | null } | null;
  plan?: { id: string; code: string; name: string; price_xof: number } | null;
}

export interface SaasTransaction {
  id: string;
  reference: string;
  subscription_id?: string | null;
  church_id: string;
  amount: number;
  currency: 'XOF' | 'EUR' | 'USD';
  payment_method: string;
  provider: string;
  provider_tx_id?: string | null;
  status: string;
  customer_name?: string | null;
  customer_phone?: string | null;
  customer_email?: string | null;
  error_message?: string | null;
  paid_at?: string | null;
  created_at: string;
  church?: { id: string; name: string } | null;
}

export interface SaasAuditLog {
  id: string;
  actor_id?: string | null;
  actor_email?: string | null;
  action: string;
  target_type: string;
  target_id?: string | null;
  details: Record<string, unknown>;
  ip_address?: string | null;
  user_agent?: string | null;
  severity: 'info' | 'warning' | 'critical' | 'danger';
  created_at: string;
}

export interface SaasAlert {
  id: string;
  church_id?: string | null;
  title: string;
  message: string;
  type: string;
  severity: string;
  is_resolved: boolean;
  resolved_at?: string | null;
  resolved_by?: string | null;
  metadata?: Record<string, unknown> | null;
  created_at: string;
  church?: { id: string; name: string } | null;
}

export interface SaasTicket {
  id: string;
  ticket_number: string;
  church_id: string;
  submitted_by: string;
  assigned_to?: string | null;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  internal_notes?: string | null;
  resolution_summary?: string | null;
  resolved_at?: string | null;
  created_at: string;
  updated_at?: string;
  church?: { id: string; name: string } | null;
}

export interface SaasPlatformMetrics {
  total_active_churches: number;
  total_suspended_churches?: number;
  total_users: number;
  active_subscriptions: number;
  trial_subscriptions: number;
  past_due_subscriptions?: number;
  total_revenue_xof: number;
  total_revenue_eur: number;
  pending_alerts_count: number;
  open_tickets_count: number;
}
