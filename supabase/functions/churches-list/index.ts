import {
  createServiceClient,
  dbErrorResponse,
  handle,
  jsonResponse,
  requireAuth
} from '../_shared/helpers.ts';

// Annuaire minimal des églises actives (pour une demande d'adhésion).
// Seules des informations publiques sont renvoyées (pas d'e-mail, téléphone ni formule).
const handler = handle(['GET'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const search = new URL(req.url).searchParams.get('q')?.trim().slice(0, 100);

  let query = createServiceClient()
    .from('churches')
    .select('id, name, slug, city, country, logo_url, denomination')
    .eq('is_active', true)
    .order('name', { ascending: true })
    .limit(200);
  if (search) query = query.ilike('name', `%${search.replace(/[%_,()\\]/g, ' ')}%`);

  const { data, error } = await query;
  if (error) return dbErrorResponse(error, 'Impossible de charger les églises');
  return jsonResponse(data ?? []);
});

Deno.serve(handler);
export default handler;
