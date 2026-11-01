// ====================================================================
// ÉVANGILE CONNECT — ACCUEIL STYLE FACEBOOK (RÉSEAU SOCIAL CHRÉTIEN)
// 1. Barre supérieure (maquette) : ☰ à gauche, logo centré, recherche + cloche à droite
// 2. Boîte "Quoi de neuf ?" avec saisie directe, publication fonctionnelle et persistée
// 3. Stories rectangulaires verticales avec photo de fond et visualiseur immersif
// 4. Fil social chrétien : cultes, témoignages, annonces, méditations,
//    actions Bénir (Like), Commenter (avec feuille de commentaires interactive), Partager (Share natif)
// 5. Barre de recherche temps-réel filtrant l'ensemble du fil
// ====================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Platform,
  RefreshControl,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ScrollView,
} from 'react-native';
// Modale par portail : le <Modal> natif reste à 0 × 0 sur Android (RN 0.76).
import { AppModal as Modal } from '../../../components/ui/AppModal';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import {
  FacebookHeader,
  CreatePostCard,
  SocialStoriesRail,
  SocialStory,
  SocialFeedCard,
  SocialFeedPostProps,
} from '../../../components/feed/SocialFeedFacebook';
import { MainMenuDrawer } from '../../../components/navigation/MainMenu';
import { CreateActionSheet } from '../../../components/navigation/CreateActionSheet';
import { StoryViewer, StorySlide } from '../../../components/feed/Stories';
import { useAuth } from '../../../hooks/useAuth';
import { useChurch } from '../../../hooks/useChurch';
import { useBranding } from '../../../context/BrandingContext';
import { qk } from '../../../hooks/queries';
import { fetchChapter, SUGGESTED_REFERENCES } from '../../../lib/bible';
import { getChurchAnnouncements } from '../../../lib/communityModules';
import { getUnreadNotificationsCount, greetingFirstName } from '../../../lib/memberHome';
import { readJson, writeJson } from '../../../lib/storage';
import { BRAND_IMAGES } from '../../../lib/brandImages';
import { colors, fonts, spacing } from '../../../lib/theme';
import { useResponsive } from '../../../lib/responsive';
import {
  X,
  Send,
  BookOpen,
  Search,
  MessageCircle,
  Check,
  Heart,
  Sparkles,
  Church,
  CalendarDays,
  Tv,
  Megaphone,
  HandHeart,
  Share2,
} from '../../../components/icons';

const USER_POSTS_STORAGE_KEY = 'evangile_user_feed_posts_v2';

const POPULAR_VERSES = [
  { ref: 'Jean 3:16', verse: 'Car Dieu a tant aimé le monde qu’il a donné son Fils unique, afin que quiconque croit en lui ne périsse point, mais qu’il ait la vie éternelle.' },
  { ref: 'Psaume 23:1', verse: 'L’Éternel est mon berger: je ne manquerai de rien.' },
  { ref: 'Romains 8:28', verse: 'Nous savons, du reste, que toutes choses concourent au bien de ceux qui aiment Dieu, de ceux qui sont appelés selon son dessein.' },
  { ref: 'Philippiens 4:13', verse: 'Je puis tout par celui qui me fortifie.' },
  { ref: 'Jérémie 29:11', verse: 'Car je connais les projets que j’ai formés sur vous, dit l’Éternel, projets de paix et non de malheur, afin de vous donner un avenir et de l’espérance.' },
];

