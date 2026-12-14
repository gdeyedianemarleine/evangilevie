import { shareCommunity } from '../../lib/shareCommunity';
import { useToast } from '../../components/ui/Toast';
import React, { useState, useMemo } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { Explore, Picks, s } from '../../components/ui/Explore';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { AnimatedEntrance } from '../../components/motion/AnimatedEntrance';
import { useScreenFocused } from '../../components/ui/AppModal';
import { useAuth } from '../../hooks/useAuth';
import { db, throwIfError } from '../../lib/postgrest';
import { toUserMessage } from '../../lib/errors';
import { themes, bookNames, corpus, countQuestions, practice, Question, matches } from '../../lib/quiz';

export default function Quiz() {
  const scrollRef = React.useRef<ScrollView>(null);
  const top = React.useCallback(() => scrollRef.current?.scrollTo({ y: 0, animated: false }), []);
  const [mode, setMode] = useState(0);
  const { user } = useAuth();
  const router = useRouter();
  return (
    <Explore scrollRef={scrollRef} title="Quiz biblique">
      <Picks items={['Solo', 'Salle de quiz']} index={mode} choose={setMode} />
      {!mode ? (
        <Solo top={top} />
      ) : user ? (
        <Room top={top} key={user.id} uid={user.id} />
      ) : (
        <>
          <Text style={s.body}>Connectez-vous pour créer un duel ou rejoindre une équipe.</Text>
          <Button title="Se connecter" onPress={() => router.push('/(auth)/login')} />
        </>
      )}
    </Explore>
  );
}
function Answers({
  choices,
  choose,
  picked,
  correct,
  disabled,
}: {
  choices: string[];
  choose: (i: number) => void;
  picked: number | null;
  correct?: number;
  disabled?: boolean;
}) {
  return (
    <View style={{ gap: 9 }}>
      {choices.map((x, i) => (
        <Pressable
          key={i}
          accessibilityRole="button"
          disabled={disabled || picked != null}
          onPress={() => choose(i)}
          style={[
            s.card,
            {
              backgroundColor:
                correct === i
                  ? '#DAF8E8'
                  : picked === i
                    ? correct == null
                      ? '#DFEBFF'
                      : '#FFE1DF'
                    : 'white',
            },
          ]}
        >
          <Text style={s.body}>
            <Text style={s.label}>{'ABCD'[i]} </Text>
            {x}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
function Solo({ top }: { top: () => void }) {
  const [theme, setTheme] = useState(0),
    [book, setBook] = useState(0),
    [list, show] = useState(false);
  const [deck, setDeck] = useState<Question[]>([]),
    [turn, next] = useState(0),
    [score, setScore] = useState(0),
    [picked, pick] = useState<number | null>(null);
  const count = useMemo(
    () =>
      countQuestions(
        corpus()
          .filter((v) => (!book || book === v.book) && matches(v, theme))
          .map((v) => (book && v.unique ? { ...v, unique: false } : v)),
      ),
    [book, theme],
  );
  React.useEffect(top, [turn, deck, top]);
  const q = deck[turn];
  if (!deck.length)
    return (
      <>
        <View style={s.band}>
          <Text style={s.gold}>LOUIS SEGOND 1910 • HORS LIGNE</Text>
          <Text style={s.title}>{count.toLocaleString('fr-FR')} questions</Text>
          <Text style={[s.body, { color: 'white' }]}>
            Retrouvez un livre, complétez un verset ou reconnaissez son texte. Jusqu’à dix questions par
            série.
          </Text>
        </View>
        <Text style={s.heading}>Choisir un thème</Text>
        <Picks items={themes} index={theme} choose={setTheme} />
        <Button
          title={book ? bookNames[book - 1] : 'Les 66 livres'}
          variant="outline"
          onPress={() => show(!list)}
        />
        {list && (
          <Picks
            items={['Toute la Bible', ...bookNames]}
            index={book}
            choose={(i) => {
              setBook(i);
              show(false);
            }}
          />
        )}
        {!count && <Text style={s.body}>Aucun verset pour ce choix. Changez de thème ou de livre.</Text>}
        <Button
          title="Commencer la série"
          disabled={!count}
          onPress={() => {
            setDeck(practice(theme, book));
            next(0);
            setScore(0);
            pick(null);
          }}
        />
      </>
    );
  if (!q)
    return (
      <View style={s.band}>
        <Text style={s.gold}>SÉRIE TERMINÉE</Text>
        <Text style={s.title}>
          {score} / {deck.length} bonnes réponses
        </Text>
        <Button title="Nouvelle série" onPress={() => setDeck([])} />
      </View>
    );
  return (
    <AnimatedEntrance key={turn}>
      <View style={{ gap: 14 }}>
        <Text style={s.label}>
          Question {turn + 1} / {deck.length} · Score {score}
        </Text>
        <Text style={s.heading}>{q.prompt}</Text>
        <Answers
          choices={q.choices}
          picked={picked}
          correct={picked != null ? q.correct : undefined}
          choose={(i) => {
            pick(i);
            if (i === q.correct) setScore(score + 1);
          }}
        />
        {picked != null && (
          <View style={s.card}>
            <Text style={s.label}>
              {picked === q.correct ? 'Bravo !' : 'Bonne réponse · ' + 'ABCD'[q.correct]}
            </Text>
            <Text style={s.body}>{q.source}</Text>
            <Button
              title={turn + 1 === deck.length ? 'Voir mon score' : 'Question suivante'}
              onPress={() => {
                pick(null);
                next(turn + 1);
              }}
            />
          </View>
        )}
        <Button title="Quitter la série" variant="ghost" onPress={() => setDeck([])} />
      </View>
    </AnimatedEntrance>
  );
}
type State = {
  code: string;
  host: boolean;
  seat: number;
  mode: 'teams' | 'duel';
  turn: number;
  seconds: number;
  picked: number | null;
  players: { seat: number; points: number }[];
  card: Pick<Question, 'prompt' | 'choices'> | null;
};
async function play(action: string, pin: string, turn_no?: number, choice?: number) {
  const res = await db.rpc<State>('quiz_play', { action, pin, turn_no, choice });
  if (res.error?.code === 'PGRST202') throw Error('Les salles ne sont pas encore activées sur le serveur.');
  return throwIfError(res);
}
function Room({ uid, top }: { uid: string; top: () => void }) {
  const toast = useToast();
  const [pin, setPin] = useState(''),
    [code, setCode] = useState('');
  const client = useQueryClient(),
    focused = useScreenFocused();
  const key = (id: string) => ['quiz-room', uid, id];
  const state = useQuery({
    queryKey: key(code),
    queryFn: () => play('sync', code),
    enabled: !!code && focused,
    gcTime: 0,
    retry: 1,
    refetchInterval: (q) => (!focused || q.state.data?.turn === 8 ? false : 1500),
  });
  const room = state.data;
  React.useEffect(top, [room?.turn, top]);
  const move = useMutation({
    mutationFn: ({ action, i }: { action: string; i?: number }) => play(action, code || pin, room?.turn, i),
    onSuccess: async (data) => {
      await client.cancelQueries({ queryKey: key(data.code) });
      client.setQueryData(key(data.code), data);
      setCode(data.code);
    },
  });
  const busy = move.isPending;
  const valid = z
    .string()
    .regex(/^[0-9A-F]{8}$/)
    .safeParse(pin).success;
  const teams = room?.mode === 'teams';
  const points = (side: number) =>
    room?.players.filter((p) => p.seat % 2 === side).reduce((a, p) => a + p.points, 0) ?? 0;
  const a = points(1),
    b = points(0);
  return (
    <>
      {(move.error || state.error) && <Text style={s.error}>{toUserMessage(move.error || state.error)}</Text>}
      {!code ? (
        <>
          <View style={s.band}>
            <Text style={s.gold}>DÉFI SUR INVITATION</Text>
            <Text style={s.title}>8 questions • 20 s chacune</Text>
            <Text style={[s.body, { color: 'white' }]}>
              Jouez à deux ou entre équipes de même taille. Un point par bonne réponse. Les scores sont
              calculés après chaque manche.
            </Text>
          </View>
          <Button title="Créer un duel" disabled={busy} onPress={() => move.mutate({ action: 'duel' })} />
          <Button
            title="Créer deux équipes · 4 à 12 joueurs"
            variant="outline"
            disabled={busy}
            onPress={() => move.mutate({ action: 'teams' })}
          />
          <View style={s.card}>
            <Input
              label="Rejoindre une salle"
              staticLabel
              value={pin}
              placeholder="Code à 8 caractères"
              autoCapitalize="characters"
              maxLength={8}
              onChangeText={(v) => setPin(v.trim().toUpperCase())}
            />
            <Button
              title="Rejoindre"
              disabled={busy || !valid}
              onPress={() => move.mutate({ action: 'join' })}
            />
          </View>
        </>
      ) : (
        room && (
          <>
            <View style={s.band}>
              <Text selectable style={s.gold}>
                SALLE {room.code} · JOUEUR {room.seat}
              </Text>
              <Text style={s.title}>
                {teams ? 'Bleus' : 'Joueur 1'} {a} — {b} {teams ? 'Or' : 'Joueur 2'}
              </Text>
              <Text style={[s.body, { color: 'white' }]}>
                {room.players.length} joueurs{' '}
                {teams ? ' · Votre équipe ' + (room.seat % 2 ? 'bleue' : 'or') : ''}
              </Text>
            </View>
            {room.turn === -2 && (
              <>
                <Button
                  title="Partager le code"
                  variant="outline"
                  onPress={() =>
                    void shareCommunity('Évangile Connect · Quiz biblique · Salle ' + code, (msg) =>
                      toast.info(msg),
                    )
                  }
                />
                {room.host ? (
                  <Button
                    title="Lancer la partie"
                    disabled={busy || room.players.length < (teams ? 4 : 2) || room.players.length % 2 !== 0}
                    onPress={() => move.mutate({ action: 'start' })}
                  />
                ) : (
                  <Text style={s.body}>En attente du lancement par l’hôte.</Text>
                )}
                <Text style={s.body}>
                  {teams
                    ? 'Il faut un nombre pair de joueurs, de 4 à 12. Les équipes sont attribuées en alternance.'
                    : 'Le duel commence quand les deux joueurs sont prêts et que l’hôte lance la partie.'}
                </Text>
              </>
            )}
            {room.turn === -1 && <Text style={s.heading}>Départ dans {room.seconds} s</Text>}
            {room.turn === 8 && (
              <Text style={s.heading}>
                {a === b
                  ? 'Égalité !'
                  : teams
                    ? (a > b ? 'Les Bleus' : 'Les Or') + ' remportent la partie !'
                    : 'Victoire du joueur ' + (a > b ? 1 : 2) + ' !'}
              </Text>
            )}
            {room.card && (
              <>
                <Text style={s.label}>
                  Question {room.turn + 1} / 8 · {room.seconds} s{' '}
                  {room.picked != null ? '· Choix enregistré' : ''}
                </Text>
                <Text style={s.heading}>{room.card.prompt}</Text>
                <Answers
                  choices={room.card.choices}
                  disabled={busy || state.isError}
                  picked={room.picked}
                  choose={(i) => move.mutate({ action: 'answer', i })}
                />
              </>
            )}
            {room.players.map((p) => (
              <Text style={s.label} key={p.seat}>
                Joueur {p.seat} {teams ? (p.seat % 2 ? '· Bleu' : '· Or') : ''} · {p.points} pts
              </Text>
            ))}
            <Button
              variant="ghost"
              title="Retour aux salles"
              disabled={busy}
              onPress={() => {
                setPin(code);
                setCode('');
                move.reset();
              }}
            />
          </>
        )
      )}
    </>
  );
}
