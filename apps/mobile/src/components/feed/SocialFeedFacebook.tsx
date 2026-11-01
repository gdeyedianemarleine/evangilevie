// ====================================================================
// ÉVANGILE CONNECT — COMPOSANTS STYLE RÉSEAU SOCIAL (STYLE FACEBOOK)
// Header avec recherche + Messenger, boîte "Exprimez-vous / Quoi de neuf",
// Stories rectangulaires avec fond photo, cartes de publications riches
// avec réactions (Like, Commenter, Partager, Prière), et onglets de fil.
// ====================================================================

import React from 'react';
import {
  Image,
  ImageSourcePropType,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import {
  Heart,
  MessageCircle,
  Share2,
  Sparkles,
  Image as ImageIcon,
  Video,
  Settings2,
  Bookmark,
  CheckCircle2,
  BookOpen,
  Calendar,
  Radio,
  Search,
  Send,
  Menu,
  Bell,
} from '../icons';
import { BrandLogo } from '../visuals/BrandLogo';
import { PressableScale } from '../motion/PressableScale';
import { GradientAvatar, GradientFill } from '../visuals/Gradient';
import { colors, fonts, spacing, typography, borderRadius } from '../../lib/theme';
import { BRAND_IMAGES } from '../../lib/brandImages';

// --------------------------------------------------------------------
// 1. BARRE SUPÉRIEURE STYLE SOCIAL (Logo, Recherche, Messages/Notifications)
// --------------------------------------------------------------------
export interface FacebookHeaderProps {
  /** Conservé pour compatibilité : la messagerie est accessible depuis le menu ☰. */
  unreadMessages?: number;
  unreadNotifications?: number;
  /** Icône secondaire (loupe) à droite, avant la cloche. */
  onSearchPress?: () => void;
  /** Conservé pour compatibilité : non affiché dans l'en-tête (place réservée au logo centré). */
  onMessagesPress?: () => void;
  onNotificationsPress?: () => void;
  onMenuPress?: () => void;
  topInset?: number;
}

/**
 * En-tête de l'accueil conforme à la maquette : fond bleu nuit, ☰ à gauche,
 * logo « Évangile Connect » centré, cloche avec pastille rouge à droite.
 * Les zones gauche et droite ont la même largeur pour garder le logo centré ;
 * le logo ne grossit pas avec l'échelle de police système (aucun texte coupé).
 */
export const FacebookHeader: React.FC<FacebookHeaderProps> = ({
  unreadNotifications = 0,
  onSearchPress,
  onNotificationsPress,
  onMenuPress,
  topInset = 0,
}) => {
  const sideCount = Math.max(1, (onSearchPress ? 1 : 0) + (onNotificationsPress ? 1 : 0));
  const sideWidth = sideCount * 44 + (sideCount - 1) * 4;
  return (
    <View style={[styles.navHeader, { paddingTop: topInset + 6 }]}>
      <View style={styles.navRow}>
        <View style={[styles.navSide, { width: sideWidth }]}>
          {onMenuPress ? (
            <PressableScale
              scaleTo={0.9}
              onPress={onMenuPress}
              style={styles.navIconBtn}
              accessibilityRole="button"
              accessibilityLabel="Ouvrir le menu"
            >
              <Menu size={24} color="#FFFFFF" />
            </PressableScale>
          ) : null}
        </View>

        <View style={styles.navBrand} accessible accessibilityRole="header" accessibilityLabel="Évangile Connect">
          <BrandLogo size={34} />
          <View style={styles.navBrandText}>
            <Text style={styles.navBrandLine1} numberOfLines={1} maxFontSizeMultiplier={1}>
              Évangile
            </Text>
            <Text style={styles.navBrandLine2} numberOfLines={1} maxFontSizeMultiplier={1}>
              Connect
            </Text>
          </View>
        </View>

        <View style={[styles.navSide, styles.navSideRight, { width: sideWidth }]}>
          {onSearchPress ? (
            <PressableScale
              scaleTo={0.9}
              onPress={onSearchPress}
              style={styles.navIconBtn}
              accessibilityRole="button"
              accessibilityLabel="Rechercher dans le fil"
            >
              <Search size={21} color="#FFFFFF" />
            </PressableScale>
          ) : null}
          {onNotificationsPress ? (
            <PressableScale
              scaleTo={0.9}
              onPress={onNotificationsPress}
              style={styles.navIconBtn}
              accessibilityRole="button"
              accessibilityLabel={
                unreadNotifications > 0 ? `Notifications, ${unreadNotifications} non lues` : 'Notifications'
              }
            >
              <Bell size={23} color="#FFFFFF" />
              {unreadNotifications > 0 ? (
                <View style={styles.navBadge}>
                  <Text style={styles.navBadgeText} maxFontSizeMultiplier={1}>
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </Text>
                </View>
              ) : null}
            </PressableScale>
          ) : null}
        </View>
      </View>
    </View>
  );
};

// --------------------------------------------------------------------
// 2. BOÎTE « EXPRIMEZ-VOUS / PARTAGER UN TÉMOIGNAGE »
// --------------------------------------------------------------------
export interface CreatePostCardProps {
  avatarUri?: string;
  userName?: string;
  value?: string;
  onChangeText?: (text: string) => void;
  onSubmitPost?: () => void;
  onPressPrompt: () => void;
  onPressLive?: () => void;
  onPressPhoto?: () => void;
  onPressVerse?: () => void;
}

export const CreatePostCard: React.FC<CreatePostCardProps> = ({
  avatarUri,
  userName = 'Membre',
  value = '',
  onChangeText,
  onSubmitPost,
  onPressPrompt,
  onPressLive,
  onPressPhoto,
  onPressVerse,
}) => {
  const hasContent = Boolean(value && value.trim().length > 0);

  return (
    <View style={styles.createCard}>
      <View style={styles.createTopRow}>
        {avatarUri ? (
          <Image source={{ uri: avatarUri }} style={styles.createAvatar} />
        ) : (
          <Image source={BRAND_IMAGES.memberAvatar} style={styles.createAvatar} />
        )}
        <View style={styles.createInputWrapper}>
          <TextInput
            placeholder="Partagez un témoignage…"
            placeholderTextColor={colors.textSecondary}
            numberOfLines={1}
            multiline={false}
            maxFontSizeMultiplier={1.2}
            value={value}
            onChangeText={onChangeText}
            style={styles.createActualInput}
            returnKeyType="send"
            onSubmitEditing={onSubmitPost}
          />
          {hasContent ? (
            <TouchableOpacity
              onPress={onSubmitPost}
              style={styles.inlinePublishBtn}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Publier le message"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Send size={15} color="#FFFFFF" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={onPressPrompt}
              style={styles.expandBtn}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Ouvrir l'éditeur complet"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Sparkles size={16} color={colors.primary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={styles.createDivider} />

      <View style={styles.createActionsRow}>
        <PressableScale scaleTo={0.94} onPress={onPressLive} style={styles.createActionBtn}>
          <Radio size={18} color="#E11D48" />
          <Text style={styles.createActionText}>Direct</Text>
        </PressableScale>

        <View style={styles.createActionSep} />

        <PressableScale scaleTo={0.94} onPress={onPressPhoto} style={styles.createActionBtn}>
          <ImageIcon size={18} color="#16A34A" />
          <Text style={styles.createActionText}>Photo/Média</Text>
        </PressableScale>

        <View style={styles.createActionSep} />

        <PressableScale scaleTo={0.94} onPress={onPressVerse} style={styles.createActionBtn}>
          <BookOpen size={18} color="#2563EB" />
          <Text style={styles.createActionText}>Verset</Text>
        </PressableScale>
      </View>
    </View>
  );
};

// --------------------------------------------------------------------
// 3. CARTES STORIES RECTANGULAIRES VERTICALES (STYLE FACEBOOK)
// --------------------------------------------------------------------
export interface SocialStory {
  id: string;
  title: string;
  authorName: string;
  avatarUri?: string;
  imageSource: ImageSourcePropType;
  isAddStory?: boolean;
  isLive?: boolean;
  onPress: () => void;
}

export const SocialStoriesRail: React.FC<{
  stories: SocialStory[];
  style?: StyleProp<ViewStyle>;
}> = ({ stories, style }) => {
  return (
    <View style={[styles.storiesContainer, style]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.storiesContent}
      >
        {stories.map((story) => (
          <PressableScale
            key={story.id}
            onPress={story.onPress}
            scaleTo={0.96}
            style={styles.storyCard}
            accessibilityRole="button"
            accessibilityLabel={`Story de ${story.authorName} : ${story.title}`}
          >
            <Image source={story.imageSource} style={styles.storyBgImage} resizeMode="cover" />

            {/* Voile sombre pour lisibilité du titre en bas */}
            <View style={styles.storyOverlay} />

            {/* Badge Direct ou Avatar en haut à gauche */}
            <View style={styles.storyHeader}>
              {story.isAddStory ? (
                <View style={styles.storyAddCircle}>
                  <Text style={styles.storyAddPlus}>+</Text>
                </View>
              ) : (
                <View style={[styles.storyAvatarBorder, story.isLive && styles.storyAvatarBorderLive]}>
                  {story.avatarUri ? (
                    <Image source={{ uri: story.avatarUri }} style={styles.storyAvatar} />
                  ) : (
                    <GradientAvatar name={story.authorName} size={34} />
                  )}
                </View>
              )}

              {story.isLive ? (
                <View style={styles.storyLiveTag}>
                  <Text style={styles.storyLiveText}>DIRECT</Text>
                </View>
              ) : null}
            </View>

            {/* Titre / Nom de l'auteur en bas */}
            <Text style={styles.storyAuthorName} numberOfLines={2}>
              {story.isAddStory ? 'Créer une story' : story.authorName}
            </Text>
          </PressableScale>
        ))}
      </ScrollView>
    </View>
  );
};

// --------------------------------------------------------------------
// 4. PUBLICATION DU FIL SOCIAL (CARD STYLE FACEBOOK)
// --------------------------------------------------------------------
export interface SocialFeedPostProps {
  id: string;
  churchName: string;
  authorName?: string;
  avatarUri?: string;
  publishedAgo: string;
  badgeLabel?: string;
  badgeTone?: 'primary' | 'gold' | 'midnight';
  contentTitle?: string;
  contentText?: string;
  verseHighlight?: { verse: string; ref: string };
  imageSource?: ImageSourcePropType;
  likesCount?: number;
  commentsCount?: number;
  sharesCount?: number;
  isLiked?: boolean;
  isPrayed?: boolean;
  onLikePress?: () => void;
  onCommentPress?: () => void;
  onSharePress?: () => void;
  onMorePress?: () => void;
  onHeaderPress?: () => void;
}

export const SocialFeedCard: React.FC<SocialFeedPostProps> = ({
  churchName,
  authorName,
  avatarUri,
  publishedAgo,
  badgeLabel,
  badgeTone = 'primary',
  contentTitle,
  contentText,
  verseHighlight,
  imageSource,
  likesCount = 0,
  commentsCount = 0,
  sharesCount = 0,
  isLiked = false,
  isPrayed = false,
  onLikePress,
  onCommentPress,
  onSharePress,
  onMorePress,
  onHeaderPress,
}) => {
  return (
    <View style={styles.postCard}>
      {/* En-tête de la publication */}
      <View style={styles.postHeader}>
        <TouchableOpacity
          onPress={onHeaderPress}
          style={styles.postAuthorBlock}
          activeOpacity={0.8}
        >
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.postAvatar} />
          ) : (
            <Image source={BRAND_IMAGES.churchThumb} style={styles.postAvatar} />
          )}
          <View style={styles.postAuthorInfo}>
            <View style={styles.postAuthorRow}>
              <Text style={styles.postAuthorName} numberOfLines={1}>
                {churchName}
              </Text>
              <CheckCircle2 size={14} color={colors.primary} />
            </View>
            <Text style={styles.postMeta}>
              {authorName ? `${authorName} · ` : ''}
              {publishedAgo} · 🌐 Public
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity onPress={onMorePress} style={styles.postMoreBtn} accessibilityLabel="Options">
          <Settings2 size={18} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Titre & Texte */}
      {contentTitle ? <Text style={styles.postTitle}>{contentTitle}</Text> : null}
      {contentText ? <Text style={styles.postBody}>{contentText}</Text> : null}

      {/* Encadré spécial Verset biblique si présent */}
      {verseHighlight ? (
        <View style={styles.postVerseBox}>
          <View style={styles.postVerseIconWrap}>
            <BookOpen size={20} color={colors.goldDark} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.postVerseText}>« {verseHighlight.verse} »</Text>
            <Text style={styles.postVerseRef}>{verseHighlight.ref}</Text>
          </View>
        </View>
      ) : null}

      {/* Image / Média HD de la publication */}
      {imageSource ? (
        <View style={styles.postImageContainer}>
          <Image source={imageSource} style={styles.postImage} resizeMode="cover" />
        </View>
      ) : null}

      {/* Compteurs de réactions */}
      <View style={styles.postStatsRow}>
        <View style={styles.postStatsLikes}>
          <View style={styles.likeIconCircle}>
            <Heart size={11} color="#FFFFFF" fill="#FFFFFF" />
          </View>
          <View style={[styles.likeIconCircle, { backgroundColor: colors.gold, marginLeft: -4 }]}>
            <Sparkles size={11} color="#FFFFFF" />
          </View>
          <Text style={styles.postStatsText}>{likesCount > 0 ? `${likesCount} réactions` : 'Soyez le premier à bénir'}</Text>
        </View>

        <View style={styles.postStatsRight}>
          {commentsCount > 0 ? (
            <Text style={styles.postStatsText}>{commentsCount} commentaires</Text>
          ) : null}
          {sharesCount > 0 ? (
            <Text style={styles.postStatsText}> · {sharesCount} partages</Text>
          ) : null}
        </View>
      </View>

      <View style={styles.postDivider} />

      {/* Barre d'action : J'aime (Amen / Bénir), Commenter, Partager */}
      <View style={styles.postActionsBar}>
        <TouchableOpacity
          onPress={onLikePress}
          style={styles.postActionBtn}
          activeOpacity={0.7}
        >
          <Heart
            size={19}
            color={isLiked ? '#E11D48' : colors.textSecondary}
            fill={isLiked ? '#E11D48' : 'none'}
          />
          <Text style={[styles.postActionLabel, isLiked && { color: '#E11D48', fontWeight: '700' }]}>
            {isLiked ? 'Béni' : 'Bénir'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onCommentPress}
          style={styles.postActionBtn}
          activeOpacity={0.7}
        >
          <MessageCircle size={19} color={colors.textSecondary} />
          <Text style={styles.postActionLabel}>Commenter</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onSharePress}
          style={styles.postActionBtn}
          activeOpacity={0.7}
        >
          <Share2 size={19} color={colors.textSecondary} />
          <Text style={styles.postActionLabel}>Partager</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

