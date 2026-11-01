import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  CheckCircle2,
  Megaphone,
  Users,
  ShieldCheck,
  CalendarClock,
  Circle,
  ChevronRight,
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  UserPlus,
  Tv,
  Activity,
  ClipboardList,
  Sparkles,
  Radio,
} from '../../../components/icons';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { Badge } from '../../../components/ui/Badge';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { IconButton } from '../../../components/ui/IconButton';
import { MiniBarChart, Avatar } from '../../../components/ui/Controls';
import { useToast } from '../../../components/ui/Toast';
import { AnimatedEntrance, AnimatedCounter, PressableScale, Skeleton, DoubleTapLike, LikeHeart } from '../../../components/motion';
import { StoryRail, StoryViewer, StoryItem, StorySlide } from '../../../components/feed/Stories';
import { FeedPost, FeedSectionHeader, ListRow } from '../../../components/feed/FeedCard';
import { GradientAvatar, GradientFill } from '../../../components/visuals/Gradient';
import { ChurchIdentityBanner } from '../../../components/visuals/ChurchIdentityBanner';
import { colors, typography, spacing, borderRadius, fonts, iconStroke } from '../../../lib/theme';
import { useAuth } from '../../../hooks/useAuth';
import { useChurch } from '../../../hooks/useChurch';
import { usePermissions } from '../../../hooks/usePermissions';
import { qk, useAppMutation } from '../../../hooks/queries';
import { getChurchDashboardStats, personDisplayName, getBibleFavorites, addBibleFavorite, removeBibleFavorite } from '../../../lib/supabaseData';
import { getLiveStreams } from '../../../lib/mediaData';
import { fetchChapter, getBook, SUGGESTED_REFERENCES } from '../../../lib/bible';
import { BIBLE_TRANSLATION_LABEL } from '../../../lib/config';
import { formatVerseShare, shareText } from '../../../lib/share';
import { readJson, writeJson } from '../../../lib/storage';
import { useResponsive } from '../../../lib/responsive';
import { formatDateTime, relativeDay } from '../../../lib/dates';
import { CAMPAIGN_STATUS_LABELS, CAMPAIGN_STATUS_VARIANTS, FOLLOW_UP_ACTION_LABELS } from '../../../lib/labels';
import { toUserMessage } from '../../../lib/errors';
import { RequirePermission } from '../../../components/layout/RequirePermission';

/** Mentions « j'aime » des versets du jour : préférence purement locale. */
const VERSE_LIKES_KEY = 'evangile_verse_likes';

