import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
// Modale par portail : le <Modal> natif reste à 0 × 0 sur Android (RN 0.76).
import { AppModal as Modal } from '../../components/ui/AppModal';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Globe2,
  Info,
  Mail,
  MapPin,
  Megaphone,
  Phone,
  Plus,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from '../../components/icons';
import { useChurch } from '../../hooks/useChurch';
import { useAuth } from '../../hooks/useAuth';
import { colors, radius, shadows, spacing } from '../../lib/moduleTheme';
import { ChurchIdentityBanner } from '../../components/visuals/ChurchIdentityBanner';
import {
  ChurchAnnouncement,
  createChurchAnnouncement,
  deleteChurchAnnouncement,
  getChurchAnnouncements,
  toggleAnnouncementPin,
} from '../../lib/communityModules';
import { createAnnouncementSchema } from '../../lib/schemas';
import { usePermissions } from '../../hooks/usePermissions';
import { RequirePermission } from '../../components/layout/RequirePermission';
import { getEvangelismGroups } from '../../lib/supabaseData';
import { Lock } from '../../components/icons';

type AudienceFilter = 'all' | 'pinned' | 'church' | 'group' | 'campaign';

function AnnouncementsAndChurchProfileScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { activeChurch: church, activeRole } = useChurch();
  const { user } = useAuth();

  const churchId = church?.id ?? '';
  const { can, ensure } = usePermissions();
  // Publication : toute l'église (admin / pasteur) ou une équipe que l'on dirige (responsable).
  const canPublishAll = can('announcements.publish');
  const canPublishGroup = can('announcements.publish_group');
  const canPublishAny = canPublishAll || canPublishGroup;

  const [activeTab, setActiveTab] = useState<'announcements' | 'profile'>('announcements');
  const [audienceFilter, setAudienceFilter] = useState<AudienceFilter>('all');
  const [searchText, setSearchText] = useState('');
  const [selectedAnnouncement, setSelectedAnnouncement] =
    useState<ChurchAnnouncement | null>(null);

  // Modal de création d'annonce (admin/leader)
  const [createVisible, setCreateVisible] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<'church' | 'group' | 'campaign'>('church');
  const [groupId, setGroupId] = useState<string | null>(null);
  const [kind, setKind] = useState<'message' | 'teaching' | 'preaching' | 'exhortation' | 'event'>('message');
  const [visibility, setVisibility] = useState<'church' | 'public'>('church');
  const canPublishPublic = can('announcements.publish_public');
  const canModerate = can('announcements.moderate');
  // Épingler / supprimer : modération (admin) ou auteur de l'annonce (RLS ec_announcements_update/delete).
  const canEditAnnouncement = (item?: ChurchAnnouncement | null) =>
    Boolean(item && (canModerate || (user?.id && item.created_by === user.id)));
  const [isPinned, setIsPinned] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    data: announcements = [],
    isLoading,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['church-announcements', churchId],
    queryFn: () => getChurchAnnouncements(churchId),
    enabled: Boolean(churchId),
  });

  // Équipes publiables : toutes (admin) ou celles que l'on dirige (responsable).
  const groupsQuery = useQuery({
    queryKey: ['groups', churchId, 'announce-targets'],
    queryFn: () => getEvangelismGroups(churchId),
    enabled: Boolean(churchId) && createVisible && canPublishAny,
  });
  const publishableGroups = useMemo(
    () => (groupsQuery.data ?? []).filter((g) => g.is_active !== false && (canPublishAll || g.leader_id === user?.id)),
    [groupsQuery.data, canPublishAll, user?.id],
  );
  const effectiveAudience: 'church' | 'group' = canPublishAll && audience === 'church' ? 'church' : 'group';

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!churchId || !user?.id) throw new Error('Session église requise.');
      // Défense en profondeur : la RLS reste l'autorité.
      ensure(effectiveAudience === 'church' ? 'announcements.publish' : 'announcements.publish_group');
      if (effectiveAudience === 'group' && !groupId) throw new Error('Choisissez l’équipe destinataire.');
      if (visibility === 'public' && !canPublishPublic) {
        throw new Error('Seuls les administrateurs et pasteurs peuvent publier sur le fil public.');
      }
      const parsed = createAnnouncementSchema.safeParse({
        title: title.trim(),
        body: body.trim(),
        audience: visibility === 'public' ? 'church' : effectiveAudience,
        kind,
        visibility,
        is_pinned: isPinned,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? 'Champs invalides.');
      }
      return createChurchAnnouncement({
        churchId,
        userId: user.id,
        title: parsed.data.title,
        body: parsed.data.body,
        kind: (parsed.data.kind === 'preaching' ? 'teaching' : parsed.data.kind) as any,
        visibility: parsed.data.visibility,
        audience: parsed.data.audience,
        groupId: parsed.data.audience === 'group' ? groupId : null,
        isPinned: parsed.data.is_pinned,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['church-announcements', churchId] });
      setTitle('');
      setBody('');
      setKind('message');
      setVisibility('church');
      setAudience('church');
      setGroupId(null);
      setIsPinned(false);
      setFormError(null);
      setCreateVisible(false);
    },
    onError: (err: any) => {
      setFormError(err?.message ?? "Impossible de publier l'annonce.");
    },
  });

  const pinMutation = useMutation({
    mutationFn: ({ id, nextPinned }: { id: string; nextPinned: boolean }) =>
      toggleAnnouncementPin(id, nextPinned),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['church-announcements', churchId] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteChurchAnnouncement(id),
    onSuccess: () => {
      setSelectedAnnouncement(null);
      queryClient.invalidateQueries({ queryKey: ['church-announcements', churchId] });
    },
  });

  const filteredAnnouncements = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return announcements.filter((item) => {
      if (audienceFilter === 'pinned' && !item.is_pinned) return false;
      if (
        audienceFilter !== 'all' &&
        audienceFilter !== 'pinned' &&
        item.audience !== audienceFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) || item.body.toLowerCase().includes(q)
      );
    });
  }, [announcements, audienceFilter, searchText]);

  const handleShareAnnouncement = async (item: ChurchAnnouncement) => {
    try {
      await Share.share({
        title: item.title,
        message: `📣 ${item.title} (${church?.name ?? 'Évangile Connect'})\n\n${item.body}`,
      });
    } catch {
      // ignore
    }
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* En-tête de navigation */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <ArrowLeft size={20} color={colors.textPrimary} />
        </Pressable>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {activeTab === 'announcements' ? 'Actualités & Annonces' : "Profil de l'église"}
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {church?.name ?? 'Communauté locale'}
          </Text>
        </View>
        {canPublishAny && activeTab === 'announcements' ? (
          <Pressable
            onPress={() => {
              setFormError(null);
              setCreateVisible(true);
            }}
            style={styles.addBtn}
            accessibilityRole="button"
            accessibilityLabel="Publier une annonce"
          >
            <Plus size={18} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Publier</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Sélecteur Écran 12 (Profil Église) / Écran 13 (Annonces) */}
      <View style={styles.tabSwitchRow}>
        <Pressable
          onPress={() => setActiveTab('announcements')}
          style={[
            styles.tabSwitchBtn,
            activeTab === 'announcements' && styles.tabSwitchBtnActive,
          ]}
        >
          <Megaphone
            size={16}
            color={activeTab === 'announcements' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabSwitchText,
              activeTab === 'announcements' && styles.tabSwitchTextActive,
            ]}
          >
            Annonces ({announcements.length})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setActiveTab('profile')}
          style={[
            styles.tabSwitchBtn,
            activeTab === 'profile' && styles.tabSwitchBtnActive,
          ]}
        >
          <Building2
            size={16}
            color={activeTab === 'profile' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabSwitchText,
              activeTab === 'profile' && styles.tabSwitchTextActive,
            ]}
          >
            Profil de l&apos;église
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor={colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Bannière d'identité visuelle de l'église */}
        {church ? (
          <View style={styles.bannerWrap}>
            <ChurchIdentityBanner
              church={church}
              compact={activeTab === 'announcements'}
            />
          </View>
        ) : null}

        {activeTab === 'announcements' ? (
          <>
            {/* Barre de recherche et filtres (Écran 13) */}
            <View style={styles.searchBox}>
              <TextInput
                value={searchText}
                onChangeText={setSearchText}
                placeholder="Rechercher une annonce officielle..."
                placeholderTextColor={colors.textMuted}
                style={styles.searchInput}
              />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              {(
                [
                  { key: 'all', label: 'Toutes' },
                  { key: 'pinned', label: 'Épinglées' },
                  { key: 'church', label: 'Assemblée' },
                  { key: 'group', label: 'Groupes' },
                  { key: 'campaign', label: 'Campagnes' },
                ] as { key: AudienceFilter; label: string }[]
              ).map((chip) => {
                const active = audienceFilter === chip.key;
                return (
                  <Pressable
                    key={chip.key}
                    onPress={() => setAudienceFilter(chip.key)}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        active && styles.filterChipTextActive,
                      ]}
                    >
                      {chip.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Liste des annonces */}
            {filteredAnnouncements.length === 0 && !isLoading ? (
              <View style={styles.emptyCard}>
                <Megaphone size={32} color={colors.primary} />
                <Text style={styles.emptyTitle}>Aucune annonce dans cette vue</Text>
                <Text style={styles.emptySubtitle}>
                  Les informations officielles de l&apos;assemblée apparaîtront ici dès leur publication.
                </Text>
              </View>
            ) : (
              filteredAnnouncements.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => setSelectedAnnouncement(item)}
                  style={[
                    styles.announcementCard,
                    item.is_pinned && styles.announcementCardPinned,
                  ]}
                >
                  <View style={styles.cardTopRow}>
                    <View style={styles.badgeRow}>
                      {item.is_pinned ? (
                        <View style={styles.pinnedBadge}>
                          <Star size={12} color="#92400E" fill="#D4A84F" />
                          <Text style={styles.pinnedBadgeText}>Épinglée</Text>
                        </View>
                      ) : null}
                      <View style={styles.audienceBadge}>
                        <Text style={styles.audienceBadgeText}>
                          {item.audience === 'church'
                            ? 'Toute l’église'
                            : item.audience === 'group'
                            ? 'Groupes & cellules'
                            : 'Campagne & mission'}
                        </Text>
                      </View>
                      <View style={[styles.audienceBadge, item.visibility === 'public' ? { backgroundColor: '#EFF6FF' } : { backgroundColor: '#F1F5F9' }]}>
                        <Text style={[styles.audienceBadgeText, item.visibility === 'public' ? { color: '#1D4ED8' } : { color: '#475569' }]}>
                          {item.visibility === 'public' ? '🌍 Public' : '🔒 Privé'}
                        </Text>
                      </View>
                      {item.kind ? (
                        <View style={[styles.audienceBadge, { backgroundColor: '#FEF3C7' }]}>
                          <Text style={[styles.audienceBadgeText, { color: '#92400E' }]}>
                            {item.kind === 'teaching' ? '📖 Enseignement' : item.kind === 'preaching' ? '🎙️ Prédication' : item.kind === 'event' ? '📅 Événement' : item.kind === 'exhortation' ? '🕊️ Exhortation' : '💬 Message'}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.cardDate}>{formatDate(item.published_at)}</Text>
                  </View>

                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.cardBody} numberOfLines={3}>
                    {item.body}
                  </Text>

                  <View style={styles.cardFooter}>
                    <Text style={styles.readMoreText}>Lire l&apos;annonce complète →</Text>
                    <Pressable
                      onPress={() => handleShareAnnouncement(item)}
                      style={styles.shareIconBtn}
                      accessibilityLabel="Partager cette annonce"
                    >
                      <Share2 size={16} color={colors.primary} />
                    </Pressable>
                  </View>
                </Pressable>
              ))
            )}
          </>
        ) : (
          /* Écran 12 — Profil complet de l'église */
          <View style={styles.profileSection}>
            <View style={styles.infoCard}>
              <Text style={styles.sectionHeading}>Présentation & Vision</Text>
              <Text style={styles.paragraphText}>
                {church?.description ||
                  "Bienvenue au sein de notre assemblée locale. Notre mission est d'annoncer l'Évangile avec amour, d'accompagner chaque personne dans la foi et de vivre la communion fraternelle."}
              </Text>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.sectionHeading}>Horaires habituels des cultes</Text>
              <View style={styles.scheduleItem}>
                <View style={styles.scheduleIcon}>
                  <Calendar size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.scheduleTitle}>Culte dominical d&apos;adoration</Text>
                  <Text style={styles.scheduleTime}>Dimanche • 09h00 – 11h30</Text>
                </View>
              </View>
              <View style={styles.scheduleItem}>
                <View style={styles.scheduleIcon}>
                  <Sparkles size={18} color="#D4A84F" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.scheduleTitle}>Soirée d&apos;enseignement & prière</Text>
                  <Text style={styles.scheduleTime}>Mercredi • 18h30 – 20h00</Text>
                </View>
              </View>
              <View style={styles.scheduleItem}>
                <View style={styles.scheduleIcon}>
                  <Users size={18} color="#0D9488" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.scheduleTitle}>Sorties d&apos;évangélisation & groupes</Text>
                  <Text style={styles.scheduleTime}>Samedi • 15h00 – 17h30</Text>
                </View>
              </View>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.sectionHeading}>Coordonnées & Accueil</Text>
              <View style={styles.contactRow}>
                <MapPin size={18} color={colors.primary} />
                <Text style={styles.contactText}>
                  {[church?.address, church?.city, church?.country]
                    .filter(Boolean)
                    .join(', ') || 'Adresse communiquée auprès du secrétariat'}
                </Text>
              </View>
              {church?.phone ? (
                <View style={styles.contactRow}>
                  <Phone size={18} color={colors.primary} />
                  <Text style={styles.contactText}>{church.phone}</Text>
                </View>
              ) : null}
              {church?.contact_email || church?.email ? (
                <View style={styles.contactRow}>
                  <Mail size={18} color={colors.primary} />
                  <Text style={styles.contactText}>{church.contact_email || church.email}</Text>
                </View>
              ) : null}
              {church?.denomination ? (
                <View style={styles.contactRow}>
                  <Globe2 size={18} color={colors.primary} />
                  <Text style={styles.contactText}>Dénomination : {church.denomination}</Text>
                </View>
              ) : null}
            </View>

            {/* Raccourcis vers les modules de l'église */}
            <View style={styles.quickActionsGrid}>
              <Pressable
                onPress={() => router.push('/(app)/calendar')}
                style={styles.quickActionBtn}
              >
                <Calendar size={20} color={colors.primary} />
                <Text style={styles.quickActionLabel}>Calendrier & Présence</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push('/(app)/pastoral-care')}
                style={styles.quickActionBtn}
              >
                <Bell size={20} color="#D97706" />
                <Text style={styles.quickActionLabel}>Prière & Pastoral</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push('/(app)/resources-giving')}
                style={styles.quickActionBtn}
              >
                <Info size={20} color="#0D9488" />
                <Text style={styles.quickActionLabel}>Ressources & Dons</Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Écran 14 — Modal Détail d'annonce */}
      <Modal
        visible={Boolean(selectedAnnouncement)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedAnnouncement(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            {selectedAnnouncement ? (
              <>
                <View style={styles.modalHeader}>
                  <View style={styles.badgeRow}>
                    {selectedAnnouncement.is_pinned ? (
                      <View style={styles.pinnedBadge}>
                        <Star size={12} color="#92400E" fill="#D4A84F" />
                        <Text style={styles.pinnedBadgeText}>Épinglée</Text>
                      </View>
                    ) : null}
                    <View style={styles.audienceBadge}>
                      <Text style={styles.audienceBadgeText}>
                        {formatDate(selectedAnnouncement.published_at)}
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    onPress={() => setSelectedAnnouncement(null)}
                    style={styles.closeBtn}
                  >
                    <X size={20} color={colors.textPrimary} />
                  </Pressable>
                </View>

                <Text style={styles.modalTitle}>{selectedAnnouncement.title}</Text>
                <ScrollView style={styles.modalBodyScroll}>
                  <Text style={styles.modalBodyText}>{selectedAnnouncement.body}</Text>
                </ScrollView>

                <View style={styles.modalActionsRow}>
                  <Pressable
                    onPress={() => handleShareAnnouncement(selectedAnnouncement)}
                    style={styles.primaryModalBtn}
                  >
                    <Share2 size={18} color="#FFFFFF" />
                    <Text style={styles.primaryModalBtnText}>Partager</Text>
                  </Pressable>

                  {canEditAnnouncement(selectedAnnouncement) ? (
                    <>
                      <Pressable
                        onPress={() => {
                          pinMutation.mutate({
                            id: selectedAnnouncement.id,
                            nextPinned: !selectedAnnouncement.is_pinned,
                          });
                          setSelectedAnnouncement({
                            ...selectedAnnouncement,
                            is_pinned: !selectedAnnouncement.is_pinned,
                          });
                        }}
                        style={styles.secondaryModalBtn}
                      >
                        <Star size={16} color={colors.primary} />
                        <Text style={styles.secondaryModalBtnText}>
                          {selectedAnnouncement.is_pinned ? 'Désépingler' : 'Épingler'}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          Alert.alert(
                            "Supprimer l'annonce",
                            'Confirmez-vous la suppression de cette annonce ?',
                            [
                              { text: 'Annuler', style: 'cancel' },
                              {
                                text: 'Supprimer',
                                style: 'destructive',
                                onPress: () =>
                                  deleteMutation.mutate(selectedAnnouncement.id),
                              },
                            ]
                          );
                        }}
                        style={styles.dangerIconBtn}
                      >
                        <Trash2 size={18} color={colors.danger} />
                      </Pressable>
                    </>
                  ) : null}
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Modal de publication d'une annonce officielle */}
      <Modal
        visible={createVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCreateVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Nouvelle annonce officielle</Text>
              <Pressable
                onPress={() => setCreateVisible(false)}
                style={styles.closeBtn}
              >
                <X size={20} color={colors.textPrimary} />
              </Pressable>
            </View>

            {formError ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{formError}</Text>
              </View>
            ) : null}

            <Text style={styles.inputLabel}>Type de publication *</Text>
            <View style={styles.audiencePickerRow}>
              {[
                { key: 'message', label: '💬 Message' },
                { key: 'teaching', label: '📖 Enseignement' },
                { key: 'preaching', label: '🎙️ Prédication' },
                { key: 'event', label: '📅 Événement' },
              ].map((opt) => (
                <Pressable
                  key={opt.key}
                  onPress={() => setKind(opt.key as any)}
                  style={[
                    styles.audienceOption,
                    kind === opt.key && styles.audienceOptionActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.audienceOptionText,
                      kind === opt.key && styles.audienceOptionTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.inputLabel}>Visibilité de la publication *</Text>
            <View style={styles.audiencePickerRow}>
              <Pressable
                onPress={() => setVisibility('church')}
                style={[
                  styles.audienceOption,
                  visibility === 'church' && styles.audienceOptionActive,
                ]}
              >
                <Text
                  style={[
                    styles.audienceOptionText,
                    visibility === 'church' && styles.audienceOptionTextActive,
                  ]}
                >
                  🔒 Privé Communauté
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (!canPublishPublic) {
                    Alert.alert('Accès restreint', 'Seuls les pasteurs et administrateurs d\'église peuvent diffuser sur le fil public.');
                    return;
                  }
                  setVisibility('public');
                }}
                style={[
                  styles.audienceOption,
                  visibility === 'public' && styles.audienceOptionActive,
                  !canPublishPublic && { opacity: 0.5 },
                ]}
              >
                <Text
                  style={[
                    styles.audienceOptionText,
                    visibility === 'public' && styles.audienceOptionTextActive,
                  ]}
                >
                  🌍 Public (Fil Découverte)
                </Text>
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>Titre de l&apos;annonce *</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Ex. Veillée de prière et louange ce vendredi"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Audience cible</Text>
            <View style={styles.audiencePickerRow}>
              {(
                canPublishAll
                  ? ([
                      { key: 'church', label: 'Toute l’église' },
                      { key: 'group', label: 'Une équipe' },
                    ] as const)
                  : ([{ key: 'group', label: 'Mon équipe' }] as const)
              ).map((opt) => (
                <Pressable
                  key={opt.key}
                  onPress={() => setAudience(opt.key)}
                  style={[
                    styles.audienceOption,
                    audience === opt.key && styles.audienceOptionActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.audienceOptionText,
                      audience === opt.key && styles.audienceOptionTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {effectiveAudience === 'group' && visibility !== 'public' ? (
              <>
                <Text style={styles.inputLabel}>Équipe destinataire *</Text>
                {groupsQuery.isLoading ? (
                  <Text style={styles.inputHint}>Chargement des équipes…</Text>
                ) : publishableGroups.length === 0 ? (
                  <Text style={styles.inputHint}>
                    {canPublishAll ? 'Aucune équipe active dans votre église.' : 'Vous ne dirigez encore aucune équipe active.'}
                  </Text>
                ) : (
                  <View style={styles.audiencePickerRow}>
                    {publishableGroups.map((g) => (
                      <Pressable
                        key={g.id}
                        onPress={() => setGroupId(g.id)}
                        style={[styles.audienceOption, groupId === g.id && styles.audienceOptionActive]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: groupId === g.id }}
                        accessibilityLabel={'Équipe ' + g.name}
                      >
                        <Text style={[styles.audienceOptionText, groupId === g.id && styles.audienceOptionTextActive]}>{g.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </>
            ) : null}

            <Text style={styles.inputLabel}>Contenu détaillé *</Text>
            <TextInput
              value={body}
              onChangeText={setBody}
              placeholder="Rédigez le message complet avec les horaires, le lieu et les consignes..."
              placeholderTextColor={colors.textMuted}
              multiline
              numberOfLines={5}
              style={[styles.input, styles.textArea]}
            />

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchTitle}>Épingler en haut du fil</Text>
                <Text style={styles.switchSubtitle}>
                  Met cette annonce en avant sur l&apos;accueil des membres
                </Text>
              </View>
              <Switch
                value={isPinned}
                onValueChange={setIsPinned}
                trackColor={{ false: '#CBD5E1', true: colors.primary }}
              />
            </View>

            <Pressable
              onPress={() => createMutation.mutate()}
              disabled={createMutation.isPending}
              style={[
                styles.primaryModalBtn,
                { marginTop: spacing.md, justifyContent: 'center' },
              ]}
            >
              <CheckCircle2 size={18} color="#FFFFFF" />
              <Text style={styles.primaryModalBtnText}>
                {createMutation.isPending ? 'Publication...' : "Publier l'annonce"}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    gap: spacing.sm,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 1,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  tabSwitchRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
  tabSwitchBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  tabSwitchBtnActive: {
    backgroundColor: '#14213D',
  },
  tabSwitchText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  tabSwitchTextActive: {
    color: '#FFFFFF',
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  bannerWrap: {
    marginBottom: spacing.xs,
  },
  searchBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.md,
  },
  searchInput: {
    height: 44,
    fontSize: 14,
    color: colors.textPrimary,
  },
  filterRow: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  emptySubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  announcementCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: spacing.sm,
    ...shadows.sm,
  },
  announcementCardPinned: {
    borderColor: '#D4A84F',
    backgroundColor: '#FFFDF7',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  pinnedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  pinnedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  audienceBadge: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  audienceBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  cardDate: {
    fontSize: 11,
    color: colors.textMuted,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  cardBody: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  readMoreText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  shareIconBtn: {
    padding: 6,
    borderRadius: radius.full,
    backgroundColor: colors.primarySoft,
  },
  profileSection: {
    gap: spacing.md,
  },
  infoCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: spacing.sm,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: '#14213D',
    marginBottom: 4,
  },
  paragraphText: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.textSecondary,
  },
  scheduleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 6,
  },
  scheduleIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scheduleTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  scheduleTime: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 4,
  },
  contactText: {
    flex: 1,
    fontSize: 13,
    color: colors.textSecondary,
  },
  quickActionsGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  quickActionBtn: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  quickActionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    maxHeight: '88%',
    gap: spacing.sm,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeBtn: {
    padding: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  modalBodyScroll: {
    maxHeight: 320,
    marginVertical: spacing.xs,
  },
  modalBodyText: {
    fontSize: 15,
    lineHeight: 23,
    color: colors.textSecondary,
  },
  modalActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  primaryModalBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    paddingVertical: 12,
    borderRadius: radius.md,
  },
  primaryModalBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryModalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  secondaryModalBtnText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  dangerIconBtn: {
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: '#FEF2F2',
  },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  errorBannerText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    marginTop: 4,
  },
  inputHint: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.textPrimary,
    backgroundColor: colors.canvas,
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  audiencePickerRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  audienceOption: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
  },
  audienceOptionActive: {
    backgroundColor: colors.primary,
  },
  audienceOptionText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  audienceOptionTextActive: {
    color: '#FFFFFF',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  switchSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
  },
});

export default function AnnouncementsScreen() {
  return (
    <RequirePermission perm="announcements.view">
      <AnnouncementsAndChurchProfileScreen />
    </RequirePermission>
  );
}
