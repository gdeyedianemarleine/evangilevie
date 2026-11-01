import {
  cleanString,
  dbErrorResponse,
  errorResponse,
  handle,
  isUuid,
  jsonResponse,
  readJson,
  requireAuth
} from '../_shared/helpers.ts';

// Revue d'un compte rendu par un administrateur : approved | returned | rejected | archived.
// Un renvoi en correction exige un commentaire ; l'auteur est notifié. Revue historisée + auditée.
const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<{ report_id?: string; decision?: string; comment?: string }>(req);
  if (body instanceof Response) return body;
  if (!isUuid(body.report_id)) return errorResponse('report_id invalide', 400, 'INVALID_INPUT');
  if (!['approved', 'returned', 'rejected', 'archived'].includes(body.decision ?? '')) {
    return errorResponse('decision invalide (approved | returned | rejected | archived)', 400, 'INVALID_INPUT');
  }

  const { data, error } = await ctx.db.rpc('review_campaign_report', {
    p_report_id: body.report_id,
    p_decision: body.decision,
    p_comment: cleanString(body.comment, 5000),
  });
  if (error) return dbErrorResponse(error, 'Impossible d\'enregistrer la revue');
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