// --------------------------------------------------------------------
// FEUILLE DE STYLES OFFICIELLE
// --------------------------------------------------------------------
const styles = StyleSheet.create({
  // En-tête bleu nuit (maquette)
  navHeader: {
    backgroundColor: colors.midnight,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
  },
  navSide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  navSideRight: {
    justifyContent: 'flex-end',
  },
  navIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBrand: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minWidth: 0,
  },
  navBrandText: {
    flexShrink: 1,
  },
  navBrandLine1: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 19,
    lineHeight: 21,
    color: '#FFFFFF',
  },
  navBrandLine2: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 19,
    lineHeight: 21,
    color: colors.gold,
  },
  navBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: '#E11D48',
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.midnight,
  },
  navBadgeText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontFamily: fonts.bold,
  },

  // En-tête Facebook
  fbHeader: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  fbHeaderInner: {
    width: '100%',
    maxWidth: 1240,
    alignSelf: 'center',
  },
  fbHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fbHeaderBrand: {
    flex: 1,
    minWidth: 0,
    marginRight: spacing.sm,
  },
  fbBrandTitle: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 19,
    color: colors.primary,
    letterSpacing: -0.5,
  },
  fbBrandSub: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: -2,
  },
  fbHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  fbIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fbBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: '#E11D48',
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  fbBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontFamily: fonts.bold,
  },

  // Boîte "Exprimez-vous"
  createCard: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
    borderBottomWidth: 8,
    borderBottomColor: '#F0F2F5',
  },
  createTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  createAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#E2E8F0',
  },
  createInputWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F0F2F5',
    paddingLeft: spacing.md,
    paddingRight: 6,
    borderWidth: 1,
    borderColor: '#E4E6EB',
  },
  createActualInput: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 14.5,
    color: colors.textPrimary,
    paddingVertical: 0,
    height: '100%',
  },
  inlinePublishBtn: {
    backgroundColor: colors.primary,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createInputFake: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F0F2F5',
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E4E6EB',
  },
  createInputPlaceholder: {
    fontFamily: fonts.regular,
    fontSize: 14.5,
    color: colors.textSecondary,
  },
  createDivider: {
    height: 1,
    backgroundColor: '#E5E7EB',
    marginTop: spacing.md,
  },
  createActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: spacing.xs,
  },
  createActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  createActionText: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: colors.textPrimary,
  },
  createActionSep: {
    width: 1,
    height: 18,
    backgroundColor: '#E5E7EB',
  },

  // Stories Rail
  storiesContainer: {
    backgroundColor: colors.surface,
    paddingVertical: spacing.md,
    borderBottomWidth: 8,
    borderBottomColor: '#F0F2F5',
  },
  storiesContent: {
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  storyCard: {
    width: 108,
    height: 184,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    justifyContent: 'space-between',
    padding: spacing.sm,
  },
  storyBgImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  storyOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
  },
  storyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  storyAvatarBorder: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  storyAvatarBorderLive: {
    borderColor: '#E11D48',
  },
  storyAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  storyAddCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  storyAddPlus: {
    color: '#FFFFFF',
    fontSize: 22,
    lineHeight: 24,
    fontFamily: fonts.bold,
  },
  storyLiveTag: {
    backgroundColor: '#E11D48',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  storyLiveText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontFamily: fonts.extraBold,
    letterSpacing: 0.5,
  },
  storyAuthorName: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: '#FFFFFF',
    lineHeight: 16,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },

  // Carte de Publication Social Feed
  postCard: {
    backgroundColor: colors.surface,
    paddingVertical: spacing.md,
    borderBottomWidth: 8,
    borderBottomColor: '#F0F2F5',
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  postAuthorBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  postAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E2E8F0',
  },
  postAuthorInfo: {
    flex: 1,
  },
  postAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  postAuthorName: {
    fontFamily: fonts.bold,
    fontSize: 15.5,
    color: colors.textPrimary,
  },
  postMeta: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  postMoreBtn: {
    padding: spacing.xs,
  },
  postTitle: {
    fontFamily: fonts.extraBold,
    fontSize: 16,
    color: colors.midnight,
    paddingHorizontal: spacing.md,
    marginBottom: 4,
  },
  postBody: {
    fontFamily: fonts.regular,
    fontSize: 14.5,
    lineHeight: 21,
    color: colors.textPrimary,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  postVerseBox: {
    flexDirection: 'row',
    backgroundColor: '#FDF4E3',
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: 12,
    borderLeftWidth: 4,
    borderLeftColor: colors.gold,
    gap: spacing.md,
  },
  postVerseIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  postVerseText: {
    fontFamily: fonts.semiBold,
    fontStyle: 'italic',
    fontSize: 14,
    color: colors.textPrimary,
    lineHeight: 20,
  },
  postVerseRef: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.goldDark,
    marginTop: 4,
  },
  postImageContainer: {
    width: '100%',
    height: 260,
    backgroundColor: '#E2E8F0',
    marginTop: spacing.xs,
  },
  postImage: {
    width: '100%',
    height: '100%',
  },
  postStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm + 2,
    paddingBottom: spacing.xs,
  },
  postStatsLikes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  likeIconCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#E11D48',
    alignItems: 'center',
    justifyContent: 'center',
  },
  postStatsRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  postStatsText: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    color: colors.textSecondary,
  },
  postDivider: {
    height: 1,
    backgroundColor: '#E5E7EB',
    marginHorizontal: spacing.md,
    marginTop: spacing.xs,
  },
  postActionsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: 4,
    paddingHorizontal: spacing.xs,
  },
  postActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  postActionLabel: {
    fontFamily: fonts.semiBold,
    fontSize: 13.5,
    color: colors.textSecondary,
  },
});
