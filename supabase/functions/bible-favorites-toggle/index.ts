import {
  cleanString,
  dbErrorResponse,
  errorResponse,
  handle,
  jsonResponse,
  readJson,
  requireAuth
} from '../_shared/helpers.ts';

type ToggleBody = { book?: string; chapter?: number; verse?: number; verse_text?: string; translation?: string; personal_note?: string };

const handler = handle(['POST'], async (req) => {
  const ctx = await requireAuth(req);
  if (ctx instanceof Response) return ctx;
  const body = await readJson<ToggleBody>(req);
  if (body instanceof Response) return body;

  const book = cleanString(body.book, 50);
  const chapter = Number(body.chapter);
  const verse = Number(body.verse);
  const translation = cleanString(body.translation, 20) ?? 'LSG1910';
  if (!book || !Number.isInteger(chapter) || chapter < 1 || !Number.isInteger(verse) || verse < 1) {
    return errorResponse('Livre, chapitre et verset valides requis', 400, 'INVALID_INPUT');
  }

  const { data: existing, error: findError } = await ctx.db
    .from('bible_favorites')
    .select('id')
    .eq('user_id', ctx.user.id)
    .eq('book', book)
    .eq('chapter', chapter)
    .eq('verse', verse)
    .eq('translation', translation)
    .maybeSingle();
  if (findError) return dbErrorResponse(findError);

  if (existing) {
    const { error } = await ctx.db.from('bible_favorites').delete().eq('id', existing.id);
    if (error) return dbErrorResponse(error);
    return jsonResponse({ action: 'removed' });
  }

  const { data, error } = await ctx.db
    .from('bible_favorites')
    .insert({
      user_id: ctx.user.id,
      book,
      chapter,
      verse,
      translation,
      verse_text: cleanString(body.verse_text, 5000) ?? '',
      personal_note: cleanString(body.personal_note, 2000),
    })
    .select()
    .single();
  if (error) return dbErrorResponse(error);
  return jsonResponse({ action: 'added', favorite: data });
});

Deno.serve(handler);
export default handler;
