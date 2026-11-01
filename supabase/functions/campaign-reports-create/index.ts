import {
  cleanString,
  dbErrorResponse,
  errorResponse,
  handle,
  isIsoDate,
  isUuid,
  jsonResponse,
  readJson,
  requireAuth,
  requireMembership
} from '../_shared/helpers.ts';

type CreateReportBody = {
  church_id?: string;
  campaign_id?: string;
  group_id?: string | null;
  report_date?: string;
  participants_count?: number;
  encounters_count?: number;
  summary?: string;
  challenges?: string | null;
  needs_for_next?: string | null;
  resources_used?: string | null;
  improvement_proposals?: string | null;
  status?: 'draft' | 'submitted';
  submitted_by?: string; // ignoré : l'auteur est toujours l'utilisateur authentifié
};

const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<CreateReportBody>(req);
  if (body instanceof Response) return body;

  const membership = await requireMembership(ctx.user.id, body.church_id);
  if (membership instanceof Response) return membership;
  if (!isUuid(body.campaign_id)) return errorResponse('campaign_id invalide', 400, 'INVALID_INPUT');
  if (body.group_id != null && !isUuid(body.group_id)) return errorResponse('group_id invalide', 400, 'INVALID_INPUT');

  const summary = cleanString(body.summary, 10000);
  if (!summary) return errorResponse('Le résumé est obligatoire', 400, 'INVALID_INPUT');
  const participants = Number(body.participants_count ?? 0);
  const encounters = Number(body.encounters_count ?? 0);
  if (!Number.isInteger(participants) || participants < 0 || !Number.isInteger(encounters) || encounters < 0) {
    return errorResponse('Les compteurs doivent être des entiers positifs', 400, 'INVALID_INPUT');
  }
  const status = body.status === 'draft' ? 'draft' : 'submitted';

  const { data, error } = await ctx.db
    .from('campaign_reports')
    .insert({
      church_id: body.church_id,
      campaign_id: body.campaign_id,
      group_id: body.group_id ?? null,
      submitted_by: ctx.user.id,
      report_date: isIsoDate(body.report_date) ? body.report_date.slice(0, 10) : undefined,
      participants_count: participants,
      encounters_count: encounters,
      summary,
      challenges: cleanString(body.challenges, 5000),
      needs_for_next: cleanString(body.needs_for_next, 5000),
      resources_used: cleanString(body.resources_used, 5000),
      improvement_proposals: cleanString(body.improvement_proposals, 5000),
      status,
    })
    .select()
    .single();
  if (error) return dbErrorResponse(error, 'Impossible de créer le compte rendu');
  return jsonResponse(data);
});

Deno.serve(handler);
export default handler;
