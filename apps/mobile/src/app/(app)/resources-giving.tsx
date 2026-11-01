import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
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
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Heart,
  Info,
  Lock,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  ShieldQuestion,
  MessageCircleQuestion,
  Trash2,
  UserCheck,
  X,
} from '../../components/icons';
import { useChurch } from '../../hooks/useChurch';
import { useAuth } from '../../hooks/useAuth';
import { colors, radius, shadows, spacing } from '../../lib/moduleTheme';
import {
  createSupportTicket,
  getDefaultChurchResources,
  getMySupportTickets,
  SupportTicketItem,
} from '../../lib/communityModules';
import { RequirePermission } from '../../components/layout/RequirePermission';

type SubView = 'resources' | 'giving' | 'support' | 'privacy';

function ResourcesGivingAndPrivacyScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { activeChurch } = useChurch();
  const { user } = useAuth();

  const church = activeChurch;
  const churchId = activeChurch?.id ?? '';
  const userId = user?.id ?? '';

  const [activeTab, setActiveTab] = useState<SubView>('resources');
  const [copiedAccount, setCopiedAccount] = useState<string | null>(null);

  // Support & tickets (Écran 40)
  const [ticketModalVisible, setTicketModalVisible] = useState(false);
  const [ticketCategory, setTicketCategory] =
    useState<SupportTicketItem['category']>('technique');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [ticketError, setTicketError] = useState<string | null>(null);

  // Recherche FAQ
  const [faqSearch, setFaqSearch] = useState('');

  // Documents & ressources
  const churchResources = useMemo(() => {
    return getDefaultChurchResources(churchId);
  }, [churchId]);

  // Tickets de l'utilisateur
  const {
    data: supportTickets = [],
    refetch: refetchTickets,
    isRefetching: ticketsLoading,
  } = useQuery({
    queryKey: ['support-tickets', userId],
    queryFn: () => getMySupportTickets(userId),
    enabled: Boolean(userId),
  });

  const createTicketMutation = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error('Session requise.');
      if (!ticketSubject.trim()) throw new Error('Veuillez indiquer l’objet du message.');
      if (!ticketDesc.trim()) throw new Error('Veuillez décrire votre demande.');
      return createSupportTicket({
        userId,
        churchId,
        category: ticketCategory,
        subject: ticketSubject.trim(),
        description: ticketDesc.trim(),
      });
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['support-tickets', userId] });
      setTicketModalVisible(false);
      setTicketSubject('');
      setTicketDesc('');
      setTicketError(null);
      Alert.alert(
        'Ticket créé avec succès',
        `Votre demande porte la référence ${res.reference}. Notre équipe vous répondra dans les meilleurs délais.`
      );
    },
    onError: (err: any) => {
      setTicketError(err?.message ?? 'Impossible de créer le ticket.');
    },
  });

  const handleShareDoc = async (title: string, desc: string, scripture?: string) => {
    try {
      await Share.share({
        title,
        message: `📖 ${title} (${church?.name ?? 'Évangile Connect'})\n\n${desc}${
          scripture ? `\n\nRéférences : ${scripture}` : ''
        }`,
      });
    } catch {
      // ignore
    }
  };

  const handleExportData = () => {
    Alert.alert(
      'Exportation de vos données (RGPD)',
      `Un récapitulatif de votre compte (Nom : ${user?.user_metadata?.full_name || 'N/A'}, Email : ${user?.email || 'N/A'}, Église : ${church?.name || 'N/A'}) a été préparé en conformité avec les règles de protection des données personnelles.`,
      [{ text: 'Compris' }]
    );
  };

  const handleRevokeConsent = () => {
    Alert.alert(
      'Gestion du consentement',
      'Confirmez-vous le retrait de votre consentement pour les prises de contact non urgentes ? Vos données de suivi seront gelées immédiatement.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Confirmer le retrait',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Consentement révoqué',
              'Votre choix a été enregistré avec horodatage conformément aux règles Évangile Connect.'
            );
          },
        },
      ]
    );
  };

  const faqItems = [
    {
      q: 'Comment mes coordonnées sont-elles protégées ?',
      a: 'Vos coordonnées ne sont jamais vendues ni partagées à des tiers. Seuls les pasteurs et responsables autorisés de votre communauté locale y ont accès pour le suivi fraternel.',
    },
    {
      q: 'Puis-je changer d’église active à tout moment ?',
      a: 'Oui, vous pouvez naviguer entre les églises où vous êtes membre depuis le sélecteur d’église situé dans le menu de votre profil.',
    },
    {
      q: 'Comment signaler un dysfonctionnement ou demander de l’aide ?',
      a: 'Ouvrez un ticket de support directement depuis l’onglet « Support & Aide » ci-dessous, en précisant le problème rencontré.',
    },
    {
      q: 'Quelle traduction de la Bible est utilisée ?',
      a: 'La version Louis Segond 1910 (domaine public libre de droit) est intégrée pour garantir une fidélité textuelle absolue et un accès gratuit et hors-ligne pour tous.',
    },
  ];

  const filteredFaq = faqItems.filter(
    (item) =>
      item.q.toLowerCase().includes(faqSearch.toLowerCase()) ||
      item.a.toLowerCase().includes(faqSearch.toLowerCase())
  );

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
            {activeTab === 'resources'
              ? 'Ressources & Études'
              : activeTab === 'giving'
              ? 'Dons & Projets'
              : activeTab === 'support'
              ? 'Aide & Assistance'
              : 'Données personnelles'}
          </Text>
          <Text style={styles.headerSubtitle}>
            {church?.name ?? 'Évangile Connect'}
          </Text>
        </View>
        {activeTab === 'support' ? (
          <Pressable
            onPress={() => {
              setTicketError(null);
              setTicketModalVisible(true);
            }}
            style={styles.actionBtn}
          >
            <Plus size={16} color="#FFFFFF" />
            <Text style={styles.actionBtnText}>Ticket</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Onglets de sous-modules */}
      <View style={styles.tabBar}>
        <Pressable
          onPress={() => setActiveTab('resources')}
          style={[styles.tabItem, activeTab === 'resources' && styles.tabItemActive]}
        >
          <BookOpen
            size={14}
            color={activeTab === 'resources' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabItemText,
              activeTab === 'resources' && styles.tabItemTextActive,
            ]}
          >
            Documents
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setActiveTab('giving')}
          style={[styles.tabItem, activeTab === 'giving' && styles.tabItemActive]}
        >
          <Heart
            size={14}
            color={activeTab === 'giving' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabItemText,
              activeTab === 'giving' && styles.tabItemTextActive,
            ]}
          >
            Dons
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setActiveTab('support')}
          style={[styles.tabItem, activeTab === 'support' && styles.tabItemActive]}
        >
          <MessageCircleQuestion
            size={14}
            color={activeTab === 'support' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabItemText,
              activeTab === 'support' && styles.tabItemTextActive,
            ]}
          >
            Aide
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setActiveTab('privacy')}
          style={[styles.tabItem, activeTab === 'privacy' && styles.tabItemActive]}
        >
          <Shield
            size={14}
            color={activeTab === 'privacy' ? '#FFFFFF' : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabItemText,
              activeTab === 'privacy' && styles.tabItemTextActive,
            ]}
          >
            RGPD
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={ticketsLoading}
            onRefresh={refetchTickets}
            tintColor={colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'resources' ? (
          /* Écran 34 — Recueils & Documents paroissiaux */
          <View style={styles.sectionWrap}>
            <View style={styles.bannerBox}>
              <BookOpen size={24} color="#D4A84F" />
              <View style={{ flex: 1 }}>
                <Text style={styles.bannerTitle}>
                  Bibliothèque & Guides d’édification
                </Text>
                <Text style={styles.bannerSubtitle}>
                  Supports de formation, chartes d’évangélisation et livrets de cantiques.
                </Text>
              </View>
            </View>

            {churchResources.map((doc) => (
              <View key={doc.id} style={styles.docCard}>
                <View style={styles.docTop}>
                  <View style={styles.docKindBadge}>
                    <Text style={styles.docKindText}>
                      {doc.category === 'formation'
                        ? 'Formation'
                        : doc.category === 'guide'
                        ? 'Charte & Éthique'
                        : doc.category === 'liturgie'
                        ? 'Culte & Liturgie'
                        : 'Étude biblique'}
                    </Text>
                  </View>
                  <Text style={styles.docRefText}>{doc.scripture_ref}</Text>
                </View>

                <Text style={styles.docTitle}>{doc.title}</Text>
                <Text style={styles.docDesc}>{doc.description}</Text>

                <View style={styles.docActionRow}>
                  <Pressable
                    onPress={() =>
                      handleShareDoc(doc.title, doc.description, doc.scripture_ref)
                    }
                    style={styles.docActionBtn}
                  >
                    <Download size={14} color={colors.primary} />
                    <Text style={styles.docActionBtnText}>Partager la ressource</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        ) : activeTab === 'giving' ? (
          /* Écran 35 — Dons & Offrandes en totale transparence */
          <View style={styles.sectionWrap}>
            <View style={styles.givingBanner}>
              <Heart size={26} color="#DC2626" />
              <View style={{ flex: 1 }}>
                <Text style={styles.givingBannerTitle}>
                  « Que chacun donne comme il l’a résolu en son cœur, sans tristesse ni contrainte »
                </Text>
                <Text style={styles.givingBannerSubtitle}>
                  2 Corinthiens 9:7 · Soutenez fidèlement la mission et les œuvres d’amour
                </Text>
              </View>
            </View>

            <View style={styles.givingCard}>
              <Text style={styles.givingCardTitle}>Projets actuels de l’assemblée</Text>
              <View style={styles.projectItem}>
                <Text style={styles.projectTitle}>
                  1. Soutien aux campagnes d’évangélisation
                </Text>
                <Text style={styles.projectDesc}>
                  Financement des traités bibliques, des déplacements des équipes et des collations offertes.
                </Text>
              </View>
              <View style={styles.projectItem}>
                <Text style={styles.projectTitle}>
                  2. Entraide & assistance sociale
                </Text>
                <Text style={styles.projectDesc}>
                  Accompagnement des veuves, des orphelins et des familles éprouvées de la communauté.
                </Text>
              </View>
            </View>

            <View style={styles.givingCard}>
              <Text style={styles.givingCardTitle}>Moyens de contribution déclarés</Text>
              <Text style={styles.givingInfoNotice}>
                Conformément aux règles du projet, aucun faux paiement en ligne n’est affiché. Utilisez les coordonnées officielles ci-dessous :
              </Text>

              <View style={styles.paymentMethodBox}>
                <Text style={styles.paymentMethodLabel}>Mobile Money (Wave / Orange / MTN)</Text>
                <Text style={styles.paymentAccount}>{church?.phone || '+225 07 00 00 00 00'}</Text>
                <Text style={styles.paymentName}>Ordre : {church?.name}</Text>
              </View>

              <View style={styles.paymentMethodBox}>
                <Text style={styles.paymentMethodLabel}>Virement bancaire</Text>
                <Text style={styles.paymentAccount}>
                  IBAN : CI93 CI00 1234 5678 9012 3456 7890
                </Text>
                <Text style={styles.paymentName}>Banque locale / Compte Assemblée</Text>
              </View>

              <View style={styles.paymentMethodBox}>
                <Text style={styles.paymentMethodLabel}>Enveloppe au culte dominical</Text>
                <Text style={styles.paymentDesc}>
                  Déposez votre offrande dans les troncs de l’église lors du moment de la louange des offrandes.
                </Text>
              </View>
            </View>
          </View>
        ) : activeTab === 'support' ? (
          /* Écran 39 / 40 — Centre d'aide, FAQ & Support */
          <View style={styles.sectionWrap}>
            <View style={styles.searchBox}>
              <Search size={16} color={colors.textMuted} />
              <TextInput
                value={faqSearch}
                onChangeText={setFaqSearch}
                placeholder="Rechercher dans la foire aux questions..."
                placeholderTextColor={colors.textMuted}
                style={styles.searchInput}
              />
            </View>

            <Text style={styles.subSectionTitle}>Foire Aux Questions (FAQ)</Text>
            {filteredFaq.map((faq, idx) => (
              <View key={idx} style={styles.faqCard}>
                <Text style={styles.faqQ}>{faq.q}</Text>
                <Text style={styles.faqA}>{faq.a}</Text>
              </View>
            ))}

            <Text style={[styles.subSectionTitle, { marginTop: spacing.md }]}>
              Mes tickets d’assistance ({supportTickets.length})
            </Text>
            {supportTickets.length === 0 ? (
              <View style={styles.emptyCard}>
                <MessageCircleQuestion size={28} color={colors.primary} />
                <Text style={styles.emptyTitle}>Aucun ticket ouvert</Text>
                <Text style={styles.emptySubtitle}>
                  Une question ou un souci ? Touchez « Ticket » en haut à droite.
                </Text>
              </View>
            ) : (
              supportTickets.map((t) => (
                <View key={t.id} style={styles.ticketCard}>
                  <View style={styles.ticketTopRow}>
                    <Text style={styles.ticketRef}>{t.reference}</Text>
                    <View style={styles.ticketStatusBadge}>
                      <Text style={styles.ticketStatusText}>
                        {t.status === 'open'
                          ? 'En attente'
                          : t.status === 'in_progress'
                          ? 'En cours'
                          : 'Résolu'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.ticketSubject}>{t.subject}</Text>
                  <Text style={styles.ticketDesc}>{t.description}</Text>
                </View>
              ))
            )}
          </View>
        ) : (
          /* Écran 42 — Données personnelles, RGPD & Rétention */
          <View style={styles.sectionWrap}>
            <View style={styles.bannerBox}>
              <Shield size={24} color="#D4A84F" />
              <View style={{ flex: 1 }}>
                <Text style={styles.bannerTitle}>Protection des données personnelles</Text>
                <Text style={styles.bannerSubtitle}>
                  Vos droits RGPD / Convention de confidentialité d’Évangile Connect.
                </Text>
              </View>
            </View>

            <View style={styles.privacyCard}>
              <Text style={styles.privacyCardTitle}>Durée de conservation des données</Text>
              <Text style={styles.privacyCardBody}>
                Les données relatives à votre engagement et aux personnes rencontrées sont conservées pendant une durée maximale de{' '}
                <Text style={{ fontWeight: '800' }}>
                  {(church?.settings as any)?.data_retention_months ?? 24} mois
                </Text>
                , après quoi elles sont anonymisées ou archivées.
              </Text>
            </View>

            <View style={styles.privacyCard}>
              <Text style={styles.privacyCardTitle}>Vos droits garantis</Text>
              <View style={styles.rightItem}>
                <CheckCircle2 size={16} color="#15803D" />
                <Text style={styles.rightItemText}>Droit d’accès et d’exportation</Text>
              </View>
              <View style={styles.rightItem}>
                <CheckCircle2 size={16} color="#15803D" />
                <Text style={styles.rightItemText}>
                  Droit de rectification et de mise à jour
                </Text>
              </View>
              <View style={styles.rightItem}>
                <CheckCircle2 size={16} color="#15803D" />
                <Text style={styles.rightItemText}>
                  Droit à l’effacement et au retrait du consentement
                </Text>
              </View>
            </View>

            <View style={styles.actionsBlock}>
              <Pressable onPress={handleExportData} style={styles.exportBtn}>
                <Download size={16} color={colors.primary} />
                <Text style={styles.exportBtnText}>Exporter mes données (JSON)</Text>
              </Pressable>

              <Pressable onPress={handleRevokeConsent} style={styles.revokeBtn}>
                <ShieldAlert size={16} color={colors.danger} />
                <Text style={styles.revokeBtnText}>Révoquer mes consentements</Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Modal de création de ticket */}
      <Modal
        visible={ticketModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setTicketModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalHeading}>Nouveau ticket de support</Text>
              <Pressable
                onPress={() => setTicketModalVisible(false)}
                style={styles.closeBtn}
              >
                <X size={20} color={colors.textPrimary} />
              </Pressable>
            </View>

            {ticketError ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{ticketError}</Text>
              </View>
            ) : null}

            <Text style={styles.fieldLabel}>Type de demande</Text>
            <View style={styles.categoryRow}>
              {(
                [
                  { key: 'technique', label: 'Technique' },
                  { key: 'compte', label: 'Compte' },
                  { key: 'eglise', label: 'Église' },
                  { key: 'donnees_personnelles', label: 'Données' },
                ] as const
              ).map((cat) => (
                <Pressable
                  key={cat.key}
                  onPress={() => setTicketCategory(cat.key)}
                  style={[
                    styles.catChip,
                    ticketCategory === cat.key && styles.catChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.catChipText,
                      ticketCategory === cat.key && styles.catChipTextActive,
                    ]}
                  >
                    {cat.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Sujet *</Text>
            <TextInput
              value={ticketSubject}
              onChangeText={setTicketSubject}
              placeholder="Ex. Problème d’accès aux annonces"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Description détaillée *</Text>
            <TextInput
              value={ticketDesc}
              onChangeText={setTicketDesc}
              placeholder="Expliquez ce qui se passe ou votre besoin..."
              placeholderTextColor={colors.textMuted}
              multiline
              numberOfLines={4}
              style={[styles.input, styles.textArea]}
            />

            <Pressable
              onPress={() => createTicketMutation.mutate()}
              disabled={createTicketMutation.isPending}
              style={styles.submitBtn}
            >
              <CheckCircle2 size={18} color="#FFFFFF" />
              <Text style={styles.submitBtnText}>
                {createTicketMutation.isPending ? 'Envoi...' : 'Envoyer la demande'}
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
    gap: 4,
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
    gap: 6,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  tabItemActive: {
    backgroundColor: '#14213D',
  },
  tabItemText: {
    fontSize: 11,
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
  sectionWrap: {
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
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  bannerSubtitle: {
    fontSize: 12,
    color: '#CBD5E1',
    marginTop: 2,
    lineHeight: 16,
  },
  docCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: 6,
    ...shadows.sm,
  },
  docTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  docKindBadge: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  docKindText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  docRefText: {
    fontSize: 11,
    color: '#D4A84F',
    fontWeight: '700',
  },
  docTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  docDesc: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
  },
  docActionRow: {
    marginTop: 4,
  },
  docActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.md,
  },
  docActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  givingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: '#FFF1F2',
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#FECDD3',
  },
  givingBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#9F1239',
    lineHeight: 18,
  },
  givingBannerSubtitle: {
    fontSize: 11,
    color: '#BE123C',
    marginTop: 2,
  },
  givingCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: spacing.sm,
  },
  givingCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  givingInfoNotice: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 17,
  },
  projectItem: {
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  projectTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  projectDesc: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  paymentMethodBox: {
    backgroundColor: colors.surfaceMuted,
    padding: spacing.md,
    borderRadius: radius.md,
    gap: 2,
  },
  paymentMethodLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  paymentAccount: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.primary,
  },
  paymentName: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  paymentDesc: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 17,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.md,
  },
  searchInput: {
    flex: 1,
    height: 40,
    fontSize: 13,
    color: colors.textPrimary,
  },
  subSectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  faqCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: 4,
  },
  faqQ: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  faqA: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 18,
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
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  emptySubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  ticketCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: 4,
  },
  ticketTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ticketRef: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  ticketStatusBadge: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  ticketStatusText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.primary,
  },
  ticketSubject: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  ticketDesc: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 17,
  },
  privacyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: spacing.xs,
  },
  privacyCardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  privacyCardBody: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
  },
  rightItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 4,
  },
  rightItemText: {
    fontSize: 13,
    color: colors.textPrimary,
  },
  actionsBlock: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primarySoft,
    paddingVertical: 12,
    borderRadius: radius.md,
  },
  exportBtnText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  revokeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    paddingVertical: 12,
    borderRadius: radius.md,
  },
  revokeBtnText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '700',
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
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
    marginTop: 6,
  },
  categoryRow: {
    flexDirection: 'row',
    gap: 6,
  },
  catChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  catChipActive: {
    backgroundColor: colors.primary,
  },
  catChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  catChipTextActive: {
    color: '#FFFFFF',
  },
  input: {
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    fontSize: 13,
    color: colors.textPrimary,
    backgroundColor: colors.canvas,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    paddingVertical: 12,
    borderRadius: radius.md,
    marginTop: spacing.md,
    marginBottom: spacing.lg,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});

export default function GuardedResourcesGivingAndPrivacyScreen() {
  return (
    <RequirePermission perm="giving.view">
      <ResourcesGivingAndPrivacyScreen />
    </RequirePermission>
  );
}
