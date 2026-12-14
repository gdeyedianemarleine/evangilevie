// ====================================================================
// ÉVANGILE CONNECT — CLIENT POSTGREST (MOBILE)
// Accès direct aux tables via l'API REST Supabase (PostgREST) avec la
// clé publique « anon » + le jeton de l'utilisateur connecté.
// L'isolation multi-tenant est garantie par les politiques RLS ; le
// client filtre en plus systématiquement par `church_id`.
// La clé `service_role` n'est JAMAIS utilisée ici.
// ====================================================================

import { supabaseAnonKey, supabaseUrl, isSupabaseConfigured } from './config';
import { getValidAccessToken, refreshSession } from './auth';
import { AppError } from './errors';
import { fetchWithTimeout } from './http';
import { readStoredValue, storageKeys, writeStoredValue } from './storage';

export { supabaseUrl, supabaseAnonKey, isSupabaseConfigured, readStoredValue, writeStoredValue };

/** Jeton d'accès valide (rafraîchi automatiquement). */
export async function getAccessToken(): Promise<string | null> {
  return getValidAccessToken();
}

export interface QueryError {
  message: string;
  code?: string;
  status?: number;
  details?: string | null;
  hint?: string | null;
  isNetwork?: boolean;
}

const invalidResponse = () => ({
  data: null,
  error: { code: 'INVALID_RESPONSE', message: 'Réponse du serveur illisible. Actualisez les données avant de réessayer.' },
});

export interface QueryResult<T = any> {
  data: T | null;
  error: QueryError | null;
  /** Nombre total de lignes (requêtes `count: 'exact'`) */
  count?: number | null;
}

type FilterOperator =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'like'
  | 'ilike'
  | 'in'
  | 'is'
  | 'cs'
  | 'ov';

interface Filter {
  column: string;
  operator: FilterOperator | 'or' | 'not';
  value: unknown;
  negatedOperator?: FilterOperator;
}

export interface SelectOptions {
  count?: 'exact' | 'planned' | 'estimated';
  head?: boolean;
}

export interface OrderOptions {
  ascending?: boolean;
  nullsFirst?: boolean;
}

