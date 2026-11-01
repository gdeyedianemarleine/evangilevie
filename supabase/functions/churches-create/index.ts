import {
  cleanString,
  createServiceClient,
  dbErrorResponse,
  errorResponse,
  handle,
  isEmail,
  jsonResponse,
  readJson,
  requireAuth
} from '../_shared/helpers.ts';

// Onboarding : création d'un espace d'église ; le créateur en devient administrateur.
// La formule est TOUJOURS « decouverte » (le champ `plan` du client est ignoré).
const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;

  const name = cleanString(body.name, 255);
  if (!name || name.length < 2) return errorResponse("Le nom de l'église est obligatoire", 400, 'INVALID_INPUT');
  if (body.contact_email && !isEmail(body.contact_email)) return errorResponse('E-mail de contact invalide', 400, 'INVALID_INPUT');

  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80) || 'eglise';
  const slug = `${base}-${crypto.randomUUID().slice(0, 6)}`;

  const service = createServiceClient();
  const { data: church, error: churchError } = await service
    .from('churches')
    .insert({
      name,
      slug,
      city: cleanString(body.city, 100),
      country: cleanString(body.country, 100) ?? "Côte d'Ivoire",
      contact_email: cleanString(body.contact_email, 255),
      phone: cleanString(body.phone, 50),
      address: cleanString(body.address, 255),
      denomination: cleanString(body.denomination, 150),
      description: cleanString(body.description, 5000),
      plan: 'decouverte',
      is_active: true,
      created_by: ctx.user.id,
    })
    .select()
    .single();
  if (churchError) return dbErrorResponse(churchError, "Impossible de créer l'église");

  const { error: memberError } = await service
    .from('church_members')
    .insert({ church_id: church.id, user_id: ctx.user.id, role: 'admin', status: 'active' });
  if (memberError) {
    await service.from('churches').delete().eq('id', church.id); // pas d'église orpheline
    return dbErrorResponse(memberError, "Impossible de créer l'église");
  }
  return jsonResponse({ church });
});

Deno.serve(handler);
export default handler;
