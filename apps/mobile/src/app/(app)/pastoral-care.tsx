import { useToast } from '../../components/ui/Toast';
import { confirmAction } from '../../lib/confirm';
import { toUserMessage } from '../../lib/errors';
import React, { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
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
  CheckCircle2,
  HandHeart,
  Heart,
  Info,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from '../../components/icons';
import { useChurch } from '../../hooks/useChurch';
import { useAuth } from '../../hooks/useAuth';
import { colors, radius, shadows, spacing } from '../../lib/moduleTheme';
import {
  deletePastoralRequest,
  getPastoralRequests,
  PastoralRequestItem,
  submitPastoralRequest,
} from '../../lib/communityModules';
import { usePermissions } from '../../hooks/usePermissions';
import { RequirePermission } from '../../components/layout/RequirePermission';

type TabType = 'prayer' | 'counseling' | 'visitor';

function PastoralCareAndPrayerScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { activeChurch } = useChurch();
  const { user } = useAuth();

  const churchId = activeChurch?.id ?? '';
  const { can } = usePermissions();
  // Gestion pastorale : admin / pasteur (tout) ; responsable : requêtes « équipe d'intercession ».
  const canViewAllRequests = can('pastoral.view_all');
  const canViewTeamRequests = can('pastoral.view_team');
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<TabType>('prayer');
  const [modalVisible, setModalVisible] = useState(false);

  // Formulaire d'envoi
  const [requesterName, setRequesterName] = useState(user?.user_metadata?.full_name || '');
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [preferredChannel, setPreferredChannel] = useState<'call' | 'whatsapp' | 'visit' | 'in_app'>('whatsapp');
  const [confidentiality, setConfidentiality] = useState<'pastoral_only' | 'prayer_team'>('pastoral_only');
  const [consentGiven, setConsentGiven] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    data: requests = [],
    isLoading, isError,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['pastoral-requests', churchId, user?.id],
    gcTime: 0,
    queryFn: () => getPastoralRequests(churchId),
    enabled: Boolean(churchId && user?.id),
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!churchId) throw new Error('Aucune église active.');
      if (!requesterName.trim()) throw new Error('Veuillez indiquer votre nom ou prénom.');
      if (!subject.trim()) throw new Error('Veuillez indiquer le sujet de votre demande.');
      if (!details.trim()) throw new Error('Veuillez préciser quelques lignes explicatives.');
      if (!consentGiven) {
        throw new Error('Votre consentement explicite est nécessaire pour être contacté ou accompagné.');
      }

      return submitPastoralRequest({
        churchId,
        userId: user?.id,
        requesterName: requesterName.trim(),
        phone: contactPhone.trim(),
        category: activeTab,
        subject: subject.trim(),
        details: details.trim(),
        preferredChannel,
        confidentiality,
        consentGiven,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pastoral-requests', churchId] });
      setModalVisible(false);
      setSubject('');
      setDetails('');
      setConsentGiven(false);
      setFormError(null);
      setConfidentiality('pastoral_only');
      toast.success('Demande transmise à votre église');
    },
    onError: (err: any) => {
      setFormError(err?.message ?? 'Erreur lors de la transmission.');
    },
  });

  const deleteMutation = useMutation({
    onError: err => toast.error('Suppression impossible', toUserMessage(err)),
    mutationFn: (id: string) => deletePastoralRequest(churchId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pastoral-requests', churchId] });
    },
  });

  // Confidentialité (alignée sur pastoral_requests_select) : ses propres demandes,
  // + « équipe d'intercession » pour les responsables, + tout pour l'admin / pasteur.
  const canSeeRequest = (r: PastoralRequestItem) =>
    canViewAllRequests ||
    (Boolean(user?.id) && r.user_id === user?.id) ||
    (canViewTeamRequests && r.confidentiality === 'prayer_team');
  const filteredRequests = requests.filter((r) => r.category === activeTab && canSeeRequest(r));
  const canManageRequest = (r: PastoralRequestItem) =>
    canViewAllRequests || (!!user?.id && r.user_id === user.id);

  const getStatusBadge = (status: PastoralRequestItem['status']) => {
    switch (status) {
      case 'submitted':
        return { label: 'Reçue', bg: '#EFF6FF', color: colors.primary };
      case 'in_prayer':
        return { label: 'En intercession', bg: '#FEF3C7', color: '#92400E' };
      case 'scheduled':
        return { label: 'Entretien planifié', bg: '#F3E8FF', color: '#7E22CE' };
      case 'completed':
        return { label: 'Accompagnement achevé', bg: '#DCFCE7', color: '#15803D' };
    }
  };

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
          <Text style={styles.headerTitle}>Prière & Soin pastoral</Text>
          <Text style={styles.headerSubtitle}>
            {activeChurch?.name ?? 'Évangile Connect'}
          </Text>
        </View>
        <Pressable
          onPress={() => {
            setFormError(null);
            setConsentGiven(false);
            setConfidentiality('pastoral_only');
            setModalVisible(true);
          }}
          style={styles.actionBtn}
        >
          <Plus size={16} color="#FFFFFF" />
          <Text style={styles.actionBtnText}>
            {activeTab === 'prayer'
              ? 'Prière'
              : activeTab === 'counseling'
              ? 'Entretien'
              : 'Visiteur'}
          </Text>
        </Pressable>
      </View>

      {/* Onglets Écran 33 (Prière), Écran 21 (Conseil/Pastoral), Écran 20 (Nouveau visiteur) */}
      <View style={styles.tabBar}>
        <Pressable
          onPress={() => setActiveTab('prayer')}
          style={[styles.tabItem, activeTab === 'prayer' && styles.tabItemActive]}
        >
          <Sparkles
            size={15}
            color={activeTab === 'prayer' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabItemText,
              activeTab === 'prayer' && styles.tabItemTextActive,
            ]}
          >
            Prières
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setActiveTab('counseling')}
          style={[styles.tabItem, activeTab === 'counseling' && styles.tabItemActive]}
        >
          <HandHeart
            size={15}
            color={activeTab === 'counseling' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabItemText,
              activeTab === 'counseling' && styles.tabItemTextActive,
            ]}
          >
            Accompagnement
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setActiveTab('visitor')}
          style={[styles.tabItem, activeTab === 'visitor' && styles.tabItemActive]}
        >
          <UserCheck
            size={15}
            color={activeTab === 'visitor' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabItemText,
              activeTab === 'visitor' && styles.tabItemTextActive,
            ]}
          >
            Visiteurs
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
        {/* Bandeau d'encouragement spirituel & confidentialité */}
        <View style={styles.bannerBox}>
          <ShieldCheck size={26} color="#D4A84F" />
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle}>
              {activeTab === 'prayer'
                ? '« Confessez vos péchés les uns aux autres, et priez les uns pour les autres »'
                : activeTab === 'counseling'
                ? 'Accompagnement pastoral sous le sceau de la bienveillance & confidentialité'
                : 'Fiche d’accueil des nouveaux visiteurs avec consentement explicite'}
            </Text>
            <Text style={styles.bannerSubtitle}>
              {activeTab === 'prayer'
                ? 'Jacques 5:16 · Vos requêtes sont portées fidèlement devant Dieu.'
                : 'Seuls les responsables autorisés de votre église peuvent consulter votre demande.'}
            </Text>
          </View>
        </View>

        {/* Liste des demandes */}
        {isError ? (
          <Pressable style={styles.emptyCard} onPress={() => void refetch()}>
            <Text style={styles.errorText}>Demandes indisponibles. Appuyez pour réessayer.</Text>
          </Pressable>
        ) : filteredRequests.length === 0 && !isLoading ? (
          <View style={styles.emptyCard}>
            <Heart size={32} color={colors.primary} />
            <Text style={styles.emptyTitle}>
              {activeTab === 'prayer'
                ? 'Aucune requête de prière pour le moment'
                : activeTab === 'counseling'
                ? 'Aucune demande d’entretien en cours'
                : 'Aucune fiche visiteur enregistrée'}
            </Text>
            <Text style={styles.emptySubtitle}>
              Touchez le bouton du haut pour formuler une nouvelle intention ou enregistrer un visiteur.
            </Text>
          </View>
        ) : (
          filteredRequests.map((item) => {
            const badge = getStatusBadge(item.status);
            return (
              <View key={item.id} style={styles.requestCard}>
                <View style={styles.requestCardTop}>
                  <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.statusBadgeText, { color: badge.color }]}>
                      {badge.label}
                    </Text>
                  </View>
                  <Text style={styles.requestDate}>
                    {new Date(item.created_at).toLocaleDateString('fr-FR', {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </Text>
                </View>

                <Text style={styles.requestDetails}>{item.requester_name}{item.contact_phone ? ' · ' + item.contact_phone : ''}</Text>
                <Text style={styles.requestSubject}>{item.subject}</Text>
                <Text style={styles.requestDetails}>{item.details}</Text>

                <View style={styles.requestFooterRow}>
                  <View style={styles.confidentialityBadge}>
                    <Lock size={12} color={colors.textSecondary} />
                    <Text style={styles.confidentialityText}>
                      {item.confidentiality === 'pastoral_only'
                        ? 'Administration pastorale'
                        : 'Administration et intercession'}
                    </Text>
                  </View>

                  {canManageRequest(item) ? (
                    <Pressable
                      onPress={async () => {
                        if (await confirmAction({title: 'Retirer cette demande ?', message: 'Cette action est définitive.', confirmLabel: 'Supprimer', destructive: true})) deleteMutation.mutate(item.id);
                      }}
                      style={styles.deleteIconBtn}
                    >
                      <Trash2 size={16} color={colors.danger} />
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Modal de soumission */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalHeading}>
                {activeTab === 'prayer'
                  ? 'Déposer une requête de prière'
                  : activeTab === 'counseling'
                  ? 'Demande d’entretien pastoral'
                  : 'Fiche d’accueil nouveau visiteur'}
              </Text>
              <Pressable
                onPress={() => setModalVisible(false)}
                style={styles.closeBtn}
              >
                <X size={20} color={colors.textPrimary} />
              </Pressable>
            </View>

            {formError ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{formError}</Text>
              </View>
            ) : null}

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.fieldLabel}>Nom & Prénom *</Text>
              <TextInput
                maxLength={150} value={requesterName}
                onChangeText={setRequesterName}
                placeholder="Ex. Jean Koffi"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>Téléphone ou WhatsApp</Text>
              <TextInput
                maxLength={40} value={contactPhone}
                onChangeText={setContactPhone}
                placeholder="+225 07..."
                placeholderTextColor={colors.textMuted}
                keyboardType="phone-pad"
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>
                {activeTab === 'prayer'
                  ? 'Objet de la prière *'
                  : activeTab === 'counseling'
                  ? 'Thème de l’entretien *'
                  : 'Premières impressions / Motif de visite *'}
              </Text>
              <TextInput
                maxLength={200} value={subject}
                onChangeText={setSubject}
                placeholder="Ex. Santé, réconciliation, affermissement spirituel..."
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>Précisions ou détails *</Text>
              <TextInput
                value={details}
                onChangeText={setDetails}
                placeholder="Expliquez en quelques mots votre situation ou besoin..."
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={4}
                style={[styles.input, styles.textArea]}
              />

                  <Text style={styles.fieldLabel}>Moyen de contact privilégié</Text>
                  <View style={styles.channelRow}>
                    {(
                      [
                        { key: 'whatsapp', label: 'WhatsApp' },
                        { key: 'call', label: 'Appel' },
                        { key: 'visit', label: 'Présentiel' },
                        { key: 'in_app', label: 'In-app' },
                      ] as const
                    ).map((c) => (
                      <Pressable
                        key={c.key}
                        onPress={() => setPreferredChannel(c.key)}
                        style={[
                          styles.channelChip,
                          preferredChannel === c.key && styles.channelChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.channelChipText,
                            preferredChannel === c.key && styles.channelChipTextActive,
                          ]}
                        >
                          {c.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={styles.fieldLabel}>Confidentialité</Text>
                  <View style={styles.channelRow}>
                    <Pressable
                      onPress={() => setConfidentiality('pastoral_only')}
                      style={[
                        styles.channelChip,
                        confidentiality === 'pastoral_only' && styles.channelChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.channelChipText,
                          confidentiality === 'pastoral_only' && styles.channelChipTextActive,
                        ]}
                      >
                        Administration pastorale
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setConfidentiality('prayer_team')}
                      style={[
                        styles.channelChip,
                        confidentiality === 'prayer_team' && styles.channelChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.channelChipText,
                          confidentiality === 'prayer_team' && styles.channelChipTextActive,
                        ]}
                      >
                        Administration et intercession
                      </Text>
                    </Pressable>
                  </View>

              {/* Consentement explicite obligatoire (Loi du projet n°4) */}
              <View style={styles.consentBox}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.consentTitle}>
                    Consentement libre et éclairé *
                  </Text>
                  <Text style={styles.consentText}>
                    J’autorise l’église locale à me contacter avec bienveillance pour cette intention. Je peux retirer ma demande depuis cet écran.
                  </Text>
                </View>
                <Switch
                  value={consentGiven}
                  onValueChange={setConsentGiven}
                  trackColor={{ false: '#CBD5E1', true: colors.primary }}
                />
              </View>

              <Pressable
                onPress={() => submitMutation.mutate()}
                disabled={!consentGiven || submitMutation.isPending}
                style={[
                  styles.submitBtn,
                  !consentGiven && styles.submitBtnDisabled,
                ]}
              >
                <CheckCircle2 size={18} color="#FFFFFF" />
                <Text style={styles.submitBtnText}>
                  {submitMutation.isPending ? 'Transmission...' : 'Envoyer en toute confiance'}
                </Text>
              </Pressable>
            </ScrollView>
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
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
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
  bannerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: '#14213D',
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 18,
  },
  bannerSubtitle: {
    fontSize: 11,
    color: '#CBD5E1',
    marginTop: 2,
    lineHeight: 15,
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
  requestCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: 6,
    ...shadows.sm,
  },
  requestCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  requestDate: {
    fontSize: 11,
    color: colors.textMuted,
  },
  requestSubject: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  requestDetails: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
  },
  requestFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  confidentialityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  confidentialityText: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  deleteIconBtn: {
    padding: 4,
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
    maxHeight: '90%',
    gap: spacing.sm,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalHeading: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  closeBtn: {
    padding: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
  },
  errorBox: {
    backgroundColor: '#FEE2E2',
    padding: spacing.sm,
    borderRadius: radius.md,
  },
  errorText: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: '600',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    marginTop: 8,
    marginBottom: 4,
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
    minHeight: 80,
    textAlignVertical: 'top',
  },
  channelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  channelChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  channelChipActive: {
    backgroundColor: colors.primary,
  },
  channelChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  channelChipTextActive: {
    color: '#FFFFFF',
  },
  consentBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: '#FEF3C7',
    padding: spacing.md,
    borderRadius: radius.md,
    marginTop: spacing.md,
  },
  consentTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400E',
  },
  consentText: {
    fontSize: 11,
    color: '#78350F',
    lineHeight: 16,
    marginTop: 2,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    paddingVertical: 12,
    borderRadius: radius.md,
    marginTop: spacing.lg,
    marginBottom: spacing.xl,
  },
  submitBtnDisabled: {
    opacity: 0.5,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});

export default function GuardedPastoralCareAndPrayerScreen() {
  return (
    <RequirePermission perm="pastoral.request">
      <PastoralCareAndPrayerScreen />
    </RequirePermission>
  );
}
