import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  BookmarkCheck,
  Share2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Minus,
  Plus,
  Trash2,
  Users,
  Image as ImageIcon,
  X,
  BookOpen,
  Search,
} from '../../../components/icons';
import { useAuth } from '../../../hooks/useAuth';
import { useChurch } from '../../../hooks/useChurch';
import { qk, useAppMutation } from '../../../hooks/queries';
import {
  BIBLE_BOOKS,
  adjacentChapter,
  fetchChapter,
  formatReference,
  getBook,
  getBookByName,
  parseReference,
  searchBible,
  BibleSearchHit,
} from '../../../lib/bible';
import { BIBLE_TRANSLATION_LABEL } from '../../../lib/config';
import { getBibleFavorites, addBibleFavorite, removeBibleFavorite, shareVerseInChurch, getSharedVerses, displayName } from '../../../lib/supabaseData';
import { readJson, storageKeys, writeJson } from '../../../lib/storage';
import { formatVerseShare, shareText } from '../../../lib/share';
import { formatDate } from '../../../lib/dates';
import { toUserMessage, isNetworkError } from '../../../lib/errors';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { Header } from '../../../components/layout/Header';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { useToast } from '../../../components/ui/Toast';
import { FormSheet } from '../../../components/ui/FormSheet';
import { SegmentedControl, SearchBar, ChipGroup } from '../../../components/ui/Controls';
import { IconButton } from '../../../components/ui/IconButton';
import { ContentTabs } from '../../../components/feed/ProfileHero';
import { GradientAvatar, GradientFill } from '../../../components/visuals/Gradient';
import { AnimatedEntrance, PressableScale, Skeleton } from '../../../components/motion';
import { colors, typography, spacing, borderRadius, fonts, shadows, iconStroke, GradientName } from '../../../lib/theme';
import { useResponsive } from '../../../lib/responsive';

type Tab = 'read' | 'favorites' | 'shared' | 'search';
type CardStyle = 'dawn' | 'midnight' | 'gold' | 'light';

interface Position {
  bookNr: number;
  chapter: number;
}

const CARD_STYLES: Record<CardStyle, { bg: string; fg: string; accent: string; label: string; gradient?: GradientName }> = {
  dawn: { bg: colors.primary, fg: colors.textWhite, accent: '#FDE68A', label: 'Aurore', gradient: 'dawn' },
  midnight: { bg: colors.midnight, fg: colors.textWhite, accent: colors.gold, label: 'Nuit', gradient: 'night' },
  gold: { bg: colors.gold, fg: colors.midnight, accent: colors.midnight, label: 'Or', gradient: 'gold' },
  light: { bg: colors.surface, fg: colors.textPrimary, accent: colors.primary, label: 'Clair' },
};

