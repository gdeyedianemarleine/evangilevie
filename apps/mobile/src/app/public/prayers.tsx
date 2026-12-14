import { Report } from '../../components/media/CommunityControls';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Switch, ImageBackground, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../hooks/useAuth';
import { ScreenContainer } from '../../components/layout/ScreenContainer';
import { AnimatedEntrance } from '../../components/motion/AnimatedEntrance';
import { PressableScale } from '../../components/motion/PressableScale';
import { HandHeart, Heart, Plus, RefreshCw, Sparkles, ThumbsUp, Trash2 } from '../../components/icons';
import { DetailHeader } from '../../components/ui/Controls';
import { Button } from '../../components/ui/Button';
import { FormSheet } from '../../components/ui/FormSheet';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { useScreenFocused } from '../../components/ui/AppModal';
import { BRAND_IMAGES } from '../../lib/brandImages';
import { fonts } from '../../lib/theme';
import { uuidv4 } from '../../lib/uuid';
import { formatDateTime } from '../../lib/dates';
import { toUserMessage } from '../../lib/errors';
import { confirmAction } from '../../lib/confirm';
import {
  changeSupport,
  loadPrayers,
  Prayer,
  PrayerFilter,
  publishPrayer,
  removePrayer,
  Support,
  validatePrayer,
} from '../../lib/prayers';

const filters = [
  ['all', 'Tous'],
  ['mine', 'Mes sujets'],
  ['prayed', 'Mes prières'],
] as const;
const reactions = [
  ['pray', 'Je prie', HandHeart],
  ['like', 'J’aime', ThumbsUp],
  ['amen', 'Amen', Sparkles],
  ['heart', 'Soutien', Heart],
] as const;

function Banner() {
  return (
    <ImageBackground source={BRAND_IMAGES.onboardingWord} style={s.banner}>
      <View style={s.shade}>
        <Text style={s.kicker}>GALATES 6.2</Text>
        <Text style={s.quote}>« Portez les fardeaux les uns des autres. »</Text>
      </View>
    </ImageBackground>
  );
}

export default function Prayers() {
  const { user, loading } = useAuth();
  const router = useRouter();
  if (loading)
    return (
      <ScreenContainer>
        <ActivityIndicator />
      </ScreenContainer>
    );
  if (!user)
    return (
      <ScreenContainer scrollable>
        <View style={s.page}>
          <DetailHeader title="Mur de prière" fallbackHref="/public/discover" />
          <Banner />
          <Text style={s.heading}>Prions les uns pour les autres</Text>
          <Text style={s.body}>
            Les demandes sont visibles uniquement par les personnes connectées. Vous pouvez publier sans
            afficher votre nom et rejoindre les autres dans la prière.
          </Text>
          <Button title="Se connecter" fullWidth onPress={() => router.push('/(auth)/login')} />
          <Button
            title="Créer un compte"
            variant="outline"
            fullWidth
            onPress={() => router.push('/(auth)/register')}
          />
        </View>
      </ScreenContainer>
    );
  return <Wall key={user.id} userId={user.id} />;
}