function useVerseOfTheDay() {
  const ref = SUGGESTED_REFERENCES[new Date().getDate() % SUGGESTED_REFERENCES.length];
  const query = useQuery({
    queryKey: qk.bibleChapter(ref.bookNr, ref.chapter),
    queryFn: () => fetchChapter(ref.bookNr, ref.chapter),
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const text = query.data?.verses.find((v) => v.verse === ref.verse)?.text;
  return { ref, text, isLoading: query.isLoading, isError: query.isError };
}

const W = '#FFFFFF';

function ChurchDashboardScreen() {
  const router = useRouter();
  const toast = useToast();
  const { profile, user } = useAuth();
  const { activeChurch } = useChurch();
  const { isAdmin, roleLabel, canRecordEncounter } = usePermissions();
  const { isPhone, gutter } = useResponsive();
  const verse = useVerseOfTheDay();
  const churchId = activeChurch?.id;

  const stats = useQuery({
    queryKey: qk.stats(churchId, user?.id),
    queryFn: () => getChurchDashboardStats(churchId, user?.id),
    enabled: Boolean(churchId),
  });
  const s = stats.data;

  const liveQuery = useQuery({
    queryKey: qk.liveStreams(churchId),
    queryFn: () => getLiveStreams(churchId),
    enabled: Boolean(churchId),
  });

  const favoritesQuery = useQuery({
    queryKey: qk.bibleFavorites(user?.id),
    queryFn: () => getBibleFavorites(user?.id),
    enabled: Boolean(user?.id),
  });

  const firstName = (profile?.full_name || user?.user_metadata?.full_name || '').split(' ')[0];
  const bookName = getBook(verse.ref.bookNr)?.name ?? '';
  const verseKey = `${new Date().toISOString().slice(0, 10)}|${verse.ref.label}`;
  const savedFavorite = (favoritesQuery.data ?? []).find(
    (f) => f.book === bookName && f.chapter === verse.ref.chapter && f.verse === verse.ref.verse,
  );

  // ---------------- « J'aime » local (aucune donnée serveur) ----------------
  const [likedKeys, setLikedKeys] = useState<string[]>([]);
  useEffect(() => {
    readJson<string[]>(VERSE_LIKES_KEY, []).then((v) => setLikedKeys(Array.isArray(v) ? v : []));
  }, []);
  const liked = likedKeys.includes(verseKey);
  const setLiked = (value: boolean) => {
    setLikedKeys((prev) => {
      const next = value ? [verseKey, ...prev.filter((k) => k !== verseKey)].slice(0, 60) : prev.filter((k) => k !== verseKey);
      writeJson(VERSE_LIKES_KEY, next);
      return next;
    });
  };

  // ---------------- Favori biblique (table bible_favorites) ----------------
  const toggleFavorite = useAppMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Non connecté');
      if (savedFavorite) {
        await removeBibleFavorite(user.id, savedFavorite.id);
        return 'removed' as const;
      }
      if (!verse.text) throw new Error('Verset indisponible hors connexion');
      await addBibleFavorite({ userId: user.id, book: bookName, chapter: verse.ref.chapter, verse: verse.ref.verse, text: verse.text });
      return 'added' as const;
    },
    successMessage: (r) => (r === 'added' ? 'Verset enregistré dans vos favoris' : 'Retiré des favoris'),
    invalidate: [qk.bibleFavorites(user?.id)],
  });

  const onShareVerse = async () => {
    if (!verse.text) {
      toast.info('Verset indisponible', 'Connectez-vous à internet pour charger le verset du jour.');
      return;
    }
    const outcome = await shareText(
      formatVerseShare([{ verse: verse.ref.verse, text: verse.text }], verse.ref.label, BIBLE_TRANSLATION_LABEL),
      verse.ref.label,
    );
    if (outcome === 'copied') toast.success('Texte copié', 'Collez-le dans l’application de votre choix.');
    if (outcome === 'failed') toast.error('Partage indisponible', 'Votre appareil ne permet pas le partage.');
  };

  const openVerseInBible = () =>
    router.push(`/(app)/(tabs)/bible?book=${verse.ref.bookNr}&chapter=${verse.ref.chapter}&verse=${verse.ref.verse}`);

  // ---------------- Stories ----------------
  const [seen, setSeen] = useState<string[]>([]);
  const [viewer, setViewer] = useState<{ open: boolean; index: number }>({ open: false, index: 0 });

  const slides: StorySlide[] = useMemo(() => {
    const list: StorySlide[] = [
      {
        key: 'verse',
        kicker: `Verset du jour · ${verse.ref.theme}`,
        title: verse.ref.label,
        body: verse.text ? `« ${verse.text} »` : 'Ouvrez la Bible pour lire ce passage (connexion requise).',
        meta: BIBLE_TRANSLATION_LABEL,
        palette: 'night',
        icon: <Sparkles size={34} color={colors.gold} strokeWidth={1.8} />,
        cta: { label: 'Lire dans la Bible', onPress: openVerseInBible },
      },
    ];
    if ((s?.myPendingFollowUps ?? 0) > 0) {
      list.push({
        key: 'followups',
        kicker: 'Accompagnement',
        title: `${s!.myPendingFollowUps} suivi${s!.myPendingFollowUps > 1 ? 's' : ''} à faire`,
        body: 'Des contacts consentis, au bon moment. Le retrait du consentement arrête immédiatement toute relance.',
        palette: ['#15803D', '#0EA5E9', '#2563EB'],
        icon: <ClipboardList size={34} color={W} strokeWidth={1.8} />,
        cta: { label: 'Voir mes suivis', onPress: () => router.push('/(app)/follow-ups') },
      });
    }
    (s?.nextCampaigns ?? []).slice(0, 5).forEach((c) => {
      list.push({
        key: `campaign-${c.id}`,
        kicker: `Campagne · ${CAMPAIGN_STATUS_LABELS[c.status] ?? ''}`,
        title: c.title,
        body: [formatDateTime(c.start_date), c.location].filter(Boolean).join('\n'),
        meta: relativeDay(c.start_date),
        palette: 'sunrise',
        icon: <Megaphone size={34} color={W} strokeWidth={1.8} />,
        cta: { label: 'Voir la campagne', onPress: () => router.push(`/(app)/campaign/${c.id}`) },
      });
    });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verse.text, verse.ref.label, s]);

  const openSlide = (key: string) => {
    const index = slides.findIndex((sl) => sl.key === key);
    if (index >= 0) setViewer({ open: true, index });
  };

  const live = (liveQuery.data ?? []).filter((l) => l.status === 'live' || l.status === 'upcoming').slice(0, 3);
  const iconW = { size: 26, color: W, strokeWidth: 1.9 };

  const stories: StoryItem[] = [
    ...(canRecordEncounter
      ? [
          {
            key: 'new',
            label: 'Rencontre',
            icon: <UserPlus {...iconW} />,
            palette: ['#14213D', '#2563EB'] as const,
            addBadge: true,
            seen: true,
            onPress: () => router.push(`/(app)/(tabs)/people?new=${Date.now()}`),
            accessibilityLabel: 'Enregistrer une nouvelle rencontre',
          },
        ]
      : []),
    {
      key: 'verse',
      label: 'Verset',
      icon: <BookOpen {...iconW} />,
      palette: ['#14213D', '#D4A84F'] as const,
      seen: seen.includes('verse'),
      onPress: () => openSlide('verse'),
      accessibilityLabel: `Story : verset du jour, ${verse.ref.label}`,
    },
    ...live.map((l) => ({
      key: `live-${l.id}`,
      label: l.title,
      icon: <Radio {...iconW} />,
      palette: ['#E1306C', '#8B3FD1'] as const,
      live: l.status === 'live',
      onPress: () => router.push(`/(app)/media/live/${l.id}`),
      accessibilityLabel: `${l.status === 'live' ? 'En direct' : 'Direct à venir'} : ${l.title}`,
    })),
    ...((s?.myPendingFollowUps ?? 0) > 0
      ? [
          {
            key: 'followups',
            label: 'Mes suivis',
            icon: <ClipboardList {...iconW} />,
            palette: ['#15803D', '#0EA5E9'] as const,
            seen: seen.includes('followups'),
            onPress: () => openSlide('followups'),
            accessibilityLabel: `Story : ${s!.myPendingFollowUps} suivis à faire`,
          },
        ]
      : []),
    ...(s?.nextCampaigns ?? []).slice(0, 5).map((c) => ({
      key: `campaign-${c.id}`,
      label: c.title,
      icon: <Megaphone {...iconW} />,
      palette: ['#D4A84F', '#F08A3C'] as const,
      seen: seen.includes(`campaign-${c.id}`),
      onPress: () => openSlide(`campaign-${c.id}`),
      accessibilityLabel: `Story campagne : ${c.title}`,
    })),
    {
      key: 'groups',
      label: 'Équipes',
      icon: <Users {...iconW} />,
      palette: ['#2563EB', '#8B3FD1'] as const,
      seen: true,
      onPress: () => router.push('/(app)/(tabs)/groups'),
    },
    {
      key: 'media',
      label: 'Médias',
      icon: <Tv {...iconW} />,
      palette: ['#8B3FD1', '#E1306C'] as const,
      seen: true,
      onPress: () => router.push('/(app)/(tabs)/media'),
    },
  ];

  // ---------------- Indicateurs ----------------
  const tiles = [
    { key: 'encounters', label: 'Rencontres', value: s?.encounters, onPress: () => router.push('/(app)/(tabs)/people') },
    { key: 'pending', label: 'Suivis en attente', value: s?.pendingFollowUps, onPress: () => router.push('/(app)/follow-ups') },
    { key: 'completed', label: 'Suivis réalisés', value: s?.completedFollowUps, onPress: () => router.push('/(app)/follow-ups') },
    { key: 'members', label: 'Membres', value: s?.members, onPress: isAdmin ? () => router.push('/(app)/church/members') : undefined },
    { key: 'groups', label: 'Équipes', value: s?.groups, onPress: () => router.push('/(app)/(tabs)/groups') },
    { key: 'campaigns', label: 'Campagnes', value: s?.campaigns, onPress: () => router.push('/(app)/(tabs)/campaigns') },
    { key: 'done', label: 'Sorties faites', value: s?.completedCampaigns, onPress: () => router.push('/(app)/(tabs)/campaigns') },
    { key: 'upcoming', label: 'À venir', value: s?.upcomingCampaigns, onPress: () => router.push('/(app)/(tabs)/campaigns') },
  ];

  const setupSteps = useMemo(
    () =>
      s
        ? [
            { key: 'profile', label: "Compléter le profil de l'église", done: Boolean(activeChurch?.city && (activeChurch?.contact_email || activeChurch?.phone)), route: '/(app)/church/settings' },
            { key: 'invite', label: 'Inviter vos premiers membres', done: s.members > 1, route: '/(app)/church/members' },
            { key: 'group', label: "Créer une équipe d'évangélisation", done: s.groups > 0, route: `/(app)/(tabs)/groups?new=1` },
            { key: 'campaign', label: 'Planifier une première campagne', done: s.campaigns > 0, route: `/(app)/(tabs)/campaigns?new=1` },
          ]
        : [],
    [s, activeChurch],
  );
  const showSetup = isAdmin && setupSteps.some((step) => !step.done);
  const followUpTotal = (s?.pendingFollowUps ?? 0) + (s?.completedFollowUps ?? 0);
  const completionRate = followUpTotal ? Math.round(((s?.completedFollowUps ?? 0) / followUpTotal) * 100) : 0;

  const explore = [
    { key: 'groups', label: 'Équipes', icon: <Users size={22} color={W} strokeWidth={1.9} />, palette: ['#2563EB', '#8B3FD1'] as const, route: '/(app)/(tabs)/groups' },
    { key: 'campaigns', label: 'Campagnes', icon: <Megaphone size={22} color={W} strokeWidth={1.9} />, palette: ['#D4A84F', '#F08A3C'] as const, route: '/(app)/(tabs)/campaigns' },
    { key: 'activities', label: 'Activités', icon: <Activity size={22} color={W} strokeWidth={1.9} />, palette: ['#F08A3C', '#E1306C'] as const, route: '/(app)/(tabs)/activities' },
    { key: 'media', label: 'Médias', icon: <Tv size={22} color={W} strokeWidth={1.9} />, palette: ['#8B3FD1', '#E1306C'] as const, route: '/(app)/(tabs)/media' },
    { key: 'followups', label: 'Suivis', icon: <ClipboardList size={22} color={W} strokeWidth={1.9} />, palette: ['#15803D', '#0EA5E9'] as const, route: '/(app)/follow-ups' },
    { key: 'bible', label: 'Bible', icon: <BookOpen size={22} color={W} strokeWidth={1.9} />, palette: ['#14213D', '#D4A84F'] as const, route: '/(app)/(tabs)/bible' },
  ];

  const verseFont = (verse.text?.length ?? 0) > 220 ? 17 : (verse.text?.length ?? 0) > 130 ? 19 : 22;

  return (
    <ScreenContainer scrollable withPadding onRefresh={() => { stats.refetch(); liveQuery.refetch(); favoritesQuery.refetch(); }} refreshing={stats.isRefetching}>
      {/* ---------------- BARRE SUPÉRIEURE ---------------- */}
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.brand} accessibilityRole="header" numberOfLines={1}>
            Évangile Connect
          </Text>
        </View>
        <IconButton
          icon={<Heart size={26} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
          onPress={() => router.push('/(app)/follow-ups')}
          accessibilityLabel="Mes suivis à faire"
          badgeCount={s?.myPendingFollowUps ?? 0}
        />
        <IconButton
          icon={<MessageCircle size={26} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
          onPress={() => router.push('/(app)/(tabs)/bible?tab=shared')}
          accessibilityLabel="Versets partagés dans l'église"
        />
      </View>
      <Text style={styles.greeting} numberOfLines={1}>
        {firstName ? `Bonjour ${firstName}` : 'Bienvenue'}
        {activeChurch?.name ? <Text style={styles.greetingChurch}>{`  ·  ${activeChurch.name}`}</Text> : null}
        <Text style={styles.greetingRole}>{`  ·  ${roleLabel}`}</Text>
      </Text>

      {activeChurch ? (
        <View style={{ marginTop: spacing.sm }}>
          <ChurchIdentityBanner
            church={activeChurch}
            compact
            onPress={isAdmin ? () => router.push('/(app)/church/settings') : undefined}
          />
        </View>
      ) : null}

      {/* ---------------- STORIES ---------------- */}
      <View style={[styles.storiesWrap, { marginHorizontal: -gutter }]}>
        <StoryRail items={stories} contentPadding={gutter} />
      </View>

      {/* ---------------- CONFIGURATION (ADMIN) ---------------- */}
      {showSetup && (
        <AnimatedEntrance direction="up" delay={80} distance={12}>
          <View style={styles.setupCard}>
            <View style={styles.setupHeader}>
              <ShieldCheck size={18} color={colors.goldDark} strokeWidth={iconStroke.regular} />
              <Text style={styles.setupTitle}>Configuration de votre église</Text>
              <Text style={styles.setupCount}>
                {setupSteps.filter((st) => st.done).length}/{setupSteps.length}
              </Text>
            </View>
            {setupSteps.map((step) => (
              <PressableScale
                key={step.key}
                onPress={() => router.push(step.route as any)}
                style={styles.setupRow}
                accessibilityRole="button"
                accessibilityLabel={`${step.label}${step.done ? ' (terminé)' : ''}`}
              >
                {step.done ? <CheckCircle2 size={20} color={colors.success} strokeWidth={iconStroke.regular} /> : <Circle size={20} color={colors.textMuted} strokeWidth={iconStroke.regular} />}
                <Text style={[styles.setupText, step.done && styles.setupDone]}>{step.label}</Text>
                {!step.done && <ChevronRight size={18} color={colors.textMuted} />}
              </PressableScale>
            ))}
          </View>
        </AnimatedEntrance>
      )}

      {/* ---------------- PUBLICATION : VERSET DU JOUR ---------------- */}
      <AnimatedEntrance direction="up" delay={60} distance={14}>
        <FeedPost
          style={styles.postSpacing}
          avatar={
            <GradientAvatar size={36} palette={['#14213D', '#D4A84F']} icon={<Sparkles size={18} color={W} strokeWidth={2} />} />
          }
          title="Verset du jour"
          subtitle={`${verse.ref.theme} · ${verse.ref.label}`}
          onHeaderPress={() => openSlide('verse')}
          actions={
            <>
              <PressableScale
                onPress={() => setLiked(!liked)}
                scaleTo={0.85}
                style={styles.actionBtn}
                accessibilityRole="button"
                accessibilityState={{ selected: liked }}
                accessibilityLabel={liked ? 'Je n’aime plus ce verset' : 'J’aime ce verset'}
              >
                <LikeHeart liked={liked} />
              </PressableScale>
              <PressableScale onPress={openVerseInBible} scaleTo={0.85} style={styles.actionBtn} accessibilityRole="button" accessibilityLabel="Méditer ce passage dans la Bible">
                <MessageCircle size={25} color={colors.textPrimary} strokeWidth={iconStroke.regular} />
              </PressableScale>
              <PressableScale onPress={onShareVerse} scaleTo={0.85} style={styles.actionBtn} accessibilityRole="button" accessibilityLabel="Partager ce verset">
                <Send size={24} color={colors.textPrimary} strokeWidth={iconStroke.regular} />
              </PressableScale>
              <View style={{ flex: 1 }} />
              <PressableScale
                onPress={() => toggleFavorite.submit()}
                disabled={toggleFavorite.isPending || !user}
                scaleTo={0.85}
                style={styles.actionBtn}
                accessibilityRole="button"
                accessibilityState={{ selected: Boolean(savedFavorite), busy: toggleFavorite.isPending }}
                accessibilityLabel={savedFavorite ? 'Retirer des versets favoris' : 'Enregistrer dans mes versets favoris'}
              >
                <Bookmark
                  size={25}
                  color={colors.textPrimary}
                  fill={savedFavorite ? colors.textPrimary : 'transparent'}
                  strokeWidth={iconStroke.regular}
                />
              </PressableScale>
            </>
          }
          footer={
            <>
              <Text style={styles.likeLine}>{liked ? 'Vous aimez ce verset' : 'Touchez deux fois le verset pour l’aimer'}</Text>
              <Text style={styles.captionLine}>
                <Text style={styles.captionStrong}>{verse.ref.label} </Text>
                {BIBLE_TRANSLATION_LABEL} · domaine public
              </Text>
            </>
          }
        >
          <DoubleTapLike
            onDoubleTap={() => setLiked(true)}
            onPress={openVerseInBible}
            accessibilityLabel={`Verset du jour, ${verse.ref.label}${verse.text ? ` : ${verse.text}` : ''}`}
            accessibilityHint="Touchez pour lire dans la Bible, deux fois pour aimer"
            style={[styles.verseMedia, isPhone ? { marginHorizontal: -gutter, borderRadius: 0 } : null]}
          >
            <GradientFill colors={['#14213D', '#1E3A8A', '#2563EB']} direction="diagonal" />
            <View style={styles.verseGlow} />
            <Text style={styles.verseTheme}>{verse.ref.theme.toUpperCase()}</Text>
            {verse.isLoading ? (
              <View style={{ gap: 10, width: '100%' }}>
                <Skeleton height={20} style={{ opacity: 0.25 }} />
                <Skeleton height={20} width="80%" style={{ opacity: 0.25 }} />
              </View>
            ) : (
              <Text style={[styles.verseText, { fontSize: verseFont, lineHeight: verseFont * 1.45 }]}>
                {verse.text ? `« ${verse.text} »` : 'Ouvrez la Bible pour lire ce passage (connexion requise).'}
              </Text>
            )}
            <Text style={styles.verseRef}>{verse.ref.label}</Text>
          </DoubleTapLike>
        </FeedPost>
      </AnimatedEntrance>

      {/* ---------------- APERÇU (INDICATEURS) ---------------- */}
      <FeedSectionHeader title="Aperçu de l'assemblée" />
      {s?.scope === 'personal' && (
        <Text style={styles.scopeNote}>Indicateurs limités à votre périmètre (fiches enregistrées ou suivies par vous).</Text>
      )}
      {stats.isError && !s ? (
        <StateFeedback type="error" message={toUserMessage(stats.error)} onRetry={() => stats.refetch()} />
      ) : (
        <View style={styles.statsCard}>
          {tiles.map((tile) => {
            const content = (
              <>
                {stats.isLoading ? (
                  <Skeleton width={36} height={24} />
                ) : (
                  <AnimatedCounter value={tile.value ?? 0} style={styles.statValue} />
                )}
                <Text style={styles.statLabel} numberOfLines={2}>
                  {tile.label}
                </Text>
              </>
            );
            const cellStyle = [styles.statCell, { width: isPhone ? '25%' : '12.5%' } as const];
            return tile.onPress ? (
              <PressableScale key={tile.key} onPress={tile.onPress} scaleTo={0.94} style={cellStyle} accessibilityRole="button" accessibilityLabel={`${tile.label} : ${tile.value ?? 0}`}>
                {content}
              </PressableScale>
            ) : (
              <View key={tile.key} style={cellStyle} accessible accessibilityLabel={`${tile.label} : ${tile.value ?? 0}`}>
                {content}
              </View>
            );
          })}
        </View>
      )}
      {stats.isFetching && !stats.isLoading ? <Badge label="Actualisation" variant="info" style={{ marginTop: spacing.sm }} /> : null}

      <View style={[styles.panelRow, !isPhone && { flexDirection: 'row' }]}>
        <View style={[styles.panel, !isPhone && { flex: 1 }]}>
          <Text style={styles.panelTitle}>Rencontres enregistrées</Text>
          <Text style={styles.panelSub}>8 dernières semaines</Text>
          {stats.isLoading ? (
            <Skeleton height={120} />
          ) : (
            <MiniBarChart data={s?.encountersByWeek ?? []} accessibilityLabel="Rencontres enregistrées par semaine" />
          )}
        </View>
        <View style={[styles.panel, !isPhone && { flex: 1 }]}>
          <Text style={styles.panelTitle}>Accompagnement</Text>
          <Text style={styles.panelSub}>
            {followUpTotal ? `${completionRate} % des suivis réalisés` : 'Aucun suivi planifié pour le moment'}
          </Text>
          <View style={styles.progressTrack} accessibilityLabel={`Suivis réalisés : ${completionRate} pour cent`}>
            <View style={[styles.progressFill, { width: `${completionRate}%` }]}>
              <GradientFill colors={['#15803D', '#0EA5E9']} direction="horizontal" radius={5} />
            </View>
          </View>
          <View style={styles.legendRow}>
            <Text style={styles.legendText}>Réalisés · {s?.completedFollowUps ?? 0}</Text>
            <Text style={styles.legendText}>En attente · {s?.pendingFollowUps ?? 0}</Text>
          </View>
          <Text style={styles.gentleNote}>
            Ces indicateurs servent l'organisation, jamais à mesurer la valeur spirituelle des personnes.
          </Text>
        </View>
      </View>

      {/* ---------------- MES PROCHAINS SUIVIS ---------------- */}
      <FeedSectionHeader title="Mes prochains suivis" onAction={() => router.push('/(app)/follow-ups')} />
      {stats.isLoading ? (
        <Skeleton height={64} />
      ) : (s?.myNextFollowUps ?? []).length === 0 ? (
        <View style={styles.emptyRow}>
          <CheckCircle2 size={22} color={colors.success} strokeWidth={iconStroke.regular} />
          <Text style={styles.emptyText}>Aucun suivi à faire. Que la paix soit avec vous !</Text>
        </View>
      ) : (
        s!.myNextFollowUps.map((f, i) => {
          const overdue = new Date(f.scheduled_date).getTime() < Date.now();
          return (
            <ListRow
              key={f.id}
              divider={i < s!.myNextFollowUps.length - 1}
              leading={<Avatar name={personDisplayName(f.person)} size={46} ring={overdue ? true : 'seen'} />}
              title={personDisplayName(f.person)}
              subtitle={`${FOLLOW_UP_ACTION_LABELS[f.action_type]} · ${formatDateTime(f.scheduled_date)}`}
              trailing={<Badge label={relativeDay(f.scheduled_date)} variant={overdue ? 'error' : 'info'} />}
              onPress={() => router.push(`/(app)/person/${f.person_id}`)}
              accessibilityLabel={`${FOLLOW_UP_ACTION_LABELS[f.action_type]} avec ${personDisplayName(f.person)}, ${relativeDay(f.scheduled_date)}`}
            />
          );
        })
      )}

      {/* ---------------- PROCHAINES CAMPAGNES ---------------- */}
      <FeedSectionHeader title="Prochaines campagnes" onAction={() => router.push('/(app)/(tabs)/campaigns')} />
      {stats.isLoading ? (
        <Skeleton height={64} />
      ) : (s?.nextCampaigns ?? []).length === 0 ? (
        <View style={styles.emptyRow}>
          <CalendarClock size={22} color={colors.textSecondary} strokeWidth={iconStroke.regular} />
          <Text style={styles.emptyText}>Aucune campagne planifiée.</Text>
        </View>
      ) : (
        s!.nextCampaigns.map((c, i) => (
          <ListRow
            key={c.id}
            divider={i < s!.nextCampaigns.length - 1}
            leading={<GradientAvatar size={46} palette={['#D4A84F', '#F08A3C']} icon={<Megaphone size={20} color={W} strokeWidth={1.9} />} />}
            title={c.title}
            subtitle={`${formatDateTime(c.start_date)}${c.location ? ` · ${c.location}` : ''}`}
            trailing={<Badge label={CAMPAIGN_STATUS_LABELS[c.status]} variant={CAMPAIGN_STATUS_VARIANTS[c.status]} />}
            onPress={() => router.push(`/(app)/campaign/${c.id}`)}
          />
        ))
      )}

      {/* ---------------- EXPLORER ---------------- */}
      <FeedSectionHeader title="Explorer" />
      <View style={styles.exploreGrid}>
        {explore.map((item) => (
          <PressableScale
            key={item.key}
            onPress={() => router.push(item.route as any)}
            scaleTo={0.95}
            style={[styles.exploreCell, { width: isPhone ? '33.333%' : '16.666%' }]}
            accessibilityRole="button"
            accessibilityLabel={item.label}
          >
            <View style={styles.exploreTile}>
              <GradientFill colors={item.palette} radius={18} />
              {item.icon}
            </View>
            <Text style={styles.exploreLabel} numberOfLines={1}>
              {item.label}
            </Text>
          </PressableScale>
        ))}
      </View>

      <View style={styles.noticeCard}>
        <ShieldCheck size={20} color={colors.success} strokeWidth={iconStroke.regular} />
        <View style={{ flex: 1 }}>
          <Text style={styles.noticeTitle}>Charte d'accompagnement respectueux</Text>
          <Text style={styles.noticeText}>
            Toute coordonnée recueillie requiert le consentement explicite de la personne rencontrée. Le retrait du consentement arrête immédiatement tout contact et toute relance.
          </Text>
        </View>
      </View>

      <StoryViewer
        visible={viewer.open}
        slides={slides}
        startIndex={viewer.index}
        onClose={() => setViewer((v) => ({ ...v, open: false }))}
        onSeen={(key) => setSeen((prev) => (prev.includes(key) ? prev : [...prev, key]))}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', paddingTop: spacing.xs, minHeight: 52, marginRight: -8 },
  brand: { ...typography.brand },
  greeting: { fontFamily: fonts.semiBold, fontSize: 13, color: colors.textPrimary, marginTop: -2, marginBottom: spacing.sm },
  greetingChurch: { fontFamily: fonts.bold, color: colors.goldDark },
  greetingRole: { fontFamily: fonts.regular, color: colors.textSecondary },
  storiesWrap: {
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  postSpacing: { marginTop: spacing.xs },
  actionBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  likeLine: { fontFamily: fonts.bold, fontSize: 13, color: colors.textPrimary },
  captionLine: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  captionStrong: { fontFamily: fonts.bold, color: colors.textPrimary },
  verseMedia: {
    minHeight: 300,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  verseGlow: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    right: -70,
    top: -80,
    backgroundColor: 'rgba(212,168,79,0.22)',
  },
  verseTheme: { fontFamily: fonts.extraBold, fontSize: 11, letterSpacing: 1.6, color: colors.gold, marginBottom: spacing.md },
  verseText: { fontFamily: fonts.semiBold, color: W },
  verseRef: { fontFamily: fonts.extraBold, fontSize: 14, color: colors.gold, marginTop: spacing.lg },
  setupCard: {
    marginTop: spacing.md,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    padding: spacing.md,
    backgroundColor: colors.canvas,
  },
  setupHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  setupTitle: { fontFamily: fonts.extraBold, fontSize: 15, color: colors.textPrimary, flex: 1 },
  setupCount: { fontFamily: fonts.bold, fontSize: 13, color: colors.goldDark },
  setupRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  setupText: { ...typography.body, flex: 1, fontSize: 14 },
  setupDone: { color: colors.textSecondary, textDecorationLine: 'line-through' },
  scopeNote: { ...typography.caption, marginBottom: spacing.sm },
  statsCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    paddingVertical: spacing.sm,
  },
  statCell: { alignItems: 'center', paddingVertical: spacing.sm, paddingHorizontal: 4, minHeight: 72, justifyContent: 'center' },
  statValue: { fontFamily: fonts.extraBold, fontSize: 20, color: colors.textPrimary },
  statLabel: { fontFamily: fonts.medium, fontSize: 11, color: colors.textSecondary, textAlign: 'center', marginTop: 2 },
  panelRow: { gap: spacing.md, marginTop: spacing.md },
  panel: { borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.separator, padding: spacing.lg },
  panelTitle: { fontFamily: fonts.extraBold, fontSize: 15, color: colors.textPrimary },
  panelSub: { ...typography.caption, marginBottom: spacing.md, marginTop: 2 },
  progressTrack: { height: 10, backgroundColor: colors.inputFill, borderRadius: 5, overflow: 'hidden', marginTop: spacing.sm },
  progressFill: { height: 10, borderRadius: 5, overflow: 'hidden' },
  legendRow: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.md, flexWrap: 'wrap' },
  legendText: { ...typography.bodySecondary },
  gentleNote: { ...typography.caption, marginTop: spacing.lg, fontStyle: 'italic' },
  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  emptyText: { ...typography.bodySecondary, flex: 1 },
  exploreGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  exploreCell: { padding: 6, alignItems: 'center' },
  exploreTile: { width: '100%', aspectRatio: 1.25, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  exploreLabel: { fontFamily: fonts.bold, fontSize: 13, color: colors.textPrimary, marginTop: 6 },
  noticeCard: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xl,
    marginBottom: spacing.lg,
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.inputFill,
  },
  noticeTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.textPrimary, marginBottom: 4 },
  noticeText: { ...typography.bodySecondary },
});

export default function GuardedChurchDashboardScreen() {
  return (
    <RequirePermission anyOf={['dashboard.stats_team', 'dashboard.stats_church']}>
      <ChurchDashboardScreen />
    </RequirePermission>
  );
}