/** Échappe une valeur pour un filtre PostgREST (listes, or=…). */
function quoteValue(value: unknown): string {
  const str = String(value);
  if (/[,.:()"\s]/.test(str)) return `"${str.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  return str;
}

function formatValue(operator: FilterOperator, value: unknown): string {
  if (operator === 'in') {
    return `(${(value as unknown[]).map(quoteValue).join(',')})`;
  }
  if (operator === 'cs' || operator === 'ov') {
    const arr = Array.isArray(value) ? value : [value];
    return `{${arr.map((v) => quoteValue(v)).join(',')}}`;
  }
  if (operator === 'is') {
    return value === null ? 'null' : String(value);
  }
  return String(value);
}

async function parseError(response: Response): Promise<QueryError> {
  let payload: any = null;
  try {
    payload = await response.json();
  } catch {}
  return {
    message: payload?.message || payload?.msg || payload?.error || `HTTP ${response.status}`,
    code: payload?.code ? String(payload.code) : String(response.status),
    status: response.status,
    details: payload?.details ?? null,
    hint: payload?.hint ?? null,
  };
}

async function authorizedFetch(url: string, init: RequestInit): Promise<Response> {
  const doFetch = async (token: string | null) => {
    const headers = { ...(init.headers as Record<string, string>) };
    headers.apikey = supabaseAnonKey;
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetchWithTimeout(url, { ...init, headers });
  };

  const token = await getAccessToken();
  let response = await doFetch(token);
  // Jeton refusé (expiré côté serveur) : un rafraîchissement puis une nouvelle tentative.
  if (response.status === 401 && token) {
    const refreshed = await refreshSession();
    if (refreshed?.access_token) {
      response = await doFetch(refreshed.access_token);
    }
  }
  return response;
}

export class QueryBuilder<T = any> implements PromiseLike<QueryResult<T>> {
  private table: string;
  private method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET';
  private body: unknown = null;
  private filters: Filter[] = [];
  private orders: { column: string; options?: OrderOptions }[] = [];
  private limitCount: number | null = null;
  private offsetCount: number | null = null;
  private selectColumns: string | null = null;
  private selectOptions: SelectOptions | null = null;
  private expectSingle: 'single' | 'maybeSingle' | null = null;
  private upsertConflict: string | undefined;
  private isUpsert = false;
  private ignoreDuplicates = false;

  constructor(table: string) {
    this.table = table;
  }

  select(columns?: string, options?: SelectOptions): this {
    this.selectColumns = columns ?? '*';
    this.selectOptions = options ?? null;
    return this;
  }

  insert(payload: unknown): this {
    this.method = 'POST';
    this.body = payload;
    return this;
  }

  update(payload: unknown): this {
    this.method = 'PATCH';
    this.body = payload;
    return this;
  }

  delete(): this {
    this.method = 'DELETE';
    return this;
  }

  upsert(payload: unknown, options?: { onConflict?: string; ignoreDuplicates?: boolean }): this {
    this.method = 'POST';
    this.body = payload;
    this.isUpsert = true;
    this.upsertConflict = options?.onConflict;
    this.ignoreDuplicates = Boolean(options?.ignoreDuplicates);
    return this;
  }

  private push(column: string, operator: FilterOperator, value: unknown): this {
    this.filters.push({ column, operator, value });
    return this;
  }

  eq(column: string, value: unknown): this {
    return value === null ? this.push(column, 'is', null) : this.push(column, 'eq', value);
  }
  neq(column: string, value: unknown): this {
    return this.push(column, 'neq', value);
  }
  gt(column: string, value: unknown): this {
    return this.push(column, 'gt', value);
  }
  gte(column: string, value: unknown): this {
    return this.push(column, 'gte', value);
  }
  lt(column: string, value: unknown): this {
    return this.push(column, 'lt', value);
  }
  lte(column: string, value: unknown): this {
    return this.push(column, 'lte', value);
  }
  like(column: string, value: unknown): this {
    return this.push(column, 'like', value);
  }
  ilike(column: string, value: unknown): this {
    return this.push(column, 'ilike', value);
  }
  in(column: string, values: unknown[]): this {
    return this.push(column, 'in', values);
  }
  is(column: string, value: null | boolean): this {
    return this.push(column, 'is', value);
  }
  contains(column: string, values: unknown[]): this {
    return this.push(column, 'cs', values);
  }
  /** Négation d'un opérateur : .not('revoked_at', 'is', null) */
  not(column: string, operator: FilterOperator, value: unknown): this {
    this.filters.push({ column, operator: 'not', value, negatedOperator: operator });
    return this;
  }
  /** Filtre OU brut PostgREST : .or('first_name.ilike.*abc*,phone.ilike.*abc*') */
  or(expression: string): this {
    this.filters.push({ column: 'or', operator: 'or', value: expression });
    return this;
  }

  order(column: string, options?: OrderOptions): this {
    this.orders.push({ column, options });
    return this;
  }

  limit(count: number): this {
    this.limitCount = count;
    return this;
  }

  range(from: number, to: number): this {
    this.offsetCount = from;
    this.limitCount = to - from + 1;
    return this;
  }

  single(): this {
    this.expectSingle = 'single';
    return this;
  }

  maybeSingle(): this {
    this.expectSingle = 'maybeSingle';
    return this;
  }

  /** URL de la requête (exposée pour les tests unitaires). */
  buildUrl(): string {
    const params: string[] = [];

    for (const filter of this.filters) {
      if (filter.operator === 'or') {
        params.push(`or=${encodeURIComponent(`(${String(filter.value)})`)}`);
        continue;
      }
      if (filter.operator === 'not' && filter.negatedOperator) {
        params.push(
          `${filter.column}=not.${filter.negatedOperator}.${encodeURIComponent(
            formatValue(filter.negatedOperator, filter.value),
          )}`,
        );
        continue;
      }
      const op = filter.operator as FilterOperator;
      params.push(`${filter.column}=${op}.${encodeURIComponent(formatValue(op, filter.value))}`);
    }

    if (this.selectColumns) {
      params.push(`select=${encodeURIComponent(this.selectColumns.replace(/\s+/g, ''))}`);
    }

    for (const order of this.orders) {
      const dir = order.options?.ascending === false ? 'desc' : 'asc';
      const nulls = order.options?.nullsFirst ? 'nullsfirst' : 'nullslast';
      params.push(`order=${order.column}.${dir}.${nulls}`);
    }

    if (this.limitCount !== null) params.push(`limit=${this.limitCount}`);
    if (this.offsetCount !== null) params.push(`offset=${this.offsetCount}`);
    if (this.isUpsert && this.upsertConflict) {
      params.push(`on_conflict=${encodeURIComponent(this.upsertConflict)}`);
    }

    const query = params.length ? `?${params.join('&')}` : '';
    return `${supabaseUrl}/rest/v1/${this.table}${query}`;
  }

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };

    const prefer: string[] = [];
    if (this.method !== 'GET') {
      prefer.push(this.selectColumns ? 'return=representation' : 'return=minimal');
    }
    if (this.selectOptions?.count) prefer.push(`count=${this.selectOptions.count}`);
    if (this.isUpsert) {
      prefer.push(this.ignoreDuplicates ? 'resolution=ignore-duplicates' : 'resolution=merge-duplicates');
    }
    if (prefer.length) headers.Prefer = prefer.join(',');
    return headers;
  }

  private async execute(): Promise<QueryResult<T>> {
    const useHead = this.method === 'GET' && this.selectOptions?.head === true;
    let response: Response;
    try {
      response = await authorizedFetch(this.buildUrl(), {
        method: useHead ? 'HEAD' : this.method,
        headers: this.buildHeaders(),
        body: this.method === 'GET' || this.method === 'DELETE' ? undefined : JSON.stringify(this.body ?? {}),
      });
    } catch (e: any) {
      return {
        data: null,
        error: { message: e?.message || 'Network request failed', code: 'NETWORK', isNetwork: true },
      };
    }

    if (!response.ok) {
      return { data: null, error: await parseError(response) };
    }

    const countHeader = response.headers.get('Content-Range');
    const rawCount = countHeader ? Number(countHeader.split('/')[1]) : NaN;
    const count = Number.isFinite(rawCount) ? rawCount : null;

    if (useHead) return { data: null, error: null, count };
    if (response.status === 204 && this.expectSingle === 'single') return invalidResponse();
    if (response.status === 204 || response.status === 201 && !this.selectColumns) {
      return { data: (this.expectSingle ? null : []) as any, error: null, count };
    }

    const text = await response.text();
    let payload: any = [];
    try {
      payload = text ? JSON.parse(text) : [];
    } catch {
      return invalidResponse();
    }

    if (this.expectSingle === 'maybeSingle') {
      const row = Array.isArray(payload) ? payload[0] ?? null : payload ?? null;
      return { data: row, error: null, count };
    }

    if (this.expectSingle === 'single') {
      const rows = Array.isArray(payload) ? payload : [payload];
      if (!rows.length || rows[0] == null) {
        return { data: null, error: { message: 'Élément introuvable ou accès refusé.', code: 'PGRST116' } };
      }
      return { data: rows[0], error: null, count };
    }

    return { data: payload, error: null, count };
  }

  then<TResult1 = QueryResult<T>, TResult2 = never>(
    onfulfilled?: ((value: QueryResult<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

export async function rpc<T = any>(fnName: string, params: Record<string, unknown> = {}): Promise<QueryResult<T>> {
  let response: Response;
  try {
    response = await authorizedFetch(`${supabaseUrl}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(params),
    });
  } catch (e: any) {
    return { data: null, error: { message: e?.message || 'Network request failed', code: 'NETWORK', isNetwork: true } };
  }

  if (!response.ok) return { data: null, error: await parseError(response) };
  const text = await response.text();
  try {
    return { data: (text ? JSON.parse(text) : null) as T, error: null };
  } catch {
    return invalidResponse();
  }
}

/** Lève une AppError à partir d'un résultat PostgREST en erreur. */
export function throwIfError<T>(result: QueryResult<T>): T {
  if (result.error) {
    throw new AppError(result.error.message, {
      code: result.error.code,
      status: result.error.status,
      isNetwork: result.error.isNetwork,
    });
  }
  return result.data as T;
}

export const db = {
  from: <T = any>(table: string) => new QueryBuilder<T>(table),
  rpc,
};

/** Clés de stockage de session (compatibilité). */
export const sessionStorageKeys = {
  session: storageKeys.session,
  token: storageKeys.legacyToken,
};