function Wall({ userId }: { userId: string }) {
  const toast = useToast();
  const client = useQueryClient();
  const focused = useScreenFocused();
  const [filter, setFilter] = useState<PrayerFilter>('all');
  const router = useRouter();
  const [consent, agree] = useState(false);
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const token = useRef('');
  const key = ['prayer-wall', userId];
  const query = useInfiniteQuery({
    queryKey: [...key, filter],
    queryFn: ({ pageParam }) => loadPrayers(filter, pageParam),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => last.next ?? undefined,
    enabled: focused,
    staleTime: 0,
    gcTime: 0,
    retry: 1,
    refetchInterval: focused ? 30000 : false,
  });
  const refresh = () => client.invalidateQueries({ queryKey: key });
  const publish = useMutation({
    mutationFn: () => publishPrayer(token.current, subject, body),
    onSuccess: async () => {
      setOpen(false);
      setFilter('all');
      setSubject('');
      setBody('');
      token.current = '';
      toast.success('Demande publiée', 'Votre nom reste masqué.');
      await refresh();
    },
  });
  const remove = useMutation({
    mutationFn: removePrayer,
    onSuccess: () => toast.success('Demande retirée'),
    onError: (e) => toast.error('Suppression impossible', toUserMessage(e)),
    onSettled: refresh,
  });
  const rows = query.data?.pages.flatMap((p) => p.items) ?? [];
  const total = query.data?.pages[0]?.total;
  const error = validatePrayer(subject, body);
  return (
    <>
      <ScreenContainer scrollable onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
        <View style={s.page}>
          <DetailHeader
            title="Mur de prière"
            fallbackHref="/(app)/(tabs)"
            right={
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Actualiser"
                style={s.square}
                onPress={() => void query.refetch()}
              >
                <RefreshCw color="#2658B7" size={20} />
              </PressableScale>
            }
          />
          <Banner />
          <Button
            title="Demander une prière"
            icon={<Plus size={19} color="white" />}
            fullWidth
            onPress={() => {
              publish.reset();
              agree(false);
              setOpen(true);
            }}
          />
          <Button
            title="Prières vocales"
            variant="outline"
            onPress={() => router.push('/public/community?voice=1')}
          />
          <View style={s.wrap}>
            {filters.map(([value, label]) => (
              <PressableScale
                key={value}
                style={[s.tab, value === filter && s.active]}
                accessibilityRole="button"
                accessibilityState={{ selected: value === filter }}
                onPress={() => setFilter(value)}
              >
                <Text style={[s.tabText, value === filter && s.white]}>{label}</Text>
              </PressableScale>
            ))}
          </View>
          {query.isLoading && <ActivityIndicator accessibilityLabel="Chargement des intentions" />}
          {query.isError && (
            <View style={s.card}>
              <Text style={s.body}>{toUserMessage(query.error)}</Text>
              <Button title="Réessayer" variant="outline" onPress={() => void query.refetch()} />
            </View>
          )}
          {total != null && (
            <Text style={s.meta}>
              {total} sujet{total > 1 ? 's' : ''} · Du plus récent au plus ancien
            </Text>
          )}
          {total === 0 && (
            <View style={s.card}>
              <Text style={s.heading}>
                {filter === 'prayed'
                  ? 'Aucune participation pour le moment'
                  : 'Aucune demande pour le moment'}
              </Text>
              <Text style={s.body}>
                {filter === 'prayed'
                  ? 'Touchez « Je prie » sur une intention pour la retrouver ici.'
                  : 'Vous pouvez confier un sujet à la communauté.'}
              </Text>
            </View>
          )}
          {rows.map((item) => (
            <PrayerCard
              key={item.id}
              item={item}
              refresh={refresh}
              onDelete={async () => {
                if (
                  !remove.isPending &&
                  (await confirmAction({
                    title: 'Retirer cette demande ?',
                    message: 'Le sujet et ses réactions seront supprimés pour tous.',
                    confirmLabel: 'Retirer',
                    destructive: true,
                  }))
                )
                  remove.mutate(item.id);
              }}
            />
          ))}
          {query.hasNextPage && (
            <Button
              title="Voir les sujets précédents"
              variant="outline"
              loading={query.isFetchingNextPage}
              onPress={() => void query.fetchNextPage()}
            />
          )}
        </View>
      </ScreenContainer>
      <FormSheet
        visible={open}
        title="Confier une intention"
        busy={publish.isPending}
        onClose={() => {
          setOpen(false);
          setBody('');
          setSubject('');
          token.current = '';
        }}
        footer={
          <Button
            title="Publier sans mon nom"
            fullWidth
            disabled={!consent || !!error}
            loading={publish.isPending}
            onPress={() => {
              if (!token.current) token.current = uuidv4();
              publish.mutate();
            }}
          />
        }
      >
        <View style={{ gap: 10 }}>
          <Text style={s.body}>
            Toutes les personnes connectées pourront lire cette demande. Évitez les noms, les coordonnées et
            les détails qui identifient un tiers.
          </Text>
          <Input
            label="Sujet"
            staticLabel
            placeholder="Ex. Une décision à prendre"
            value={subject}
            maxLength={100}
            editable={!publish.isPending}
            onChangeText={(v) => {
              token.current = '';
              setSubject(v);
            }}
          />
          <Input
            label="Ma demande"
            staticLabel
            placeholder="Comment pouvons-nous prier pour vous ?"
            value={body}
            multiline
            maxLength={1000}
            style={{ minHeight: 105 }}
            editable={!publish.isPending}
            onChangeText={(v) => {
              token.current = '';
              setBody(v);
            }}
          />
          <Text style={s.meta}>{body.length} / 1 000</Text>
          {!!error && (subject || body) ? <Text style={s.meta}>{error}</Text> : null}
          <Text style={s.meta}>
            Je consens à la vérification de mon texte par OpenAI avant publication et en cas de signalement.
            Je pourrai retirer ma demande.
          </Text>
          <Switch
            accessibilityLabel="Accepter la modération"
            value={consent}
            onValueChange={agree}
            disabled={publish.isPending}
          />
          {publish.isError && (
            <Text accessibilityRole="alert" style={s.error}>
              {toUserMessage(publish.error)}
            </Text>
          )}
        </View>
      </FormSheet>
    </>
  );
}

