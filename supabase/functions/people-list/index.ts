import {
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

// Liste des personnes rencontrées VISIBLES par l'utilisateur (RLS par rôle : admin = tout ;
// membre = ses fiches et ses suivis ; responsable = fiches de ses groupes).
// Coordonnées masquées sans consentement actif (vue people_directory).
// Paramètres : church_id, status, campaign_id, group_id, q, limit (<= 200), offset
const STATUSES = ['none', 'accepted', 'to_plan', 'planned', 'done', 'pending', 'stopped_by_person', 'to_delete'];

const handler = handle(['GET'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const p = new URL(req.url).searchParams;
  for (const key of ['church_id', 'campaign_id', 'group_id']) {
    const v = p.get(key);
    if (v && !isUuid(v)) return errorResponse(`${key} invalide`, 400, 'INVALID_INPUT');
  }
  const limit = Math.min(Math.max(Number(p.get('limit') ?? 100) || 100, 1), 200);
  const offset = Math.max(Number(p.get('offset') ?? 0) || 0, 0);

  let query = ctx.db
    .from('people_directory')
    .select('*')
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);
  if (p.get('church_id')) query = query.eq('church_id', p.get('church_id')!);
  if (p.get('campaign_id')) query = query.eq('campaign_id', p.get('campaign_id')!);
  if (p.get('group_id')) query = query.eq('group_id', p.get('group_id')!);
  const status = p.get('status');
  if (status && STATUSES.includes(status)) query = query.eq('follow_up_status', status);
  const q = p.get('q')?.trim().slice(0, 100).replace(/[%_,()\\*.:]/g, ' ').trim();
  if (q) query = query.or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%`);

  const { data, error } = await query;
  if (error) return dbErrorResponse(error, 'Impossible de charger les personnes rencontrées');
  return jsonResponse(data ?? []);
});

Deno.serve(handler);
export default handler;
