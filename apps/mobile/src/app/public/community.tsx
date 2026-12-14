import { shareCommunity } from '../../lib/shareCommunity';
import React, { useRef, useState } from 'react';
import { View, Text, Linking, Platform, Switch } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { z } from 'zod';
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { useAuth } from '../../hooks/useAuth';
import { useScreenFocused } from '../../components/ui/AppModal';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Explore, Picks, s } from '../../components/ui/Explore';
import { AudioClip, Report, Voice } from '../../components/media/CommunityControls';
import { useToast } from '../../components/ui/Toast';
import { db, throwIfError } from '../../lib/postgrest';
import { uuidv4 } from '../../lib/uuid';
import { review, youtubeId } from '../../lib/review';
import { confirmAction } from '../../lib/confirm';
import { toUserMessage } from '../../lib/errors';
import { formatDateTime } from '../../lib/dates';

const modes = ['Témoignages', 'Vocaux', 'Directs'];
const categories = ['stories', 'voice', 'live'];
const types = [
  ['Foi', 'Fortification', 'Exhortation'],
  ['Prière vocale'],
  ['Culte', 'Film chrétien', 'Concert'],
];
type Post = {
  id: number;
  subject: string;
  body: string;
  kind: string;
  video: string | null;
  created_at: string;
  mine: boolean;
};
export default function Community() {
  const params = useLocalSearchParams();
  const [mode, select] = useState(params.voice === '1' ? 1 : 0);
  const { user } = useAuth(),
    router = useRouter();
  return (
    <Explore title="En communauté">
      <Picks items={modes} index={mode} choose={select} />
      {!user ? (
        <>
          <Text style={s.body}>Connectez-vous pour accéder aux publications partagées entre membres.</Text>
          <Button title="Se connecter" onPress={() => router.push('/(auth)/login')} />
        </>
      ) : (
        <Board key={mode + user.id} mode={mode} uid={user.id} />
      )}
    </Explore>
  );
}
function Board({ uid, mode }: { uid: string; mode: number }) {
  const [open, show] = useState(false);
  const focused = useScreenFocused();
  const query = useInfiniteQuery({
    queryKey: ['community-media', uid, mode],
    initialPageParam: null as number | null,
    queryFn: async ({ pageParam }) => {
      const r = await db.rpc<Post[]>('media_page', { category: categories[mode], before_id: pageParam });
      if (r.error?.code === 'PGRST202') throw Error('Cet espace reste à activer sur Supabase.');
      const rows = throwIfError(r);
      if (!Array.isArray(rows)) throw Error('Lecture impossible');
      return rows;
    },
    getNextPageParam: (page) => (page.length === 12 ? page[11].id : undefined),
    gcTime: 0,
    retry: 1,
    enabled: focused,
    refetchInterval: focused && !open ? 30000 : false,
  });
  const refresh = () => void query.refetch();
  const title = ['Partager mon témoignage', 'Enregistrer une prière', 'Proposer un direct'][mode];
  if (open) return <Composer mode={mode} close={() => show(false)} refresh={refresh} />;
  return (
    <>
      <View style={s.band}>
        <Text style={s.gold}>ESPACE PARTAGÉ</Text>
        <Text style={s.title}>
          {['Des paroles qui relèvent', 'Unissons nos voix', 'À regarder ensemble'][mode]}
        </Text>
        <Text style={[s.body, { color: 'white' }]}>
          {
            [
              'Foi, encouragement et exhortation dans le respect de chacun.',
              'Écoutez une prière ou lisez sa transcription automatique.',
              'Cultes, films et concerts diffusés sur YouTube. La chaîne contrôle les horaires et les rediffusions. Seuls les titres et descriptions sont modérés.',
            ][mode]
          }
        </Text>
      </View>
      <Button title={title} onPress={() => show(true)} />
      {query.isError && <Text style={s.error}>{toUserMessage(query.error)}</Text>}
      <Button title="Actualiser" variant="ghost" loading={query.isFetching} onPress={refresh} />
      {query.data?.pages[0]?.length === 0 && <Text style={s.body}>Aucune publication pour le moment.</Text>}
      {query.data?.pages.flat().map((item) => <Card key={item.id} item={item} refresh={refresh} />)}
      {query.hasNextPage && (
        <Button title="Voir la suite" variant="outline" onPress={() => void query.fetchNextPage()} />
      )}
    </>
  );
}
function Composer({ mode, close, refresh }: { mode: number; close: () => void; refresh: () => void }) {
  const [subject, setSubject] = useState(''),
    [body, setBody] = useState(''),
    [url, setUrl] = useState(''),
    [audio, setAudio] = useState(''),
    [i, choose] = useState(0),
    [consent, agree] = useState(false);
  const toast = useToast();
  const token = useRef(uuidv4());
  const video = youtubeId(url);
  const valid =
    z.string().trim().min(3).max(100).safeParse(subject).success &&
    (mode === 1 ? !!audio : z.string().trim().min(5).max(2000).safeParse(body).success) &&
    (mode !== 2 || !!video);
  const send = useMutation({
    mutationFn: () => review({ subject, body, kind: types[mode][i], video, audio, token: token.current }),
    onSuccess: () => {
      toast.success('Publication partagée');
      close();
      refresh();
    },
  });
  const busy = send.isPending;
  return (
    <View style={s.card}>
      <Text style={s.heading}>{modes[mode]}</Text>
      {mode !== 1 && (
        <Picks
          items={types[mode]}
          index={i}
          choose={(v) => {
            if (!busy) choose(v);
          }}
        />
      )}
      <Input
        label="Titre · 3 caractères minimum"
        staticLabel
        maxLength={100}
        value={subject}
        editable={!busy}
        onChangeText={setSubject}
      />
      {mode === 1 ? (
        <Voice disabled={busy} value={audio} change={setAudio} />
      ) : (
        <Input
          label="Texte · 5 caractères minimum"
          staticLabel
          multiline
          style={{ minHeight: 110 }}
          maxLength={2000}
          editable={!busy}
          value={body}
          onChangeText={setBody}
        />
      )}
      {mode === 2 && (
        <Input
          label="Adresse YouTube de la diffusion autorisée"
          placeholder="https://www.youtube.com/live/…"
          staticLabel
          value={url}
          autoCapitalize="none"
          editable={!busy}
          onChangeText={setUrl}
          error={url && !video ? 'Lien YouTube invalide' : undefined}
        />
      )}
      <Text style={s.body}>
        Je consens au contrôle par OpenAI{mode === 1 ? ' et à la transcription de ma voix' : ''}, puis au
        partage avec tous les comptes connectés. Je détiens les droits nécessaires. Je peux supprimer ma
        publication.
      </Text>
      <Switch
        accessibilityLabel="Consentement au partage"
        value={consent}
        disabled={busy}
        onValueChange={agree}
      />
      {send.isError && <Text style={s.error}>{toUserMessage(send.error)}</Text>}
      <Button
        title="Vérifier et publier"
        disabled={!valid || !consent}
        loading={busy}
        onPress={() => send.mutate()}
      />
      <Button title="Annuler" variant="ghost" disabled={busy} onPress={close} />
    </View>
  );
}
function Card({ item, refresh }: { item: Post; refresh: () => void }) {
  const [watch, setWatch] = useState(false);
  const toast = useToast();
  const url = 'https://www.youtube.com/watch?v=' + item.video;
  const clip = useQuery({
    queryKey: ['community-media', 'audio', item.id],
    enabled: false,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const r = throwIfError(await db.rpc<string>('media_audio', { item: item.id }));
      if (!r) throw Error('Audio retiré');
      return r;
    },
  });
  const remove = useMutation({
    mutationFn: async () => {
      if (!throwIfError(await db.rpc('remove_media', { item: item.id }))) throw Error('Retrait impossible');
    },
    onSuccess: refresh,
    onError: (e) => toast.error('Retrait impossible', toUserMessage(e)),
  });
  return (
    <View style={s.card}>
      <Text style={s.label}>
        {item.kind} · {formatDateTime(item.created_at)}
      </Text>
      <Text style={s.heading}>{item.subject}</Text>
      {item.kind === 'Prière vocale' &&
        (clip.data ? (
          <AudioClip value={clip.data} />
        ) : (
          <Button
            title={clip.isError ? 'Réessayer la lecture' : 'Charger le vocal'}
            loading={clip.isFetching}
            onPress={() => void clip.refetch()}
          />
        ))}
      <Text style={s.body}>{item.body}</Text>
      {item.video && (
        <>
          {Platform.OS === 'web' &&
            (watch ? (
              <iframe
                title={item.subject}
                style={{ width: '100%', aspectRatio: '16 / 9', border: 0 }}
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                src={'https://www.youtube-nocookie.com/embed/' + item.video}
              />
            ) : (
              <Button title="Regarder ici" onPress={() => setWatch(true)} />
            ))}
          <Button
            title="Ouvrir sur YouTube"
            variant="outline"
            onPress={() => {
              if (Platform.OS === 'web') window.location.assign(url);
              else void Linking.openURL(url);
            }}
          />
          <Button
            variant="ghost"
            title="Partager le lien"
            onPress={() => void shareCommunity(item.subject + ' ' + url, (msg) => toast.info(msg))}
          />
          <Text selectable style={s.label}>
            {url}
          </Text>
        </>
      )}
      {item.mine ? (
        <Button
          title="Retirer"
          variant="ghost"
          loading={remove.isPending}
          onPress={async () => {
            if (
              await confirmAction({
                title: 'Supprimer la publication ?',
                message: 'Le retrait sera définitif pour tous.',
                destructive: true,
              })
            )
              remove.mutate();
          }}
        />
      ) : (
        <Report id={item.id} kind={item.kind} refresh={refresh} />
      )}
    </View>
  );
}
