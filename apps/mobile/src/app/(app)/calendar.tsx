import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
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
  Calendar as CalendarIcon,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  HandHeart,
  MapPin,
  Plus,
  Square,
  UserCheck,
  Users,
  X,
} from '../../components/icons';
import { useChurch } from '../../hooks/useChurch';
import { useAuth } from '../../hooks/useAuth';
import { colors, radius, shadows, spacing } from '../../lib/moduleTheme';
import { supabase } from '../../lib/supabase';
import {
  getCampaignAttendance,
  recordAttendanceStatus,
} from '../../lib/communityModules';
import { usePermissions } from '../../hooks/usePermissions';
import { RequirePermission } from '../../components/layout/RequirePermission';

interface CalendarEventItem {
  id: string;
  title: string;
  kind: 'worship' | 'prayer' | 'evangelism' | 'group' | 'training';
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  location: string;
  leader?: string;
  description: string;
  campaignId?: string;
}

function CalendarAndAttendanceScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { activeChurch } = useChurch();
  const { can, ensure } = usePermissions();
  const { user } = useAuth();

  const churchId = activeChurch?.id ?? '';
  const userId = user?.id ?? '';
  // Émargement : admin / pasteur / responsable d'équipe (RLS ec_attendance_insert).
  const isLeader = can('attendance.record');

  const [activeTab, setActiveTab] = useState<'calendar' | 'attendance' | 'volunteer'>(
    'calendar'
  );
  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventItem | null>(null);

  // Feuilles de présence (Écran 29)
  const [selectedCampaignForAttendance, setSelectedCampaignForAttendance] =
    useState<string | null>(null);

  // Bénévolat / mobilisation (Écran 30)
  const [volunteerSuccess, setVolunteerSuccess] = useState<string | null>(null);

  // Récupération des campagnes pour calendrier et présence
  const {
    data: campaigns = [],
    isLoading: campaignsLoading,
    refetch: refetchCampaigns,
  } = useQuery({
    queryKey: ['church-calendar-campaigns', churchId],
    queryFn: async () => {
      if (!churchId) return [];
      const { data } = await supabase
        .from('campaigns')
        .select('*')
        .eq('church_id', churchId)
        .order('start_date', { ascending: true });
      return data ?? [];
    },
    enabled: Boolean(churchId),
  });

  // Récupération des membres pour la feuille d'appel
  const { data: churchMembers = [] } = useQuery({
    queryKey: ['church-attendance-members', churchId],
    queryFn: async () => {
      if (!churchId) return [];
      const { data } = await supabase
        .from('church_members')
        .select('id, user_id, role, profile:profiles(id, full_name, email, phone)')
        .eq('church_id', churchId)
        .eq('status', 'active');
      return data ?? [];
    },
    enabled: Boolean(churchId && isLeader),
  });

  // Récupération de la feuille d'appel de la campagne active
  const { data: attendanceList = [], refetch: refetchAttendance } = useQuery({
    queryKey: ['campaign-attendance', selectedCampaignForAttendance],
    queryFn: () => getCampaignAttendance(selectedCampaignForAttendance),
    enabled: Boolean(selectedCampaignForAttendance),
  });

  const attendanceMutation = useMutation({
    mutationFn: (input: {
      memberUserId: string;
      status: 'present' | 'absent' | 'excused';
    }) => {
      if (!selectedCampaignForAttendance || !churchId || !userId) {
        throw new Error('Paramètres manquants.');
      }
      ensure('attendance.record');
      return recordAttendanceStatus({
        churchId,
        campaignId: selectedCampaignForAttendance,
        userId: input.memberUserId,
        status: input.status,
        recordedBy: userId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['campaign-attendance', selectedCampaignForAttendance],
      });
    },
  });

  // Événements réguliers et récurrents du calendrier (cultes dominicaux, réunions de prière, campagnes)
  const allEvents: CalendarEventItem[] = useMemo(() => {
    const list: CalendarEventItem[] = [];

    // Ajouter les cultes dominicaux récurrents du mois en cours
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth();

    for (let day = 1; day <= 31; day++) {
      const d = new Date(currentYear, currentMonth, day);
      if (d.getMonth() !== currentMonth) break;
      const dayOfWeek = d.getDay(); // 0 = Dimanche, 3 = Mercredi, 6 = Samedi
      const isoDate = d.toISOString().split('T')[0];

      if (dayOfWeek === 0) {
        list.push({
          id: `worship-${isoDate}`,
          title: 'Culte dominical d’adoration & célébration',
          kind: 'worship',
          date: isoDate,
          time: '09h00 – 11h30',
          location: activeChurch?.city ? `${activeChurch.city} — Sanctuaire principal` : 'Sanctuaire principal',
          leader: 'Équipe pastorale & Louange',
          description:
            'Temps d’adoration communautaire, message de la Parole de Dieu et intercession pour les familles.',
        });
      } else if (dayOfWeek === 3) {
        list.push({
          id: `prayer-${isoDate}`,
          title: 'Soirée d’enseignement biblique & prière',
          kind: 'prayer',
          date: isoDate,
          time: '18h30 – 20h00',
          location: 'Sanctuaire & diffusion en direct',
          leader: 'Pasteurs & Enseignants',
          description:
            'Approfondissement de l’Écriture et temps d’intercession fervente en assemblée.',
        });
      }
    }

    // Ajouter les campagnes & sorties d'évangélisation réelles
    campaigns.forEach((c: any) => {
      list.push({
        id: `campaign-${c.id}`,
        title: c.title,
        kind: 'evangelism',
        date: c.start_date ? c.start_date.split('T')[0] : today.toISOString().split('T')[0],
        time: '15h00 – 18h00',
        location: c.location || 'Terrain de mission local',
        leader: 'Responsable d’évangélisation',
        description:
          c.description ||
          'Sortie d’évangélisation fraternelle avec proclamation bienveillante de la Bonne Nouvelle.',
        campaignId: c.id,
      });
    });

    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [campaigns, activeChurch]);

  const filteredEvents = useMemo(() => {
    if (selectedFilter === 'all') return allEvents;
    return allEvents.filter((e) => e.kind === selectedFilter);
  }, [allEvents, selectedFilter]);

  // Besoins de service / Bénévolat (Écran 30)
  const volunteerRoles = [
    {
      id: 'vol-evang',
      title: 'Évangélisation de rue & écoute bienveillante',
      description: 'Annoncer la Parole et dialoguer avec les personnes rencontrées.',
      icon: Users,
      badge: 'Prioritaire',
    },
    {
      id: 'vol-accueil',
      title: 'Accueil & protocole des visiteurs',
      description: 'Accueillir chaleureusement les nouveaux arrivants aux cultes.',
      icon: UserCheck,
      badge: 'Chaque dimanche',
    },
    {
      id: 'vol-prier',
      title: 'Équipe d’intercession & prière',
      description: 'Porter les requêtes de prière et accompagner spirituellement.',
      icon: HandHeart,
      badge: 'Hebdomadaire',
    },
    {
      id: 'vol-tech',
      title: 'Multimédia & sonorisation des cultes',
      description: 'Captation vidéo, sono et projection des cantiques bibliques.',
      icon: CalendarCheck,
      badge: 'Technique',
    },
  ];

  const formatDateDisplay = (iso: string) => {
    try {
      const parts = iso.split('-');
      const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      return d.toLocaleDateString('fr-FR', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      });
    } catch {
      return iso;
    }
  };

  const getAttendanceMap = useMemo(() => {
    const map = new Map<string, 'present' | 'absent' | 'excused'>();
    attendanceList.forEach((a) => {
      map.set(a.user_id, a.status);
    });
    return map;
  }, [attendanceList]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* En-tête */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <ArrowLeft size={20} color={colors.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>
            {activeTab === 'calendar'
              ? 'Calendrier & Activités'
              : activeTab === 'attendance'
              ? 'Feuilles de présence'
              : 'Mobilisation & Bénévolat'}
          </Text>
          <Text style={styles.headerSubtitle}>
            {activeChurch?.name ?? 'Église locale'}
          </Text>
        </View>
      </View>

      {/* Navigation par onglets Écran 26 / 29 / 30 */}
      <View style={styles.tabBar}>
        <Pressable
          onPress={() => setActiveTab('calendar')}
          style={[styles.tabItem, activeTab === 'calendar' && styles.tabItemActive]}
        >
          <CalendarIcon
            size={15}
            color={activeTab === 'calendar' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabItemText,
              activeTab === 'calendar' && styles.tabItemTextActive,
            ]}
          >
            Activités
          </Text>
        </Pressable>

        {isLeader ? (
          <Pressable
            onPress={() => {
              setActiveTab('attendance');
              if (!selectedCampaignForAttendance && campaigns.length > 0) {
                setSelectedCampaignForAttendance(campaigns[0].id);
              }
            }}
            style={[styles.tabItem, activeTab === 'attendance' && styles.tabItemActive]}
          >
            <CalendarCheck
              size={15}
              color={activeTab === 'attendance' ? '#FFFFFF' : colors.textSecondary}
            />
            <Text
              style={[
                styles.tabItemText,
                activeTab === 'attendance' && styles.tabItemTextActive,
              ]}
            >
              Présences
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => setActiveTab('volunteer')}
          style={[styles.tabItem, activeTab === 'volunteer' && styles.tabItemActive]}
        >
          <HandHeart
            size={15}
            color={activeTab === 'volunteer' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabItemText,
              activeTab === 'volunteer' && styles.tabItemTextActive,
            ]}
          >
            Servir
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={campaignsLoading}
            onRefresh={() => {
              refetchCampaigns();
              if (selectedCampaignForAttendance) refetchAttendance();
            }}
            tintColor={colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'calendar' ? (
          <>
            {/* Filtres de types d'activités (Écran 26) */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              {[
                { key: 'all', label: 'Tout l’agenda' },
                { key: 'worship', label: 'Cultes' },
                { key: 'prayer', label: 'Prières' },
                { key: 'evangelism', label: 'Campagnes & Sorties' },
              ].map((f) => {
                const active = selectedFilter === f.key;
                return (
                  <Pressable
                    key={f.key}
                    onPress={() => setSelectedFilter(f.key)}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        active && styles.filterChipTextActive,
                      ]}
                    >
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Liste chronologique des activités */}
            {filteredEvents.length === 0 ? (
              <View style={styles.emptyCard}>
                <CalendarIcon size={32} color={colors.primary} />
                <Text style={styles.emptyTitle}>Aucune activité trouvée</Text>
                <Text style={styles.emptySubtitle}>
                  Les futurs cultes et événements apparaîtront ici.
                </Text>
              </View>
            ) : (
              filteredEvents.map((evt) => (
                <Pressable
                  key={evt.id}
                  onPress={() => setSelectedEvent(evt)}
                  style={styles.eventCard}
                >
                  <View style={styles.dateBadgeColumn}>
                    <Text style={styles.dateDayText}>
                      {formatDateDisplay(evt.date).split(' ')[1] || 'J'}
                    </Text>
                    <Text style={styles.dateMonthText}>
                      {formatDateDisplay(evt.date).split(' ')[2] || 'MOIS'}
                    </Text>
                  </View>

                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.eventKindBadge}>
                      <Text style={styles.eventKindText}>
                        {evt.kind === 'worship'
                          ? 'Culte d’adoration'
                          : evt.kind === 'prayer'
                          ? 'Intercession & Parole'
                          : 'Mission & Évangélisation'}
                      </Text>
                    </View>
                    <Text style={styles.eventTitle}>{evt.title}</Text>
                    <View style={styles.eventMetaRow}>
                      <Clock size={13} color={colors.textSecondary} />
                      <Text style={styles.eventMetaText}>{evt.time}</Text>
                    </View>
                    <View style={styles.eventMetaRow}>
                      <MapPin size={13} color={colors.textSecondary} />
                      <Text style={styles.eventMetaText} numberOfLines={1}>
                        {evt.location}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              ))
            )}
          </>
        ) : activeTab === 'attendance' ? (
          /* Écran 29 — Feuilles d'appel et de présence pour les responsables */
          <View style={styles.attendanceSection}>
            <Text style={styles.sectionTitle}>
              Sélectionnez une sortie ou campagne
            </Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.campaignSelectRow}
            >
              {campaigns.map((c: any) => {
                const active = selectedCampaignForAttendance === c.id;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setSelectedCampaignForAttendance(c.id)}
                    style={[
                      styles.campaignSelectChip,
                      active && styles.campaignSelectChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.campaignSelectChipText,
                        active && styles.campaignSelectChipTextActive,
                      ]}
                    >
                      {c.title}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.attendanceCard}>
              <View style={styles.attendanceHeader}>
                <Text style={styles.attendanceCardTitle}>
                  Pointage des équipiers ({churchMembers.length} membres)
                </Text>
                <Text style={styles.attendanceSubtitle}>
                  Sans géolocalisation intrusive · Respect de l’engagement fraternel
                </Text>
              </View>

              {churchMembers.map((m: any) => {
                const mUserId = m.user_id || m.profile?.id;
                const status = getAttendanceMap.get(mUserId);
                const memberName =
                  m.profile?.full_name || m.profile?.email || 'Membre engagé';

                return (
                  <View key={m.id} style={styles.memberAttendanceRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.memberNameText}>{memberName}</Text>
                      <Text style={styles.memberRoleText}>
                        {m.role === 'church_admin'
                          ? 'Administrateur'
                          : m.role === 'leader'
                          ? 'Responsable d’équipe'
                          : 'Équipier'}
                      </Text>
                    </View>

                    <View style={styles.statusButtonsRow}>
                      <Pressable
                        onPress={() =>
                          attendanceMutation.mutate({
                            memberUserId: mUserId,
                            status: 'present',
                          })
                        }
                        style={[
                          styles.statusBtn,
                          status === 'present' && styles.statusBtnPresent,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBtnText,
                            status === 'present' && styles.statusBtnTextActive,
                          ]}
                        >
                          Présent
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() =>
                          attendanceMutation.mutate({
                            memberUserId: mUserId,
                            status: 'excused',
                          })
                        }
                        style={[
                          styles.statusBtn,
                          status === 'excused' && styles.statusBtnExcused,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBtnText,
                            status === 'excused' && styles.statusBtnTextActive,
                          ]}
                        >
                          Excusé
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() =>
                          attendanceMutation.mutate({
                            memberUserId: mUserId,
                            status: 'absent',
                          })
                        }
                        style={[
                          styles.statusBtn,
                          status === 'absent' && styles.statusBtnAbsent,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBtnText,
                            status === 'absent' && styles.statusBtnTextActive,
                          ]}
                        >
                          Absent
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ) : (
          /* Écran 30 — Bénévolat, mobilisation et départements de service */
          <View style={styles.volunteerSection}>
            <View style={styles.volunteerBanner}>
              <HandHeart size={28} color="#D4A84F" />
              <View style={{ flex: 1 }}>
                <Text style={styles.volunteerBannerTitle}>
                  « Que chacun mette au service des autres le don qu’il a reçu »
                </Text>
                <Text style={styles.volunteerBannerSubtitle}>
                  1 Pierre 4:10 · Mettez vos compétences au service de l’assemblée
                </Text>
              </View>
            </View>

            {volunteerSuccess ? (
              <View style={styles.successBanner}>
                <CheckCircle2 size={18} color="#15803D" />
                <Text style={styles.successBannerText}>{volunteerSuccess}</Text>
              </View>
            ) : null}

            {volunteerRoles.map((role) => {
              const IconComp = role.icon;
              return (
                <View key={role.id} style={styles.roleCard}>
                  <View style={styles.roleCardHeader}>
                    <View style={styles.roleIconWrap}>
                      <IconComp size={20} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.roleTitle}>{role.title}</Text>
                      <View style={styles.roleBadge}>
                        <Text style={styles.roleBadgeText}>{role.badge}</Text>
                      </View>
                    </View>
                  </View>
                  <Text style={styles.roleDesc}>{role.description}</Text>
                  <Pressable
                    onPress={() => {
                      setVolunteerSuccess(
                        `Votre candidature pour « ${role.title} » a été transmise aux responsables !`
                      );
                    }}
                    style={styles.joinRoleBtn}
                  >
                    <Plus size={16} color={colors.primary} />
                    <Text style={styles.joinRoleBtnText}>Proposer mon aide</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Écran 27 — Modal Détail d'une activité */}
      <Modal
        visible={Boolean(selectedEvent)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedEvent(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            {selectedEvent ? (
              <>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalHeading}>Détail de l’activité</Text>
                  <Pressable
                    onPress={() => setSelectedEvent(null)}
                    style={styles.closeBtn}
                  >
                    <X size={20} color={colors.textPrimary} />
                  </Pressable>
                </View>

                <Text style={styles.modalTitle}>{selectedEvent.title}</Text>

                <View style={styles.eventDetailRow}>
                  <CalendarDays size={16} color={colors.primary} />
                  <Text style={styles.eventDetailText}>
                    Date : {formatDateDisplay(selectedEvent.date)} ({selectedEvent.date})
                  </Text>
                </View>

                <View style={styles.eventDetailRow}>
                  <Clock size={16} color={colors.primary} />
                  <Text style={styles.eventDetailText}>Horaire : {selectedEvent.time}</Text>
                </View>

                <View style={styles.eventDetailRow}>
                  <MapPin size={16} color={colors.primary} />
                  <Text style={styles.eventDetailText}>Lieu : {selectedEvent.location}</Text>
                </View>

                {selectedEvent.leader ? (
                  <View style={styles.eventDetailRow}>
                    <Users size={16} color={colors.primary} />
                    <Text style={styles.eventDetailText}>
                      Responsable / Intervenant : {selectedEvent.leader}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.eventDescBox}>
                  <Text style={styles.eventDescText}>{selectedEvent.description}</Text>
                </View>

                <Pressable
                  onPress={() => {
                    Alert.alert(
                      'Participation confirmée',
                      'Votre présence a bien été notée pour cette rencontre fraternelle.'
                    );
                    setSelectedEvent(null);
                  }}
                  style={styles.confirmParticipateBtn}
                >
                  <CheckCircle2 size={18} color="#FFFFFF" />
                  <Text style={styles.confirmParticipateText}>Je serai présent(e)</Text>
                </Pressable>
              </>
            ) : null}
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
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    gap: spacing.xs,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  tabItemActive: {
    backgroundColor: '#14213D',
  },
  tabItemText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  tabItemTextActive: {
    color: '#FFFFFF',
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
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
  },
  eventCard: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: spacing.md,
    alignItems: 'center',
    ...shadows.sm,
  },
  dateBadgeColumn: {
    width: 52,
    height: 58,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateDayText: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.primary,
  },
  dateMonthText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
    textTransform: 'uppercase',
  },
  eventKindBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  eventKindText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  eventTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  eventMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eventMetaText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  attendanceSection: {
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  campaignSelectRow: {
    gap: spacing.sm,
  },
  campaignSelectChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  campaignSelectChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  campaignSelectChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  campaignSelectChipTextActive: {
    color: '#FFFFFF',
  },
  attendanceCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: spacing.md,
  },
  attendanceHeader: {
    gap: 2,
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  attendanceCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  attendanceSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  memberAttendanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    gap: spacing.sm,
  },
  memberNameText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  memberRoleText: {
    fontSize: 11,
    color: colors.textMuted,
  },
  statusButtonsRow: {
    flexDirection: 'row',
    gap: 4,
  },
  statusBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  statusBtnPresent: {
    backgroundColor: '#DCFCE7',
  },
  statusBtnExcused: {
    backgroundColor: '#FEF3C7',
  },
  statusBtnAbsent: {
    backgroundColor: '#FEE2E2',
  },
  statusBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  statusBtnTextActive: {
    color: '#15803D',
  },
  volunteerSection: {
    gap: spacing.md,
  },
  volunteerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: '#14213D',
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  volunteerBannerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 20,
  },
  volunteerBannerSubtitle: {
    fontSize: 12,
    color: '#D4A84F',
    marginTop: 2,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#DCFCE7',
    padding: spacing.md,
    borderRadius: radius.md,
  },
  successBannerText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#15803D',
    flex: 1,
  },
  roleCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: spacing.sm,
    ...shadows.sm,
  },
  roleCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  roleIconWrap: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    marginTop: 2,
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  roleDesc: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
  },
  joinRoleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    marginTop: 4,
  },
  joinRoleBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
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
    gap: spacing.sm,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  closeBtn: {
    padding: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.textPrimary,
    marginTop: 2,
  },
  eventDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 2,
  },
  eventDetailText: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  eventDescBox: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: spacing.md,
    marginVertical: spacing.xs,
  },
  eventDescText: {
    fontSize: 13,
    color: colors.textPrimary,
    lineHeight: 19,
  },
  confirmParticipateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    paddingVertical: 12,
    borderRadius: radius.md,
    marginTop: spacing.sm,
  },
  confirmParticipateText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});

export default function GuardedCalendarAndAttendanceScreen() {
  return (
    <RequirePermission perm="calendar.view">
      <CalendarAndAttendanceScreen />
    </RequirePermission>
  );
}
