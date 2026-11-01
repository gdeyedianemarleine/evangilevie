// ====================================================================
// ÉVANGILE CONNECT — CLIENT EDGE FUNCTIONS (OPTIONNEL)
// Utilisé uniquement en repli (ex. annuaire public des églises).
// Le jeton est celui de la session GoTrue (rafraîchi automatiquement).
// ====================================================================

import { supabaseAnonKey, supabaseUrl } from './config';
import { getValidAccessToken, signOut as authSignOut } from './auth';
import { fetchWithTimeout } from './http';

function getFunctionsUrl(): string {
  return `${supabaseUrl}/functions/v1`;
}

async function getAuthToken(): Promise<string | null> {
  return getValidAccessToken();
}

async function setAuthToken(_token: string | null): Promise<void> {
  // La session est désormais gérée par lib/auth.ts.
}

async function apiRequest(
  path: string,
  options: { method?: string; body?: unknown; requiresAuth?: boolean } = {}
): Promise<Response> {
  const { method = 'GET', body, requiresAuth = false } = options;
  const token = requiresAuth ? await getAuthToken() : null;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: supabaseAnonKey,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetchWithTimeout(`${getFunctionsUrl()}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  return res;
}

async function jsonResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let errorMsg = `HTTP ${res.status}`;
    try {
      const err = await res.json();
      errorMsg = err.error || err.message || errorMsg;
    } catch {}
    throw new Error(errorMsg);
  }

  if (res.status === 204) {
    return undefined as unknown as T;
  }

  return res.json();
}

export const api = {
  // Auth
  login: async (email: string, password: string) => {
    const res = await apiRequest('/auth-login', { method: 'POST', body: { email, password } });
    const data = await jsonResponse<{ user: any; session: any }>(res);
    if (data.session?.access_token) {
      await setAuthToken(data.session.access_token);
    }
    return data;
  },

  register: async (email: string, password: string, fullName?: string, phone?: string) => {
    const res = await apiRequest('/auth-register', {
      method: 'POST',
      body: { email, password, full_name: fullName, phone },
    });
    const data = await jsonResponse<{ user: any; session: any }>(res);
    if (data.session?.access_token) {
      await setAuthToken(data.session.access_token);
    }
    return data;
  },

  logout: async () => {
    await authSignOut();
  },

  resetPassword: async (email: string) => {
    const res = await apiRequest('/auth-reset-password', { method: 'POST', body: { email } });
    return jsonResponse<{ success: boolean }>(res);
  },

  getSession: async () => {
    const res = await apiRequest('/auth-session', { method: 'GET', requiresAuth: true });
    return jsonResponse<{ user: any }>(res);
  },

  // Groups
  listGroups: async () => {
    const res = await apiRequest('/groups-list', { method: 'GET', requiresAuth: true });
    return jsonResponse<any[]>(res);
  },

  createGroup: async (data: { church_id: string; name: string; description?: string; target_area?: string }) => {
    const res = await apiRequest('/groups-create', { method: 'POST', body: data, requiresAuth: true });
    return jsonResponse<any>(res);
  },

  // Campaigns
  listCampaigns: async () => {
    const res = await apiRequest('/campaigns-list', { method: 'GET', requiresAuth: true });
    return jsonResponse<any[]>(res);
  },

  createCampaign: async (data: { church_id: string; title: string; description?: string; location?: string }) => {
    const res = await apiRequest('/campaigns-create', { method: 'POST', body: data, requiresAuth: true });
    return jsonResponse<any>(res);
  },

  // People
  listPeople: async () => {
    const res = await apiRequest('/people-list', { method: 'GET', requiresAuth: true });
    return jsonResponse<any[]>(res);
  },

  registerPerson: async (data: {
    church_id: string;
    first_name: string;
    phone?: string;
    general_area?: string;
    notes?: string;
    consent_given: boolean;
    allow_call: boolean;
    allow_whatsapp: boolean;
  }) => {
    const res = await apiRequest('/people-create', { method: 'POST', body: data, requiresAuth: true });
    return jsonResponse<{ person: any; consentId: string | null }>(res);
  },

  // Churches
  listChurches: async () => {
    const res = await apiRequest('/churches-list', { method: 'GET', requiresAuth: true });
    return jsonResponse<any[]>(res);
  },

  createChurch: async (data: {
    name: string;
    city?: string;
    country?: string;
    contact_email?: string;
    phone?: string;
    plan?: string;
  }) => {
    const res = await apiRequest('/churches-create', { method: 'POST', body: data, requiresAuth: true });
    return jsonResponse<{ church: any }>(res);
  },

  joinChurch: async (churchId: string) => {
    const res = await apiRequest('/churches-join', { method: 'POST', body: { church_id: churchId }, requiresAuth: true });
    return jsonResponse<{ membership: any }>(res);
  },

  joinChurchByCode: async (inviteToken: string) => {
    const res = await apiRequest('/churches-join', { method: 'POST', body: { invite_token: inviteToken }, requiresAuth: true });
    return jsonResponse<{ role?: string }>(res);
  },

  // Campaign detail
  getCampaignDetail: async (campaignId: string) => {
    const res = await apiRequest(`/campaigns-detail?id=${encodeURIComponent(campaignId)}`, { method: 'GET', requiresAuth: true });
    return jsonResponse<any>(res);
  },

  // Campaign reports
  listCampaignReports: async (campaignId: string) => {
    const res = await apiRequest(`/campaign-reports-list?campaign_id=${encodeURIComponent(campaignId)}`, { method: 'GET', requiresAuth: true });
    return jsonResponse<any[]>(res);
  },

  createCampaignReport: async (data: {
    campaign_id: string;
    church_id: string;
    submitted_by: string;
    participants_count: number;
    encounters_count: number;
    summary: string;
    challenges?: string | null;
    needs_for_next?: string | null;
  }) => {
    const res = await apiRequest('/campaign-reports-create', { method: 'POST', body: data, requiresAuth: true });
    return jsonResponse<any>(res);
  },

  // Bible favorites
  listBibleFavorites: async () => {
    const res = await apiRequest('/bible-favorites-list', { method: 'GET', requiresAuth: true });
    return jsonResponse<any[]>(res);
  },

  toggleBibleFavorite: async (data: {
    book: string;
    chapter: number;
    verse: number;
    verse_text?: string;
    translation?: string;
  }) => {
    const res = await apiRequest('/bible-favorites-toggle', { method: 'POST', body: data, requiresAuth: true });
    return jsonResponse<{ action: string }>(res);
  },

  // Media
  listLiveStreams: async () => {
    const res = await apiRequest('/media-live-streams-list', { method: 'GET', requiresAuth: true });
    return jsonResponse<any[]>(res);
  },

  listMediaItems: async (type?: 'audio' | 'video') => {
    const url = type ? `/media-items-list?type=${type}` : '/media-items-list';
    const res = await apiRequest(url, { method: 'GET', requiresAuth: true });
    return jsonResponse<any[]>(res);
  },

  listMediaSeries: async () => {
    const res = await apiRequest('/media-series-list', { method: 'GET', requiresAuth: true });
    return jsonResponse<any[]>(res);
  },
};