function PrayerCard({
  item,
  refresh,
  onDelete,
}: {
  item: Prayer;
  refresh: () => Promise<void>;
  onDelete: () => void;
}) {
  const toast = useToast();
  const mutation = useMutation({
    mutationFn: (kind: Support) => changeSupport(item.id, kind, !item.selected.includes(kind)),
    onSuccess: (_, kind) => {
      if (kind === 'pray' && !item.selected.includes(kind)) toast.success('Merci de prier pour ce sujet.');
    },
    onError: (e) => toast.error('Réaction non enregistrée', toUserMessage(e)),
    onSettled: refresh,
  });
  return (
    <AnimatedEntrance distance={10}>
      <View style={s.card}>
        <View style={s.line}>
          <Text style={[s.meta, { flex: 1 }]}>
            {item.mine ? 'Mon sujet' : 'Anonyme'} · {formatDateTime(item.created_at)}
          </Text>
          {item.mine && (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Retirer cette demande"
              style={s.square}
              onPress={onDelete}
            >
              <Trash2 color="#AB3646" size={18} />
            </PressableScale>
          )}
        </View>
        <Text style={s.heading}>{item.subject}</Text>
        <Text style={s.body}>{item.body}</Text>
        <Text style={s.meta}>
          {item.pray === 0
            ? 'Soyez la première personne à prier.'
            : item.pray === 1
              ? '1 personne prie pour ce sujet.'
              : item.pray + ' personnes prient pour ce sujet.'}
        </Text>
        <View style={s.wrap}>
          {reactions.map(([kind, label, Icon]) => {
            const checked = item.selected.includes(kind);
            return (
              <PressableScale
                key={kind}
                accessibilityRole="button"
                accessibilityState={{ selected: checked, disabled: mutation.isPending }}
                accessibilityLabel={label + ' · ' + item[kind]}
                style={[s.react, checked && s.selected]}
                scaleTo={0.92}
                disabled={mutation.isPending}
                onPress={() => mutation.mutate(kind)}
              >
                <Icon
                  color={checked ? '#174AA7' : '#445470'}
                  size={17}
                  variant={checked ? 'solid' : 'regular'}
                />
                <Text style={s.label}>{label}</Text>
                <AnimatedEntrance key={item[kind]} distance={5}>
                  <Text style={s.count}>{item[kind]}</Text>
                </AnimatedEntrance>
              </PressableScale>
            );
          })}
        </View>
        {!item.mine && <Report id={item.id} kind="Prière" refresh={refresh} />}
      </View>
    </AnimatedEntrance>
  );
}

const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 700, alignSelf: 'center', gap: 15, paddingBottom: 48 },
  banner: { backgroundColor: '#14213D', borderRadius: 22, overflow: 'hidden' },
  shade: { padding: 22, backgroundColor: 'rgba(11,24,50,0.66)', gap: 8 },
  kicker: { fontSize: 12, color: '#FFE2A4', fontFamily: fonts.extraBold, letterSpacing: 2 },
  quote: { fontSize: 24, lineHeight: 30, color: 'white', fontFamily: fonts.heading },
  heading: { fontSize: 21, lineHeight: 26, fontFamily: fonts.heading, color: '#14213D' },
  body: { fontSize: 16, lineHeight: 24, fontFamily: fonts.regular, color: '#324360' },
  meta: { color: '#586987', fontSize: 14, fontFamily: fonts.semiBold },
  error: { color: '#AA2639', fontFamily: fonts.bold },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  tab: {
    flexGrow: 1,
    backgroundColor: '#EAF0F9',
    paddingHorizontal: 10,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 15,
  },
  active: { backgroundColor: '#14213D' },
  tabText: { color: '#344566', fontFamily: fonts.bold, fontSize: 14 },
  white: { color: 'white' },
  square: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  card: {
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: '#E1E7F0',
    borderRadius: 20,
    padding: 16,
    gap: 11,
  },
  line: { flexDirection: 'row', alignItems: 'center' },
  react: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexBasis: 122,
    flexGrow: 1,
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 6,
    backgroundColor: '#F3F6FA',
    borderColor: '#E5EAF3',
    borderWidth: 1,
    borderRadius: 14,
  },
  selected: { backgroundColor: '#E6EFFF', borderColor: '#477AD3' },
  label: { fontSize: 14, fontFamily: fonts.bold, color: '#263954' },
  count: { fontSize: 14, fontFamily: fonts.extraBold, color: '#1D54B3' },
});