export default function FacebookStyleHomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDesktop, isTablet } = useResponsive();
  const isWide = isDesktop || isTablet;
  const { profile, user } = useAuth();
  const { activeChurch, activeMembership } = useChurch();
  const { branding } = useBranding();
  const churchId = activeChurch?.id;

  const [menuOpen, setMenuOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [versePickerOpen, setVersePickerOpen] = useState(false);
  const [newPostText, setNewPostText] = useState('');
  const [attachedVerse, setAttachedVerse] = useState<{ ref: string; verse: string } | null>(null);
  const [viewerVisible, setViewerVisible] = useState(false);
  const [activeStoryIndex, setActiveStoryIndex] = useState(0);

  // Recherche dynamique
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Publications créées par l'utilisateur
  const [userCreatedPosts, setUserCreatedPosts] = useState<SocialFeedPostProps[]>([]);

  // Commentaires interactifs
  const [commentModalOpen, setCommentModalOpen] = useState(false);
  const [activeCommentPost, setActiveCommentPost] = useState<{ id: string; title: string } | null>(null);
  const [newCommentInput, setNewCommentInput] = useState('');
  const [commentsByPost, setCommentsByPost] = useState<Record<string, Array<{ id: string; author: string; text: string; time: string }>>>({
    'post-culte': [
      { id: 'c1', author: 'Pasteur Samuel', text: 'Soyez tous les bienvenus dimanche !', time: 'Il y a 45 min' },
      { id: 'c2', author: 'Sœur Marie-Noëlle', text: 'Amen, nous serons là avec toute la famille !', time: 'Il y a 30 min' },
    ],
    'post-verse': [
      { id: 'c3', author: 'Frère David', text: 'Gloire à Dieu pour cette promesse divine.', time: 'Il y a 1 h' },
    ],
  });

  // Données de l'utilisateur
  const firstName = greetingFirstName(profile?.full_name || user?.user_metadata?.full_name) || 'Jean-Baptiste';
  const churchName = activeChurch?.name || 'Église Évangile de Vie';

  // Charger les publications utilisateur sauvegardées
  useEffect(() => {
    readJson<any[]>(USER_POSTS_STORAGE_KEY, []).then((saved) => {
      if (saved && Array.isArray(saved) && saved.length > 0) {
        setUserCreatedPosts(saved);
      }
    });
  }, []);

  // 1. Verset du jour
  const ref = SUGGESTED_REFERENCES[new Date().getDate() % SUGGESTED_REFERENCES.length];
  const verseQuery = useQuery({
    queryKey: qk.bibleChapter(ref.bookNr, ref.chapter),
    queryFn: () => fetchChapter(ref.bookNr, ref.chapter),
    staleTime: Infinity,
  });
  const verseText =
    verseQuery.data?.verses.find((v) => v.verse === ref.verse)?.text ||
    "Remets ton sort à l'Éternel, confie-toi en lui, et il agira.";
  const verseRef = ref.label || 'Psaume 37:5';

  // 2. Annonces d'église
  const announcementsQuery = useQuery({
    queryKey: qk.announcements(churchId),
    queryFn: () => getChurchAnnouncements(churchId),
    enabled: Boolean(churchId),
  });

  // 3. Notifications
  const unreadQuery = useQuery({
    queryKey: qk.unreadNotifications(churchId, user?.id),
    queryFn: () => getUnreadNotificationsCount(churchId),
    enabled: Boolean(churchId && user?.id),
    staleTime: 30_000,
  });
  const unreadCount = unreadQuery.data ?? 3;

  // Interactions locales (likes & prières)
  const [likedPosts, setLikedPosts] = useState<Record<string, boolean>>({
    'post-culte': true,
  });

  const toggleLike = (postId: string) => {
    setLikedPosts((prev) => ({ ...prev, [postId]: !prev[postId] }));
  };

  const handleShare = async (title: string, text: string) => {
    try {
      await Share.share({
        title: title || 'Évangile Connect',
        message: `${title}\n\n${text}\n\nPartagé depuis l'application Évangile Connect`,
      });
    } catch {
      // Ignoré
    }
  };

  const openComments = (postId: string, title: string) => {
    setActiveCommentPost({ id: postId, title });
    setCommentModalOpen(true);
  };

  const submitComment = () => {
    if (!newCommentInput.trim() || !activeCommentPost) return;
    const commentItem = {
      id: `comment-${Date.now()}`,
      author: firstName,
      text: newCommentInput.trim(),
      time: "À l'instant",
    };
    setCommentsByPost((prev) => ({
      ...prev,
      [activeCommentPost.id]: [...(prev[activeCommentPost.id] || []), commentItem],
    }));
    setNewCommentInput('');
  };

  const handlePublishPost = () => {
    if (!newPostText.trim()) return;
    const postId = `user-post-${Date.now()}`;
    const newPost: SocialFeedPostProps = {
      id: postId,
      churchName: churchName,
      authorName: firstName,
      publishedAgo: "À l'instant",
      contentTitle: 'Témoignage & Prière',
      contentText: newPostText.trim(),
      badgeLabel: 'Membre Vérifié',
      likesCount: 1,
      commentsCount: 0,
      sharesCount: 0,
      isLiked: true,
      verseHighlight: attachedVerse ? { verse: attachedVerse.verse, ref: attachedVerse.ref } : undefined,
      onLikePress: () => toggleLike(postId),
      onCommentPress: () => openComments(postId, 'Témoignage & Prière'),
      onSharePress: () => handleShare('Témoignage & Prière', newPostText.trim()),
    };

    const nextList = [newPost, ...userCreatedPosts];
    setUserCreatedPosts(nextList);
    setLikedPosts((prev) => ({ ...prev, [postId]: true }));
    writeJson(USER_POSTS_STORAGE_KEY, nextList).catch(() => undefined);

    setPostModalOpen(false);
    setNewPostText('');
    setAttachedVerse(null);
  };

  useFocusEffect(
    useCallback(() => {
      // En-tête bleu nuit (maquette) : barre d'état claire, restaurée en quittant l'accueil.
      StatusBar.setBarStyle('light-content');
      if (Platform.OS === 'android') StatusBar.setBackgroundColor(colors.midnight);
      return () => {
        StatusBar.setBarStyle('dark-content');
        if (Platform.OS === 'android') StatusBar.setBackgroundColor('#FFFFFF');
      };
    }, []),
  );

  // ------------------------------------------------------------------
  // STORIES VERTICALES
  // ------------------------------------------------------------------
  const stories: SocialStory[] = useMemo(
    () => [
      {
        id: 'story-add',
        title: 'Créer une story',
        authorName: 'Votre story',
        imageSource: BRAND_IMAGES.memberAvatar,
        isAddStory: true,
        onPress: () => setCreateOpen(true),
      },
      {
        id: 'story-direct',
        title: 'Culte en direct',
        authorName: churchName,
        imageSource: BRAND_IMAGES.welcomeHero,
        isLive: true,
        onPress: () => {
          setActiveStoryIndex(0);
          setViewerVisible(true);
        },
      },
      {
        id: 'story-youth',
        title: 'Jeunesse en action',
        authorName: 'Réunion des Jeunes',
        imageSource: BRAND_IMAGES.youthThumb,
        onPress: () => {
          setActiveStoryIndex(1);
          setViewerVisible(true);
        },
      },
      {
        id: 'story-word',
        title: 'Parole & Prière',
        authorName: 'Méditation quotidienne',
        imageSource: BRAND_IMAGES.onboardingWord,
        onPress: () => {
          setActiveStoryIndex(2);
          setViewerVisible(true);
        },
      },
      {
        id: 'story-events',
        title: 'Sortie Évangélisation',
        authorName: 'Mission Abidjan',
        imageSource: BRAND_IMAGES.onboardingEvents,
        onPress: () => {
          setActiveStoryIndex(3);
          setViewerVisible(true);
        },
      },
    ],
    [churchName],
  );

  const storySlides: StorySlide[] = useMemo(
    () => [
      {
        key: 'live-slide',
        kicker: 'Culte Dominical',
        title: 'Louange & Adoration en direct',
        body: 'Rejoignez toute la communauté en direct ce dimanche. Que la gloire de Dieu se manifeste dans chaque foyer.',
        meta: churchName,
        palette: ['#0F1B36', '#1E3A8A', '#2563EB'],
        cta: {
          label: 'Regarder le direct',
          onPress: () => {
            setViewerVisible(false);
            router.push('/(app)/(tabs)/media' as any);
          },
        },
      },
      {
        key: 'youth-slide',
        kicker: 'Jeunesse Connectée',
        title: 'Impact Jeunesse & Foi',
        body: 'Plus de 80 jeunes rassemblés pour la prière et la fraternité. Gloire à Jésus !',
        meta: 'Ce samedi à 16h',
        palette: ['#B45309', '#D4A84F', '#FEF3C7'],
      },
      {
        key: 'verse-slide',
        kicker: 'Verset Vivant',
        title: 'Psaume 119:105',
        body: '« Ta parole est une lampe à mes pieds et une lumière sur mon sentier. »',
        meta: 'Méditation du jour',
        palette: ['#15803D', '#22C55E', '#DCFCE7'],
      },
      {
        key: 'mission-slide',
        kicker: 'Sortie Missionnaire',
        title: 'Évangélisation Cocody',
        body: '48 personnes rencontrées et 31 suivis enregistrés dans la paix du Seigneur.',
        meta: 'Département Évangélisation',
        palette: ['#1E3A8A', '#3B82F6', '#93C5FD'],
      },
    ],
    [churchName, router],
  );

  // ------------------------------------------------------------------
  // LISTE DES PUBLICATIONS DU FIL
  // ------------------------------------------------------------------
  const staticPosts: SocialFeedPostProps[] = useMemo(() => {
    return [
      {
        id: 'post-culte',
        churchName: churchName,
        authorName: 'Pasteur Samuel',
        publishedAgo: 'Il y a 1 h',
        contentTitle: 'Culte Spécial de Bénédiction & d’Actions de Grâce',
        contentText:
          'Frères et sœurs en Christ, nous vous invitons ce dimanche de 09h00 à 11h30 pour un temps exceptionnel dans la présence du Seigneur. Venez avec vos familles et vos amis !',
        imageSource: BRAND_IMAGES.welcomeHero,
        likesCount: 142 + (likedPosts['post-culte'] ? 1 : 0),
        commentsCount: (commentsByPost['post-culte']?.length ?? 2),
        sharesCount: 14,
        isLiked: Boolean(likedPosts['post-culte']),
        onLikePress: () => toggleLike('post-culte'),
        onCommentPress: () => openComments('post-culte', 'Culte Spécial de Bénédiction'),
        onSharePress: () =>
          handleShare(
            'Culte Spécial de Bénédiction',
            'Frères et sœurs en Christ, nous vous invitons ce dimanche de 09h00 à 11h30 pour un temps exceptionnel dans la présence du Seigneur.',
          ),
        onHeaderPress: () => router.push('/(auth)/select-church' as any),
      },
      {
        id: 'post-verse',
        churchName: churchName,
        authorName: 'Département Enseignement',
        publishedAgo: 'Ce matin à 07h00',
        contentTitle: 'Méditation et promesse divine du jour',
        contentText:
          'Que cette parole vivante affermisse votre cœur face à tous les défis de cette semaine. Dieu est fidèle et agit pour ceux qui se confient en Lui.',
        verseHighlight: {
          verse: verseText,
          ref: verseRef,
        },
        likesCount: 89 + (likedPosts['post-verse'] ? 1 : 0),
        commentsCount: (commentsByPost['post-verse']?.length ?? 1),
        sharesCount: 35,
        isLiked: Boolean(likedPosts['post-verse']),
        onLikePress: () => toggleLike('post-verse'),
        onCommentPress: () => openComments('post-verse', 'Méditation et promesse divine du jour'),
        onSharePress: () => handleShare('Méditation du jour', `${verseText} (${verseRef})`),
      },
      {
        id: 'post-youth',
        churchName: churchName,
        authorName: 'Comité de la Jeunesse',
        publishedAgo: 'Il y a 3 h',
        contentTitle: 'Rassemblement des jeunes chrétiens d’Abidjan',
        contentText:
          'Gloire à Dieu pour ces moments d’édification, de chants et de partage de la Parole. Retrouvez toutes les photos et les moments forts dans notre espace communauté !',
        imageSource: BRAND_IMAGES.youthThumb,
        likesCount: 67 + (likedPosts['post-youth'] ? 1 : 0),
        commentsCount: (commentsByPost['post-youth']?.length ?? 0),
        sharesCount: 5,
        isLiked: Boolean(likedPosts['post-youth']),
        onLikePress: () => toggleLike('post-youth'),
        onCommentPress: () => openComments('post-youth', 'Rassemblement des jeunes chrétiens d’Abidjan'),
        onSharePress: () =>
          handleShare(
            'Rassemblement des jeunes chrétiens d’Abidjan',
            'Gloire à Dieu pour ces moments d’édification, de chants et de partage de la Parole.',
          ),
      },
    ];
  }, [churchName, verseText, verseRef, likedPosts, commentsByPost]);

  // Fusionner les publications créées avec les publications officielles
  const allPosts = useMemo(() => {
    const updatedUserPosts = userCreatedPosts.map((p) => ({
      ...p,
      isLiked: Boolean(likedPosts[p.id]),
      likesCount: (p.likesCount ?? 0) + (likedPosts[p.id] ? 1 : 0),
      commentsCount: commentsByPost[p.id]?.length ?? p.commentsCount,
      onLikePress: () => toggleLike(p.id),
      onCommentPress: () => openComments(p.id, p.contentTitle || 'Témoignage'),
      onSharePress: () => handleShare(p.contentTitle || 'Témoignage', p.contentText ?? ''),
    }));
    return [...updatedUserPosts, ...staticPosts];
  }, [userCreatedPosts, staticPosts, likedPosts, commentsByPost]);

  // Filtrage avec la barre de recherche
  const displayedPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allPosts;
    return allPosts.filter(
      (p) =>
        (p.contentText ?? '').toLowerCase().includes(q) ||
        (p.contentTitle && p.contentTitle.toLowerCase().includes(q)) ||
        (p.authorName ?? '').toLowerCase().includes(q) ||
        (p.verseHighlight && p.verseHighlight.verse.toLowerCase().includes(q)) ||
        (p.verseHighlight && p.verseHighlight.ref.toLowerCase().includes(q)),
    );
  }, [allPosts, searchQuery]);

  return (
    <View style={styles.root}>
      {/* 1. BARRE SUPÉRIEURE TYPE FACEBOOK */}
      <FacebookHeader
        topInset={insets.top}
        unreadNotifications={unreadCount}
        onSearchPress={() => setSearchVisible((prev) => !prev)}
        onNotificationsPress={() => router.push('/(app)/notifications' as any)}
        onMenuPress={() => setMenuOpen(true)}
      />

      {/* BARRE DE RECHERCHE DÉROULANTE INTERACTIVE */}
      {searchVisible ? (
        <View style={styles.searchBarBox}>
          <Search size={18} color={colors.primary} />
          <TextInput
            style={styles.searchBarInput}
            placeholder="Rechercher publications, versets, prédications…"
            placeholderTextColor={colors.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoFocus
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <X size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity onPress={() => setSearchVisible(false)}>
              <Text style={styles.searchCancelText}>Fermer</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : null}

      {/* 2. FIL SOCIAL AVEC LAYOUT RESPONSIVE (MOBILE / TABLETTE / BUREAU) */}
      <View style={[styles.mainBody, isWide && styles.mainBodyWide]}>
        {isDesktop ? (
          <View style={styles.desktopLeftCol}>
            {/* Carte d'église active & profil */}
            <View style={styles.desktopCard}>
              <View style={styles.churchBadgeHeader}>
                <Church size={22} color={colors.primary} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.churchBadgeTitle} numberOfLines={1}>{churchName}</Text>
                  <Text style={styles.churchBadgeCity}>{activeChurch?.city || 'Abidjan'}, {activeChurch?.country || "Côte d'Ivoire"}</Text>
                </View>
              </View>
              <View style={styles.memberRow}>
                <View style={styles.memberAvatarCircle}>
                  <Text style={styles.memberAvatarText}>{firstName.charAt(0)}</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.memberNameText}>{firstName}</Text>
                  <Text style={styles.memberRoleText}>
                    {activeMembership?.role === 'admin' || activeMembership?.role === 'super_admin' ? 'Administrateur' : activeMembership?.role === 'group_leader' ? "Responsable d'équipe" : 'Fidèle & Disciple'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Menu des Raccourcis Rapides */}
            <View style={styles.desktopCard}>
              <Text style={styles.desktopSectionTitle}>Raccourcis & Édification</Text>
              <TouchableOpacity onPress={() => router.push('/(app)/(tabs)/bible' as any)} style={styles.desktopMenuRow}>
                <BookOpen size={18} color={colors.primary} />
                <Text style={styles.desktopMenuLabel}>Bible d'étude & Méditations</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => router.push('/(app)/(tabs)/media' as any)} style={styles.desktopMenuRow}>
                <Tv size={18} color={colors.primary} />
                <Text style={styles.desktopMenuLabel}>Prédications & Cultes en Direct</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => router.push('/(app)/calendar' as any)} style={styles.desktopMenuRow}>
                <CalendarDays size={18} color={colors.primary} />
                <Text style={styles.desktopMenuLabel}>Agenda des Cultes & Activités</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => router.push('/(app)/announcements' as any)} style={styles.desktopMenuRow}>
                <Megaphone size={18} color={colors.primary} />
                <Text style={styles.desktopMenuLabel}>Annonces officielles de l'Église</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => router.push('/(app)/pastoral-care' as any)} style={styles.desktopMenuRow}>
                <HandHeart size={18} color={colors.primary} />
                <Text style={styles.desktopMenuLabel}>Conseil pastoral & Intentions</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => router.push('/(app)/resources-giving' as any)} style={styles.desktopMenuRow}>
                <Sparkles size={18} color={colors.gold} />
                <Text style={styles.desktopMenuLabel}>Ressources d'étude & Dons</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        <View style={[styles.centerFeedCol, isWide && styles.centerFeedColWide]}>
          <FlatList
            data={displayedPosts}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => <SocialFeedCard {...item} />}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
            refreshControl={
              <RefreshControl
                refreshing={announcementsQuery.isRefetching}
                onRefresh={() => announcementsQuery.refetch()}
                colors={[colors.primary]}
              />
            }
            ListHeaderComponent={
              <>
                {/* Boîte de publication interactive avec input direct */}
                <CreatePostCard
                  userName={firstName}
                  value={newPostText}
                  onChangeText={setNewPostText}
                  onSubmitPost={handlePublishPost}
                  onPressPrompt={() => setPostModalOpen(true)}
                  onPressLive={() => router.push('/(app)/(tabs)/media' as any)}
                  onPressPhoto={() => setPostModalOpen(true)}
                  onPressVerse={() => {
                    setVersePickerOpen(true);
                  }}
                />

                {/* Rangée de Stories Rectangulaires Verticales */}
                <SocialStoriesRail stories={stories} />

                {/* Indicateur de recherche active */}
                {searchQuery ? (
                  <View style={styles.searchResultsInfo}>
                    <Text style={styles.searchResultsText}>
                      {displayedPosts.length} résultat{displayedPosts.length > 1 ? 's' : ''} pour « {searchQuery} »
                    </Text>
                  </View>
                ) : null}
              </>
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Search size={40} color={colors.textSecondary} />
                <Text style={styles.emptyTitle}>Aucune publication trouvée</Text>
                <Text style={styles.emptySubtitle}>Essayez un autre mot-clé ou effacez la recherche.</Text>
              </View>
            }
          />
        </View>

        {isWide ? (
          <View style={styles.desktopRightCol}>
            {/* Verset du Jour Or */}
            <View style={styles.verseCardDesktop}>
              <View style={styles.verseBadgeDesktop}>
                <Sparkles size={14} color="#B45309" />
                <Text style={styles.verseBadgeText}>Verset du Jour</Text>
              </View>
              <Text style={styles.verseQuoteDesktop}>« {verseText} »</Text>
              <Text style={styles.verseRefDesktop}>{verseRef}</Text>
              <TouchableOpacity
                onPress={() => handleShare('Verset du jour', `${verseText} (${verseRef})`)}
                style={styles.verseShareBtn}
              >
                <Share2 size={14} color="#14213D" />
                <Text style={styles.verseShareText}>Partager la Parole</Text>
              </TouchableOpacity>
            </View>

            {/* Cultes & Rassemblements */}
            <View style={styles.desktopCard}>
              <Text style={styles.desktopSectionTitle}>Cultes & Rassemblements</Text>
              <View style={styles.serviceItem}>
                <View style={styles.serviceDot} />
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={styles.serviceName}>Grand Culte de Célébration</Text>
                  <Text style={styles.serviceTime}>Dimanche • 09h00 - 11h30</Text>
                </View>
              </View>
              <View style={styles.serviceItem}>
                <View style={[styles.serviceDot, { backgroundColor: colors.gold }]} />
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={styles.serviceName}>Prière & Intercession</Text>
                  <Text style={styles.serviceTime}>Mercredi • 18h30 - 20h00</Text>
                </View>
              </View>
            </View>

            {/* Dernières Annonces Officielles */}
            <View style={styles.desktopCard}>
              <Text style={styles.desktopSectionTitle}>Annonces Prioritaires</Text>
              {(announcementsQuery.data ?? []).slice(0, 3).map((a) => (
                <TouchableOpacity
                  key={a.id}
                  onPress={() => router.push('/(app)/announcements' as any)}
                  style={styles.announcementMiniRow}
                >
                  <View style={styles.announcementDot} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.announcementMiniTitle} numberOfLines={1}>{a.title}</Text>
                    <Text style={styles.announcementMiniBody} numberOfLines={2}>{a.body}</Text>
                  </View>
                </TouchableOpacity>
              ))}
              {!(announcementsQuery.data?.length) ? (
                <Text style={styles.announcementMiniEmpty}>Aucune annonce récente pour le moment.</Text>
              ) : null}
            </View>
          </View>
        ) : null}
      </View>

      {/* 3. MODAL DE RÉDACTION DE POST / TÉMOIGNAGE */}
      <Modal visible={postModalOpen} animationType="slide" transparent onRequestClose={() => setPostModalOpen(false)}>
        <View style={styles.composeModalOverlay}>
          <View style={[styles.composeModalBox, { paddingTop: insets.top + 10 }]}>
            <View style={styles.composeModalHead}>
              <Text style={styles.composeModalTitle}>Créer une publication</Text>
              <TouchableOpacity onPress={() => setPostModalOpen(false)} style={styles.composeCloseBtn} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                <X size={20} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <View style={styles.composeUserRow}>
              <View style={styles.composeAvatarWrap}>
                <Text style={styles.composeAvatarText}>{firstName[0]}</Text>
              </View>
              <View>
                <Text style={styles.composeUserName}>{firstName}</Text>
                <Text style={styles.composePrivacyTag}>🌐 Public · {churchName}</Text>
              </View>
            </View>

            {/* Verset biblique attaché */}
            {attachedVerse ? (
              <View style={styles.attachedVerseBox}>
                <View style={styles.attachedVerseTop}>
                  <BookOpen size={16} color={colors.primary} />
                  <Text style={styles.attachedVerseRef}>{attachedVerse.ref}</Text>
                  <TouchableOpacity onPress={() => setAttachedVerse(null)} style={{ marginLeft: 'auto' }}>
                    <X size={16} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>
                <Text style={styles.attachedVerseText} numberOfLines={2}>
                  « {attachedVerse.verse} »
                </Text>
              </View>
            ) : null}

            <TextInput
              style={styles.composeInput}
              placeholder="Que voulez-vous partager avec l’église aujourd’hui ?"
              placeholderTextColor={colors.textSecondary}
              multiline
              autoFocus
              value={newPostText}
              onChangeText={setNewPostText}
            />

            {/* Raccourci verset dans le modal */}
            <View style={styles.composeQuickBar}>
              <TouchableOpacity onPress={() => setVersePickerOpen(true)} style={styles.composeQuickBtn}>
                <BookOpen size={18} color={colors.primary} />
                <Text style={styles.composeQuickText}>
                  {attachedVerse ? 'Changer de verset' : 'Joindre un verset biblique'}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.composeFoot}>
              <TouchableOpacity
                onPress={handlePublishPost}
                disabled={!newPostText.trim()}
                style={[styles.composeSubmitBtn, !newPostText.trim() && { backgroundColor: '#CBD5E1' }]}
              >
                <Text style={styles.composeSubmitText}>Publier</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 4. MODAL SÉLECTION DE VERSET BIBLIQUE À JOINDRE */}
      <Modal visible={versePickerOpen} animationType="slide" transparent onRequestClose={() => setVersePickerOpen(false)}>
        <View style={styles.composeModalOverlay}>
          <View style={[styles.composeModalBox, { maxHeight: '80%' }]}>
            <View style={styles.composeModalHead}>
              <Text style={styles.composeModalTitle}>Joindre une promesse de foi</Text>
              <TouchableOpacity onPress={() => setVersePickerOpen(false)} style={styles.composeCloseBtn}>
                <X size={20} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ marginTop: spacing.md }}>
              {POPULAR_VERSES.map((item) => (
                <TouchableOpacity
                  key={item.ref}
                  onPress={() => {
                    setAttachedVerse(item);
                    setVersePickerOpen(false);
                    setPostModalOpen(true);
                  }}
                  style={styles.versePickRow}
                >
                  <View style={styles.versePickBadge}>
                    <Text style={styles.versePickRef}>{item.ref}</Text>
                  </View>
                  <Text style={styles.versePickText} numberOfLines={2}>
                    « {item.verse} »
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* 5. FEUILLE DE COMMENTAIRES INTERACTIVE */}
      <Modal visible={commentModalOpen} animationType="slide" transparent onRequestClose={() => setCommentModalOpen(false)}>
        <View style={styles.composeModalOverlay}>
          <View style={[styles.composeModalBox, { maxHeight: '85%' }]}>
            <View style={styles.composeModalHead}>
              <View style={{ flex: 1 }}>
                <Text style={styles.composeModalTitle}>Commentaires</Text>
                {activeCommentPost ? (
                  <Text style={styles.commentModalSub} numberOfLines={1}>
                    {activeCommentPost.title}
                  </Text>
                ) : null}
              </View>
              <TouchableOpacity onPress={() => setCommentModalOpen(false)} style={styles.composeCloseBtn}>
                <X size={20} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.commentsList}>
              {activeCommentPost && (commentsByPost[activeCommentPost.id]?.length ?? 0) === 0 ? (
                <View style={styles.emptyCommentsBox}>
                  <MessageCircle size={32} color={colors.textSecondary} />
                  <Text style={styles.emptyCommentsText}>Soyez le premier à commenter cette publication.</Text>
                </View>
              ) : null}

              {activeCommentPost &&
                commentsByPost[activeCommentPost.id]?.map((c) => (
                  <View key={c.id} style={styles.commentBubbleRow}>
                    <View style={styles.commentAvatarWrap}>
                      <Text style={styles.commentAvatarText}>{c.author[0]}</Text>
                    </View>
                    <View style={styles.commentBubble}>
                      <Text style={styles.commentAuthor}>{c.author}</Text>
                      <Text style={styles.commentText}>{c.text}</Text>
                      <Text style={styles.commentTime}>{c.time}</Text>
                    </View>
                  </View>
                ))}
            </ScrollView>

            <View style={styles.commentInputRow}>
              <TextInput
                style={styles.commentTextInput}
                placeholder="Écrire un commentaire d'édification…"
                placeholderTextColor={colors.textSecondary}
                value={newCommentInput}
                onChangeText={setNewCommentInput}
              />
              <TouchableOpacity
                onPress={submitComment}
                disabled={!newCommentInput.trim()}
                style={[styles.commentSendBtn, !newCommentInput.trim() && { opacity: 0.5 }]}
              >
                <Send size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 6. VISIONNEUSE PLEIN ÉCRAN DES STORIES */}
      <StoryViewer
        visible={viewerVisible}
        slides={storySlides}
        startIndex={activeStoryIndex}
        onClose={() => setViewerVisible(false)}
      />

      {/* 7. TIROIR LATÉRAL & ACTIONS */}
      <MainMenuDrawer
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        unreadCount={unreadCount}
        onOpenCreate={() => {
          setMenuOpen(false);
          setTimeout(() => setCreateOpen(true), 320);
        }}
      />
      <CreateActionSheet visible={createOpen} onClose={() => setCreateOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F0F2F5', // Fond gris doux Facebook
  },
  // Barre de recherche déroulante
  searchBarBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    marginHorizontal: spacing.md,
    marginTop: 6,
    marginBottom: 4,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  searchBarInput: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.textPrimary,
    paddingVertical: 2,
  },
  searchCancelText: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: colors.primary,
  },
  searchResultsInfo: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 6,
  },
  searchResultsText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.textSecondary,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: spacing.sm,
  },
  emptyTitle: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.textPrimary,
  },
  emptySubtitle: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  // Modal de composition
  composeModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  composeModalBox: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    minHeight: '75%',
  },
  composeModalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  composeModalTitle: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 18,
    color: colors.midnight,
  },
  commentModalSub: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  composeCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  composeUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  composeAvatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composeAvatarText: {
    color: '#FFFFFF',
    fontFamily: fonts.bold,
    fontSize: 18,
  },
  composeUserName: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.textPrimary,
  },
  composePrivacyTag: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  attachedVerseBox: {
    backgroundColor: '#EFF6FF',
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
    padding: spacing.md,
    borderRadius: 8,
    marginTop: spacing.md,
  },
  attachedVerseTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  attachedVerseRef: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.primary,
  },
  attachedVerseText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.midnight,
    fontStyle: 'italic',
  },
  composeInput: {
    fontFamily: fonts.regular,
    fontSize: 17,
    color: colors.textPrimary,
    lineHeight: 24,
    marginTop: spacing.lg,
    flex: 1,
    textAlignVertical: 'top',
  },
  composeQuickBar: {
    paddingVertical: spacing.sm,
  },
  composeQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  composeQuickText: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: colors.primary,
  },
  composeFoot: {
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  composeSubmitBtn: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composeSubmitText: {
    color: '#FFFFFF',
    fontFamily: fonts.bold,
    fontSize: 16,
  },
  // Sélection de versets
  versePickRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  versePickBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 4,
  },
  versePickRef: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.primary,
  },
  versePickText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textPrimary,
  },
  // Feuille de commentaires
  commentsList: {
    flex: 1,
    marginTop: spacing.md,
  },
  emptyCommentsBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 8,
  },
  emptyCommentsText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  commentBubbleRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  commentAvatarWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentAvatarText: {
    color: '#FFFFFF',
    fontFamily: fonts.bold,
    fontSize: 14,
  },
  commentBubble: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    padding: 10,
  },
  commentAuthor: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  commentText: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.textPrimary,
    lineHeight: 20,
  },
  commentTime: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 4,
  },
  commentInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  commentTextInput: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.textPrimary,
  },
  commentSendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Styles Responsive Web / Desktop / Tablet
  mainBody: {
    flex: 1,
  },
  mainBodyWide: {
    flexDirection: 'row',
    maxWidth: 1240,
    width: '100%',
    alignSelf: 'center',
    justifyContent: 'center',
    gap: 20,
    paddingHorizontal: 16,
  },
  desktopLeftCol: {
    width: 280,
    paddingTop: 16,
  },
  centerFeedCol: {
    flex: 1,
    width: '100%',
  },
  centerFeedColWide: {
    maxWidth: 660,
  },
  desktopRightCol: {
    width: 320,
    paddingTop: 16,
  },
  desktopCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 2,
  },
  churchBadgeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  churchBadgeTitle: {
    fontFamily: fonts.heading,
    fontSize: 15,
    color: '#14213D',
  },
  churchBadgeCity: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 12,
  },
  memberAvatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarText: {
    color: '#FFFFFF',
    fontFamily: fonts.bold,
    fontSize: 16,
  },
  memberNameText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: '#1E293B',
  },
  memberRoleText: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.primary,
    marginTop: 1,
  },
  desktopSectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 15,
    color: '#14213D',
    marginBottom: 12,
  },
  desktopMenuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderRadius: 8,
  },
  desktopMenuLabel: {
    fontFamily: fonts.semiBold,
    fontSize: 13.5,
    color: '#334155',
  },
  verseCardDesktop: {
    backgroundColor: '#14213D',
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#D4A84F',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 10,
    elevation: 3,
  },
  verseBadgeDesktop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginBottom: 10,
  },
  verseBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: '#92400E',
  },
  verseQuoteDesktop: {
    fontFamily: fonts.semiBold,
    fontStyle: 'italic',
    fontSize: 14,
    lineHeight: 22,
    color: '#F8FAFC',
    marginBottom: 8,
  },
  verseRefDesktop: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: '#D4A84F',
    marginBottom: 12,
  },
  verseShareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#D4A84F',
    paddingVertical: 7,
    borderRadius: 20,
  },
  verseShareText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: '#14213D',
  },
  serviceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  serviceDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  serviceName: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: '#1E293B',
  },
  serviceTime: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  announcementMiniRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  announcementDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
    marginTop: 5,
  },
  announcementMiniTitle: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: '#1E293B',
  },
  announcementMiniBody: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: '#64748B',
    lineHeight: 16,
    marginTop: 2,
  },
  announcementMiniEmpty: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: '#94A3B8',
    fontStyle: 'italic',
    paddingVertical: 8,
  },
});