export default function BibleScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ book?: string; chapter?: string; verse?: string; tab?: string }>();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();
  const { activeChurch } = useChurch();
  const { isPhone } = useResponsive();

  const [tab, setTab] = useState<Tab>('read');
  const [position, setPosition] = useState<Position>({ bookNr: 43, chapter: 3 });
  const [selected, setSelected] = useState<number[]>([]);
  const [fontSize, setFontSize] = useState(17);
  const [history, setHistory] = useState<Position[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTestament, setPickerTestament] = useState<'AT' | 'NT'>('NT');
  const [pickerBook, setPickerBook] = useState<number | null>(null);
  const [refInput, setRefInput] = useState('');
  const [cardOpen, setCardOpen] = useState(false);
  const [cardStyle, setCardStyle] = useState<CardStyle>('dawn');
  const [searchHits, setSearchHits] = useState<{ query: string; hits: BibleSearchHit[] } | null>(null);

  // Restauration : dernière lecture, taille de police, historique.
  useEffect(() => {
    (async () => {
      const [last, size, hist] = await Promise.all([
        readJson<Position | null>(storageKeys.bibleLastRead, null),
        readJson<number | null>(storageKeys.bibleFontSize, null),
        readJson<Position[]>(storageKeys.bibleHistory, []),
      ]);
      if (size) setFontSize(size);
      setHistory(Array.isArray(hist) ? hist.filter((h) => getBook(h.bookNr)) : []);
      if (!params.book && last && getBook(last.bookNr)) setPosition(last);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Navigation vers une référence passée en paramètre (verset du jour, favoris…).
  useEffect(() => {
    const bookNr = Number(params.book);
    const chapter = Number(params.chapter);
    if (getBook(bookNr) && chapter > 0) {
      setTab('read');
      setPosition({ bookNr, chapter });
      setSelected(params.verse ? [Number(params.verse)] : []);
    }
  }, [params.book, params.chapter, params.verse]);

  // Ouverture directe d'un onglet (versets partagés, favoris) depuis l'accueil / le profil.
  useEffect(() => {
    if (params.tab === 'shared' || params.tab === 'favorites' || params.tab === 'read') setTab(params.tab);
  }, [params.tab]);

  const book = getBook(position.bookNr)!;

  const chapterQuery = useQuery({
    queryKey: qk.bibleChapter(position.bookNr, position.chapter),
    queryFn: () => fetchChapter(position.bookNr, position.chapter),
    staleTime: Infinity,
    gcTime: Infinity,
  });

  // Historique & position persistés localement (pas de donnée serveur).
  useEffect(() => {
    if (!chapterQuery.data) return;
    writeJson(storageKeys.bibleLastRead, position);
    setHistory((prev) => {
      const next = [position, ...prev.filter((h) => !(h.bookNr === position.bookNr && h.chapter === position.chapter))].slice(0, 8);
      writeJson(storageKeys.bibleHistory, next);
      return next;
    });
    // Préchargement discret du chapitre suivant.
    const next = adjacentChapter(position.bookNr, position.chapter, 1);
    if (next) {
      queryClient.prefetchQuery({ queryKey: qk.bibleChapter(next.bookNr, next.chapter), queryFn: () => fetchChapter(next.bookNr, next.chapter), staleTime: Infinity });
    }
  }, [chapterQuery.data, position, queryClient]);

  const favoritesQuery = useQuery({ queryKey: qk.bibleFavorites(user?.id), queryFn: () => getBibleFavorites(user?.id), enabled: Boolean(user?.id) });
  const sharedQuery = useQuery({ queryKey: qk.sharedVerses(activeChurch?.id), queryFn: () => getSharedVerses(activeChurch?.id), enabled: Boolean(activeChurch?.id) && tab === 'shared' });

  const favoriteMap = useMemo(() => {
    const map = new Map<string, string>();
    (favoritesQuery.data ?? []).forEach((f) => map.set(`${f.book}|${f.chapter}|${f.verse}`, f.id));
    return map;
  }, [favoritesQuery.data]);

  const selectedVerses = useMemo(
    () => (chapterQuery.data?.verses ?? []).filter((v) => selected.includes(v.verse)).sort((a, b) => a.verse - b.verse),
    [chapterQuery.data, selected],
  );
  const reference = selectedVerses.length
    ? formatReference(book.name, position.chapter, selectedVerses[0].verse, selectedVerses[selectedVerses.length - 1].verse)
    : formatReference(book.name, position.chapter);

  const goTo = (pos: Position | null) => {
    if (!pos) return;
    setPosition(pos);
    setSelected([]);
  };

  const toggleVerse = (verse: number) => {
    setSelected((prev) => {
      if (prev.includes(verse)) return prev.filter((v) => v !== verse);
      if (prev.length >= 10) {
        toast.info('Sélection limitée', 'Vous pouvez sélectionner jusqu’à 10 versets.');
        return prev;
      }
      return [...prev, verse];
    });
  };

  const changeFont = (delta: number) => {
    setFontSize((f) => {
      const next = Math.min(28, Math.max(13, f + delta));
      writeJson(storageKeys.bibleFontSize, next);
      return next;
    });
  };

  const favoriteMutation = useAppMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Non connecté');
      const allFav = selectedVerses.every((v) => favoriteMap.has(`${book.name}|${position.chapter}|${v.verse}`));
      for (const v of selectedVerses) {
        const key = `${book.name}|${position.chapter}|${v.verse}`;
        if (allFav) await removeBibleFavorite(user.id, favoriteMap.get(key)!);
        else if (!favoriteMap.has(key)) await addBibleFavorite({ userId: user.id, book: book.name, chapter: position.chapter, verse: v.verse, text: v.text });
      }
      return allFav ? 'removed' : 'added';
    },
    successMessage: (r) => (r === 'added' ? 'Ajouté aux favoris' : 'Retiré des favoris'),
    invalidate: [qk.bibleFavorites(user?.id)],
  });

  const removeFavorite = useAppMutation({
    mutationFn: async (favoriteId: string) => removeBibleFavorite(user!.id, favoriteId),
    successMessage: 'Favori retiré',
    invalidate: [qk.bibleFavorites(user?.id)],
  });

  const shareInChurch = useAppMutation({
    mutationFn: async () => {
      if (!user || !activeChurch) throw new Error('Contexte invalide');
      const first = selectedVerses[0];
      await shareVerseInChurch({
        churchId: activeChurch.id,
        userId: user.id,
        book: book.name,
        chapter: position.chapter,
        verse: first.verse,
        text: selectedVerses.map((v) => v.text).join(' '),
        theme: reference,
      });
    },
    successMessage: 'Verset partagé avec votre église',
    invalidate: [qk.sharedVerses(activeChurch?.id)],
  });

  const onShareText = async () => {
    const outcome = await shareText(formatVerseShare(selectedVerses, reference, BIBLE_TRANSLATION_LABEL), reference);
    if (outcome === 'copied') toast.success('Texte copié', 'Collez-le dans l’application de votre choix.');
    if (outcome === 'failed') toast.error('Partage indisponible', 'Votre appareil ne permet pas le partage.');
  };

  const onGoToReference = () => {
    const ref = parseReference(refInput);
    if (!ref) {
      // Pas une référence : recherche plein texte dans toute la Bible embarquée.
      const query = refInput.trim();
      const hits = searchBible(query, { limit: 150 });
      if (!hits.length) {
        toast.error('Aucun résultat', 'Essayez un autre mot, ou une référence : « Jean 3:16 », « Ps 23 ».');
        return;
      }
      setSearchHits({ query, hits });
      setTab('search');
      return;
    }
    setTab('read');
    setPosition({ bookNr: ref.book.nr, chapter: ref.chapter });
    const verses: number[] = [];
    if (ref.verse) for (let v = ref.verse; v <= (ref.verseEnd ?? ref.verse) && verses.length < 10; v++) verses.push(v);
    setSelected(verses);
    setRefInput('');
  };

  const allSelectedFavorite = selectedVerses.length > 0 && selectedVerses.every((v) => favoriteMap.has(`${book.name}|${position.chapter}|${v.verse}`));
  const prev = adjacentChapter(position.bookNr, position.chapter, -1);
  const next = adjacentChapter(position.bookNr, position.chapter, 1);
  const pickerBookData = pickerBook ? getBook(pickerBook) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScreenContainer scrollable onRefresh={tab === 'read' ? () => chapterQuery.refetch() : tab === 'favorites' ? () => favoritesQuery.refetch() : () => sharedQuery.refetch()} refreshing={false}>
        <View style={styles.page}>
        <Header title="Bible" subtitle={`${BIBLE_TRANSLATION_LABEL} · domaine public`} />

        <View style={styles.refRow}>
          <SearchBar value={refInput} onChangeText={setRefInput} placeholder="Jean 3:16, Ps 23… ou un mot : paix, grâce" style={{ flex: 1 }} />
          <Button title="Aller" size="sm" onPress={onGoToReference} disabled={!refInput.trim()} style={{ minHeight: 44 }} />
        </View>

        <ContentTabs
          tabs={[
            { key: 'read', label: 'Lecture', Icon: BookOpen },
            { key: 'favorites', label: 'Favoris', Icon: Bookmark, count: favoritesQuery.data?.length },
            { key: 'shared', label: 'Église', Icon: Users },
            ...(searchHits ? [{ key: 'search' as const, label: 'Recherche', Icon: Search, count: searchHits.hits.length }] : []),
          ]}
          value={tab}
          onChange={setTab}
          style={{ marginTop: 0, marginBottom: spacing.md }}
        />

        {tab === 'read' && (
          <>
            <View style={styles.toolbar}>
              <PressableScale
                onPress={() => {
                  setPickerTestament(book.testament);
                  setPickerBook(null);
                  setPickerOpen(true);
                }}
                style={styles.bookBtn}
                accessibilityRole="button"
                accessibilityLabel={`Choisir le livre et le chapitre, actuellement ${book.name} ${position.chapter}`}
              >
                <BookOpen size={20} color={colors.textPrimary} strokeWidth={iconStroke.regular} />
                <Text style={styles.bookBtnText} numberOfLines={1}>{book.name} {position.chapter}</Text>
                <ChevronDown size={20} color={colors.textPrimary} strokeWidth={iconStroke.regular} />
              </PressableScale>
              <View style={styles.fontBox}>
                <PressableScale onPress={() => changeFont(-1)} style={styles.fontBtn} accessibilityRole="button" accessibilityLabel="Réduire la taille du texte">
                  <Minus size={20} color={colors.textPrimary} strokeWidth={iconStroke.regular} />
                </PressableScale>
                <Text style={styles.fontLabel}>A</Text>
                <PressableScale onPress={() => changeFont(1)} style={styles.fontBtn} accessibilityRole="button" accessibilityLabel="Agrandir la taille du texte">
                  <Plus size={20} color={colors.textPrimary} strokeWidth={iconStroke.regular} />
                </PressableScale>
              </View>
            </View>

            {history.length > 1 && (
              <ChipGroup
                scrollable
                options={history.slice(1, 6).map((h) => ({ value: `${h.bookNr}:${h.chapter}`, label: `${getBook(h.bookNr)?.name} ${h.chapter}` }))}
                value={null}
                onChange={(v: string) => {
                  const [b, c] = v.split(':').map(Number);
                  goTo({ bookNr: b, chapter: c });
                }}
                style={{ marginBottom: spacing.md }}
                accessibilityLabel="Lectures récentes"
              />
            )}

            <View style={styles.reader}>
              {chapterQuery.isLoading ? (
                <View style={{ gap: 12 }}>
                  {Array.from({ length: 8 }).map((_, i) => (
                    <Skeleton key={i} height={18} width={`${70 + ((i * 7) % 30)}%`} />
                  ))}
                </View>
              ) : chapterQuery.isError ? (
                <StateFeedback
                  type="error"
                  title={isNetworkError(chapterQuery.error) ? 'Texte indisponible hors ligne' : 'Chargement impossible'}
                  message={
                    isNetworkError(chapterQuery.error)
                      ? 'Ce chapitre n’a pas encore été consulté et nécessite une connexion. Réessayez lorsque le réseau revient.'
                      : toUserMessage(chapterQuery.error)
                  }
                  onRetry={() => chapterQuery.refetch()}
                />
              ) : (
                <>
                  <Text style={styles.chapterTitle} accessibilityRole="header">
                    {book.name} {position.chapter}
                  </Text>
                  <Text style={[styles.chapterText, { fontSize, lineHeight: fontSize * 1.65 }]}>
                    {chapterQuery.data!.verses.map((v) => {
                      const isSel = selected.includes(v.verse);
                      const isFav = favoriteMap.has(`${book.name}|${position.chapter}|${v.verse}`);
                      return (
                        <Text
                          key={v.verse}
                          onPress={() => toggleVerse(v.verse)}
                          style={[isSel && styles.verseSelected, isFav && !isSel && styles.verseFavorite]}
                          accessibilityRole="button"
                          accessibilityLabel={`Verset ${v.verse}`}
                          accessibilityState={{ selected: isSel }}
                        >
                          <Text style={[styles.verseNum, { fontSize: Math.max(11, fontSize - 6) }]}>{v.verse} </Text>
                          {v.text}{' '}
                        </Text>
                      );
                    })}
                  </Text>
                  <Text style={styles.hint}>Touchez un verset pour le sélectionner, l’ajouter aux favoris ou le partager.</Text>
                </>
              )}
            </View>

            <View style={styles.navRow}>
              <Button
                title={prev ? `${getBook(prev.bookNr)?.name} ${prev.chapter}` : 'Début'}
                variant="outline"
                size="sm"
                icon={<ChevronLeft size={18} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
                onPress={() => goTo(prev)}
                disabled={!prev}
                style={{ flex: 1 }}
                accessibilityLabel="Chapitre précédent"
              />
              <Button
                title={next ? `${getBook(next.bookNr)?.name} ${next.chapter}` : 'Fin'}
                variant="outline"
                size="sm"
                icon={<ChevronRight size={18} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
                onPress={() => goTo(next)}
                disabled={!next}
                style={{ flex: 1 }}
                accessibilityLabel="Chapitre suivant"
              />
            </View>
            <Text style={styles.license}>
              Texte : {BIBLE_TRANSLATION_LABEL} (domaine public), intégrée à l’application — lecture hors ligne.
            </Text>
            <View style={{ height: selected.length ? 110 : 20 }} />
          </>
        )}

        {tab === 'favorites' && (
          favoritesQuery.isLoading ? (
            <StateFeedback type="loading" skeletonCount={3} />
          ) : favoritesQuery.isError ? (
            <StateFeedback type="error" message={toUserMessage(favoritesQuery.error)} onRetry={() => favoritesQuery.refetch()} />
          ) : (favoritesQuery.data ?? []).length === 0 ? (
            <StateFeedback
              type="empty"
              icon={<Bookmark size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
              title="Aucun favori"
              message="Sélectionnez un verset pendant la lecture pour l’ajouter à vos favoris."
              actionTitle="Ouvrir la lecture"
              onAction={() => setTab('read')}
            />
          ) : (
            favoritesQuery.data!.map((f, index) => {
              const b = getBookByName(f.book);
              return (
                <AnimatedEntrance key={f.id} direction="up" distance={8} delay={Math.min(index, 8) * 35}>
                  <View style={styles.favCard}>
                    <PressableScale
                      style={{ flex: 1 }}
                      onPress={() => b && router.setParams({ book: String(b.nr), chapter: String(f.chapter), verse: String(f.verse) })}
                      accessibilityRole="button"
                      accessibilityLabel={`Ouvrir ${f.book} ${f.chapter}:${f.verse}`}
                    >
                      <Text style={styles.favRef}>{f.book} {f.chapter}:{f.verse}</Text>
                      <Text style={styles.favText} numberOfLines={4}>« {f.verse_text} »</Text>
                      <Text style={styles.favDate}>Ajouté le {formatDate(f.created_at)}</Text>
                    </PressableScale>
                    <View>
                      <IconButton
                        icon={<Share2 size={22} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
                        onPress={async () => {
                          const outcome = await shareText(formatVerseShare([{ verse: f.verse, text: f.verse_text }], `${f.book} ${f.chapter}:${f.verse}`, BIBLE_TRANSLATION_LABEL));
                          if (outcome === 'copied') toast.success('Texte copié');
                        }}
                        accessibilityLabel="Partager ce verset"
                      />
                      <IconButton
                        icon={<Trash2 size={22} color={colors.error} strokeWidth={iconStroke.regular} />}
                        onPress={() => removeFavorite.submit(f.id)}
                        disabled={removeFavorite.isPending}
                        accessibilityLabel="Retirer des favoris"
                      />
                    </View>
                  </View>
                </AnimatedEntrance>
              );
            })
          )
        )}

        {tab === 'search' && searchHits && (
          <>
            <Text style={styles.searchSummary}>
              {searchHits.hits.length >= 150 ? '150 premiers résultats' : `${searchHits.hits.length} verset(s)`} pour « {searchHits.query} »
            </Text>
            {searchHits.hits.map((h) => (
              <PressableScale
                key={`${h.bookNr}-${h.chapter}-${h.verse}`}
                onPress={() => {
                  setTab('read');
                  setPosition({ bookNr: h.bookNr, chapter: h.chapter });
                  setSelected([h.verse]);
                }}
                style={styles.favCard}
                accessibilityRole="button"
                accessibilityLabel={`Ouvrir ${h.bookName} ${h.chapter}:${h.verse}`}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.favRef}>{h.bookName} {h.chapter}:{h.verse}</Text>
                  <Text style={styles.favText}>{h.text}</Text>
                </View>
              </PressableScale>
            ))}
          </>
        )}

        {tab === 'shared' && (
          sharedQuery.isLoading ? (
            <StateFeedback type="loading" skeletonCount={3} />
          ) : sharedQuery.isError ? (
            <StateFeedback type="error" message={toUserMessage(sharedQuery.error)} onRetry={() => sharedQuery.refetch()} />
          ) : (sharedQuery.data ?? []).length === 0 ? (
            <StateFeedback
              type="empty"
              icon={<Users size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
              title="Aucun verset partagé"
              message="Partagez un verset avec votre église depuis la lecture."
            />
          ) : (
            sharedQuery.data!.map((v) => (
              <View key={v.id} style={styles.favCard}>
                <GradientAvatar name={displayName(v.author)} size={40} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.favRef}>{v.theme || `${v.book} ${v.chapter}:${v.verse}`}</Text>
                  <Text style={styles.favText}>« {v.verse_text} »</Text>
                  <Text style={styles.favDate}>Partagé par {displayName(v.author)} · {formatDate(v.created_at)}</Text>
                </View>
              </View>
            ))
          )
        )}
        </View>
      </ScreenContainer>

      {/* Barre d'actions de sélection */}
      {tab === 'read' && selectedVerses.length > 0 && (
        <AnimatedEntrance direction="up" distance={16} duration={220} style={styles.selectionBar}>
          <View style={styles.selectionInner}>
            <View style={{ flex: 1 }}>
              <Text style={styles.selectionRef}>{reference}</Text>
              <Text style={styles.selectionCount}>{selectedVerses.length} verset(s) sélectionné(s)</Text>
            </View>
            <PressableScale onPress={() => favoriteMutation.submit()} style={styles.selBtn} accessibilityRole="button" accessibilityLabel={allSelectedFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}>
              {allSelectedFavorite ? <BookmarkCheck size={24} color={colors.gold} strokeWidth={iconStroke.active} /> : <Bookmark size={24} color={colors.textWhite} strokeWidth={iconStroke.regular} />}
            </PressableScale>
            <PressableScale onPress={onShareText} style={styles.selBtn} accessibilityRole="button" accessibilityLabel="Partager le texte">
              <Share2 size={24} color={colors.textWhite} strokeWidth={iconStroke.regular} />
            </PressableScale>
            <PressableScale onPress={() => setCardOpen(true)} style={styles.selBtn} accessibilityRole="button" accessibilityLabel="Créer une carte de verset">
              <ImageIcon size={24} color={colors.textWhite} strokeWidth={iconStroke.regular} />
            </PressableScale>
            <PressableScale onPress={() => setSelected([])} style={styles.selBtn} accessibilityRole="button" accessibilityLabel="Effacer la sélection">
              <X size={24} color={colors.textWhite} strokeWidth={iconStroke.regular} />
            </PressableScale>
          </View>
        </AnimatedEntrance>
      )}

      {/* Sélecteur livre / chapitre */}
      <FormSheet visible={pickerOpen} title={pickerBookData ? pickerBookData.name : 'Choisir un livre'} subtitle={pickerBookData ? 'Choisissez un chapitre' : undefined} onClose={() => setPickerOpen(false)}>
        {!pickerBookData ? (
          <>
            <SegmentedControl
              segments={[
                { value: 'AT', label: 'Ancien Testament' },
                { value: 'NT', label: 'Nouveau Testament' },
              ]}
              value={pickerTestament}
              onChange={setPickerTestament}
              style={{ marginBottom: spacing.md }}
            />
            <View style={styles.grid}>
              {BIBLE_BOOKS.filter((b) => b.testament === pickerTestament).map((b) => (
                <PressableScale
                  key={b.nr}
                  onPress={() => (b.chapters === 1 ? (goTo({ bookNr: b.nr, chapter: 1 }), setPickerOpen(false)) : setPickerBook(b.nr))}
                  style={[styles.bookChip, b.nr === position.bookNr && styles.chipActive]}
                  accessibilityRole="button"
                  accessibilityLabel={b.name}
                >
                  <Text style={[styles.bookChipText, b.nr === position.bookNr && styles.chipActiveText]} numberOfLines={1}>{b.name}</Text>
                </PressableScale>
              ))}
            </View>
          </>
        ) : (
          <>
            <Button title="Autres livres" variant="ghost" size="sm" icon={<ChevronLeft size={18} color={colors.primary} strokeWidth={iconStroke.regular} />} onPress={() => setPickerBook(null)} style={{ alignSelf: 'flex-start' }} />
            <View style={styles.grid}>
              {Array.from({ length: pickerBookData.chapters }, (_, i) => i + 1).map((c) => (
                <PressableScale
                  key={c}
                  onPress={() => {
                    goTo({ bookNr: pickerBookData.nr, chapter: c });
                    setPickerOpen(false);
                  }}
                  style={[styles.chapterChip, pickerBookData.nr === position.bookNr && c === position.chapter && styles.chipActive]}
                  accessibilityRole="button"
                  accessibilityLabel={`Chapitre ${c}`}
                >
                  <Text style={[styles.chapterChipText, pickerBookData.nr === position.bookNr && c === position.chapter && styles.chipActiveText]}>{c}</Text>
                </PressableScale>
              ))}
            </View>
          </>
        )}
      </FormSheet>

      {/* Carte visuelle de verset */}
      <FormSheet
        visible={cardOpen}
        title="Carte de verset"
        subtitle="Choisissez un style sobre puis partagez."
        onClose={() => setCardOpen(false)}
        footer={
          <>
            <Button title="Partager" icon={<Share2 size={18} color={colors.textWhite} strokeWidth={iconStroke.regular} />} onPress={onShareText} style={{ flex: 1 }} />
            {activeChurch ? (
              <Button title="À mon église" variant="outline" icon={<Users size={18} color={colors.textPrimary} strokeWidth={iconStroke.regular} />} onPress={() => shareInChurch.submit()} loading={shareInChurch.isPending} disabled={shareInChurch.isPending} style={{ flex: 1 }} />
            ) : null}
          </>
        }
      >
        <ChipGroup
          options={(Object.keys(CARD_STYLES) as CardStyle[]).map((k) => ({ value: k, label: CARD_STYLES[k].label }))}
          value={cardStyle}
          onChange={setCardStyle}
          style={{ marginBottom: spacing.md }}
        />
        <View
          style={[styles.verseCard, { backgroundColor: CARD_STYLES[cardStyle].bg }, cardStyle === 'light' && { borderWidth: 1, borderColor: colors.separator }]}
          accessible
          accessibilityLabel={`${reference} : ${selectedVerses.map((v) => v.text).join(' ')}`}
        >
          {CARD_STYLES[cardStyle].gradient ? <GradientFill colors={CARD_STYLES[cardStyle].gradient!} radius={24} /> : null}
          <View style={[styles.cardAccent, { backgroundColor: CARD_STYLES[cardStyle].accent }]} />
          <Text style={[styles.cardText, { color: CARD_STYLES[cardStyle].fg, fontSize: isPhone ? 19 : 22, lineHeight: isPhone ? 28 : 32 }]}>
            « {selectedVerses.map((v) => v.text).join(' ')} »
          </Text>
          <Text style={[styles.cardRef, { color: CARD_STYLES[cardStyle].accent }]}>{reference}</Text>
          <View style={styles.cardFooter}>
            <Badge label={BIBLE_TRANSLATION_LABEL} variant={cardStyle === 'light' ? 'primary' : 'default'} />
            <Text style={[styles.cardBrand, { color: CARD_STYLES[cardStyle].fg }]}>Évangile Connect</Text>
          </View>
        </View>
      </FormSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  searchSummary: { ...typography.bodySecondary, marginBottom: spacing.sm },
  page: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  refRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', marginBottom: spacing.xs },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md, gap: spacing.sm },
  bookBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.inputFill,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    flexShrink: 1,
  },
  bookBtnText: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary, flexShrink: 1 },
  fontBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.inputFill, borderRadius: 12 },
  fontBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  fontLabel: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  reader: {
    paddingVertical: spacing.sm,
  },
  chapterTitle: { fontFamily: fonts.headingExtraBold, fontSize: 26, color: colors.textPrimary, marginBottom: spacing.md, letterSpacing: -0.3 },
  chapterText: { fontFamily: fonts.regular, color: colors.textPrimary },
  verseNum: { fontFamily: fonts.bold, color: colors.goldDark },
  verseSelected: { backgroundColor: colors.primaryLight, textDecorationLine: 'underline', textDecorationColor: colors.primary },
  verseFavorite: { backgroundColor: colors.goldLight },
  hint: { ...typography.bodySecondary, marginTop: spacing.lg },
  navRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  license: { ...typography.caption, fontSize: 12, textAlign: 'center', marginTop: spacing.md },
  favCard: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  favRef: { fontFamily: fonts.extraBold, fontSize: 14, color: colors.goldDark },
  favText: { ...typography.body, fontSize: 15, marginTop: 4, fontStyle: 'italic' },
  favDate: { ...typography.caption, fontSize: 12, marginTop: 6 },
  selectionBar: { position: 'absolute', left: 0, right: 0, bottom: 12, alignItems: 'center', paddingHorizontal: spacing.lg },
  selectionInner: {
    width: '100%',
    maxWidth: 640,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.midnight,
    borderRadius: 20,
    paddingVertical: 8,
    paddingLeft: spacing.lg,
    paddingRight: 4,
    ...shadows.floating,
  },
  selectionRef: { fontFamily: fonts.bold, fontSize: 14, color: colors.gold },
  selectionCount: { ...typography.caption, fontSize: 12, color: 'rgba(255,255,255,0.75)' },
  selBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bookChip: {
    minWidth: '30%',
    flexGrow: 1,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: borderRadius.md,
    backgroundColor: colors.inputFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookChipText: { fontFamily: fonts.semiBold, fontSize: 13, color: colors.textPrimary },
  chapterChip: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.inputFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chapterChipText: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  chipActive: { backgroundColor: colors.midnight, borderColor: colors.midnight },
  chipActiveText: { color: colors.textWhite },
  verseCard: { borderRadius: 24, padding: spacing.xl, overflow: 'hidden', minHeight: 260, justifyContent: 'center' },
  cardAccent: { width: 44, height: 4, borderRadius: 2, marginBottom: spacing.lg },
  cardText: { fontFamily: fonts.semiBold, fontStyle: 'italic' },
  cardRef: { fontFamily: fonts.headingExtraBold, fontSize: 18, marginTop: spacing.lg },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.xl, gap: spacing.sm },
  cardBrand: { fontFamily: fonts.bold, fontSize: 12, opacity: 0.8 },
});
