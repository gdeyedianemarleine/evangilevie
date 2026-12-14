import {
  handle,
  requireAuth,
  createServiceClient,
  jsonResponse,
  errorResponse,
  UUID_RE,
} from '../_shared/helpers.ts';
import { kinds, policy, verdict } from './policy.ts';

async function openai(path: string, body: FormData | object) {
  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) throw Error('configuration');
  const headers = new Headers({ Authorization: 'Bearer ' + key });
  if (!(body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const r = await fetch('https://api.openai.com/v1/' + path, {
    method: 'POST',
    headers,
    body: body instanceof FormData ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) throw Error('provider');
  return r.json();
}
async function review(kind: string, subject: string, body: string, video: string | null) {
  let metadata = '';
  if (video) {
    const resp = await fetch(
      'https://www.youtube.com/oembed?format=json&url=' +
        encodeURIComponent('https://www.youtube.com/watch?v=' + video),
      { signal: AbortSignal.timeout(6000) },
    );
    if (!resp.ok) return 'REVIEW';
    const meta = await resp.json();
    metadata = JSON.stringify([meta.title, meta.author_name]);
  }
  const content = JSON.stringify({ kind, subject, body, metadata });
  const safety = await openai('moderations', { model: 'omni-moderation-latest', input: content });
  const risk = safety.results?.[0];
  if (typeof risk?.flagged !== 'boolean') return 'REVIEW';
  const result = await openai('chat/completions', {
    model: Deno.env.get('REVIEW_MODEL') || 'gpt-4.1-mini',
    store: false,
    max_completion_tokens: 16,
    messages: [
      { role: 'system', content: policy },
      { role: 'user', content },
    ],
  });
  const decision = verdict(result.choices?.[0]?.message?.content?.trim());
  return risk.flagged && decision === 'ALLOW' ? 'REVIEW' : decision;
}
Deno.serve(
  handle(['POST'], async (req) => {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    if (Number(req.headers.get('content-length')) > 430000) return errorResponse('Fichier trop grand', 413);
    const input = await req.json().catch(() => null);
    if (!input || input.consent !== true || !kinds.includes(input.kind))
      return errorResponse('Envoi non autorisé');
    const db = createServiceClient(),
      actor = auth.user.id,
      kind: string = input.kind;
    const prayer = kind === 'Prière';
    const table = prayer ? 'community_prayers' : 'community_media';
    const { data: allowed, error } = await db.rpc('reserve_review', { actor_id: actor });
    if (error || !allowed) return errorResponse('Contrôle indisponible ou limite horaire atteinte.', 429);
    try {
      if (input.report) {
        if (!Number.isSafeInteger(input.report)) return errorResponse('Signalement incorrect');
        const { data } = await db
          .from(table)
          .select(prayer ? 'subject,body,reviewed_at' : 'subject,body,kind,video')
          .eq('id', input.report)
          .maybeSingle<{
            subject: string;
            body: string;
            kind: string;
            video: string | null;
            reviewed_at?: string;
          }>();
        if (!data || (prayer && !data.reviewed_at)) return errorResponse('Réexamen indisponible.', 404);
        const actual = prayer ? 'Prière' : data.kind;
        const check = () => review(actual, data.subject, data.body, prayer ? null : data.video);
        if ((await check()) === 'BLOCK' && (await check()) === 'BLOCK') {
          const deletion = await db.from(table).delete().eq('id', input.report);
          if (deletion.error) throw Error('delete');
          return jsonResponse({ removed: true });
        }
        return jsonResponse({ removed: false });
      }
      const subject = String(input.subject ?? '').trim();
      let body = String(input.body ?? '').trim();
      const video = ['Culte', 'Concert', 'Film chrétien'].includes(kind) ? String(input.video ?? '') : null;
      const audio = kind === 'Prière vocale' ? String(input.audio ?? '') : null;
      if (
        !UUID_RE.test(String(input.token)) ||
        subject.length < 3 ||
        subject.length > 100 ||
        (video !== null && !/^[\w-]{11}$/.test(video)) ||
        (audio === null && (body.length < 5 || body.length > (prayer ? 1000 : 2000)))
      )
        return errorResponse('Publication incomplète.');
      const previous = await db
        .from(table)
        .select('id')
        .eq('author_id', actor)
        .eq('request_id', input.token)
        .maybeSingle();
      if (previous.data) return jsonResponse(previous.data);
      if (audio !== null) {
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(audio) || audio.length > 400000)
          return errorResponse('Audio WebM attendu.');
        const bytes = Uint8Array.from(atob(audio), (x) => x.charCodeAt(0));
        if (bytes[0] !== 26 || bytes[1] !== 69 || bytes[2] !== 223 || bytes[3] !== 163)
          return errorResponse('Format audio incorrect.');
        const form = new FormData();
        form.append('file', new Blob([bytes], { type: 'audio/webm' }), 'priere.webm');
        form.append('model', 'gpt-4o-mini-transcribe');
        form.append('language', 'fr');
        const transcript = await openai('audio/transcriptions', form);
        body = transcript.text?.trim();
        if (!body || body.length > 5000) return errorResponse('Transcription impossible.');
      }
      const decision = await review(kind, subject, body, video);
      if (decision !== 'ALLOW')
        return errorResponse(
          decision === 'BLOCK'
            ? 'Publication refusée par la charte de la communauté.'
            : 'Le contrôle n’a pas pu valider ce contenu.',
          422,
        );
      const row = { author_id: actor, request_id: input.token, subject, body };
      const result = await db
        .from(table)
        .insert(prayer ? { ...row, reviewed_at: new Date().toISOString() } : { ...row, kind, video, audio })
        .select('id')
        .single();
      if (result.error) throw Error('insert');
      return jsonResponse(result.data);
    } catch {
      return errorResponse('Contrôle indisponible. Aucune nouvelle publication confirmée.', 503);
    }
  }),
);
