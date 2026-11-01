import {
  createServiceClient,
  dbErrorResponse,
  errorResponse,
  handle,
  isPlatformSuperAdmin,
  isUuid,
  jsonResponse,
  readJson,
  requireAuth
} from '../_shared/helpers.ts';

// Activation / suspension d'un espace : RÉSERVÉ au super-administrateur de la plateforme (§6.A),
// opération journalisée dans saas_audit_logs.
const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<{ church_id?: string; is_active?: boolean; reason?: string }>(req);
  if (body instanceof Response) return body;
  if (!isUuid(body.church_id)) return errorResponse('church_id invalide', 400, 'INVALID_INPUT');
  if (typeof body.is_active !== 'boolean') return errorResponse('is_active (booléen) requis', 400, 'INVALID_INPUT');

  if (!(await isPlatformSuperAdmin(ctx.user.id))) {
    return errorResponse('Réservé au super-administrateur de la plateforme', 403, 'FORBIDDEN');
  }

  const service = createServiceClient();
  const { data, error } = await service
    .from('churches')
    .update({ is_active: body.is_active })
    .eq('id', body.church_id)
    .select()
    .maybeSingle();
  if (error) return dbErrorResponse(error, "Impossible de modifier l'église");
  if (!data) return errorResponse('Église introuvable', 404, 'NOT_FOUND');

  await service.from('saas_audit_logs').insert({
    actor_id: ctx.user.id,
    actor_email: ctx.user.email,
    action: body.is_active ? 'church.activated' : 'church.suspended',
    target_type: 'church',
    target_id: body.church_id,
    details: { reason: typeof body.reason === 'string' ? body.reason.slice(0, 500) : null },
    severity: body.is_active ? 'info' : 'warning',
  });
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
