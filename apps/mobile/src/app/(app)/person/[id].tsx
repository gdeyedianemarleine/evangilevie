import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Linking } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Phone,
  MessageCircle,
  MessageSquare,
  Home,
  ShieldCheck,
  ShieldOff,
  ShieldQuestion,
  CalendarPlus,
  CheckCircle2,
  XCircle,
  Pencil,
  Trash2,
  UserCheck,
  MapPin,
  Megaphone,
  StickyNote,
  History,
  Mail,
  CalendarClock,
  UserRound,
  ChevronRight,
} from '../../../components/icons';
import { useAuth } from '../../../hooks/useAuth';
import { useChurch } from '../../../hooks/useChurch';
import { usePermissions } from '../../../hooks/usePermissions';
import { qk, peopleRelatedKeys, useAppMutation } from '../../../hooks/queries';
import {
  getPersonDetail,
  revokeContactConsent,
  giveContactConsent,
  createFollowUp,
  completeFollowUp,
  cancelFollowUp,
  updatePerson,
  anonymizePerson,
  personDisplayName,
  displayName,
} from '../../../lib/supabaseData';
import {
  CHANNEL_LABELS,
  CONTACT_CHANNELS,
  ContactChannel,
  getAllowedChannels,
  getConsentState,
  getLatestConsent,
  allowsPhone,
  canScheduleFollowUp,
  isActionAllowed,
  sanitizePhone,
} from '../../../lib/consent';
import {
  followUpSchema,
  FollowUpFormData,
  giveConsentSchema,
  GiveConsentFormData,
  completeFollowUpSchema,
  personEditSchema,
  PersonEditFormData,
  revokeConsentSchema,
} from '../../../lib/schemas';
import { combineDateTime, formatDate, formatDateTime, relativeDay, toDateInput, addDays } from '../../../lib/dates';
import {
  FOLLOW_UP_ACTION_LABELS,
  FOLLOW_UP_STATE_LABELS,
  FOLLOW_UP_STATE_VARIANTS,
  FOLLOW_UP_STATUS_LABELS,
  FOLLOW_UP_STATUS_VARIANTS,
} from '../../../lib/labels';
import { confirmAction } from '../../../lib/confirm';
import { toUserMessage } from '../../../lib/errors';
import { FollowUp } from '../../../types/database.types';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Badge } from '../../../components/ui/Badge';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { useToast } from '../../../components/ui/Toast';
import { FormSheet, sheetFieldLabel } from '../../../components/ui/FormSheet';
import { DetailHeader, ChipGroup, DateQuickPicker, InfoRow, SectionTitle } from '../../../components/ui/Controls';
import { AnimatedEntrance, PressableScale } from '../../../components/motion';
import { colors, typography, spacing, fonts, iconStroke } from '../../../lib/theme';
import { IconButton } from '../../../components/ui/IconButton';
import { CityPicker } from '../../../components/ui/CountryCityPicker';
import { GradientAvatar, GradientRing } from '../../../components/visuals/Gradient';
import { ProfileHero, ContentTabs, SoftCard } from '../../../components/feed/ProfileHero';
import { useResponsive } from '../../../lib/responsive';
import { PersonMessagesCard } from '../../../components/messages/PersonMessagesCard';
import { RequirePermission } from '../../../components/layout/RequirePermission';

type Sheet = null | 'followup' | 'consent' | 'revoke' | 'edit' | { complete: FollowUp };

const ACTION_OPTIONS = (['call', 'message', 'visit', 'prayer', 'bible_study'] as const).map((a) => ({
  value: a,
  label: FOLLOW_UP_ACTION_LABELS[a],
}));

function PersonDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const { activeChurch } = useChurch();
  const { isAdmin, can } = usePermissions();
  const { isPhone } = useResponsive();
  const churchId = activeChurch?.id;
  const [sheet, setSheet] = useState<Sheet>(null);
  const [tab, setTab] = useState<'followups' | 'infos' | 'journal'>('followups');

  const personQuery = useQuery({
    queryKey: qk.person(churchId, id),
    queryFn: () => getPersonDetail(churchId!, id!),
    enabled: Boolean(churchId && id),
  });
  const person = personQuery.data;
  const consents = person?.consents ?? [];
  const isAnonymized = Boolean(person?.anonymized_at || person?.follow_up_status === 'to_delete');
  const stopped = isAnonymized || person?.follow_up_status === 'stopped_by_person';
  const consentState = stopped ? 'revoked' : getConsentState(consents);
  const latestConsent = getLatestConsent(consents);
  const allowed = stopped ? [] : getAllowedChannels(consents);
  const showPhone = allowsPhone(allowed);
  const showEmail = allowed.includes('email');
  const canSchedule = can('followups.create') && !stopped && canScheduleFollowUp(consents, person?.follow_up_status);
  const canEdit = Boolean(person && user && (isAdmin || person.recorded_by === user.id || person.assigned_to === user.id));
  const invalidate = peopleRelatedKeys(churchId);

  // ------------------------------------------------------------------
  // FORMULAIRES
  // ------------------------------------------------------------------
  const followForm = useForm<FollowUpFormData>({
    resolver: zodResolver(followUpSchema),
    defaultValues: { actionType: 'call', scheduledDate: toDateInput(addDays(new Date(), 1)), scheduledTime: '10:00', notes: '' },
  });
  const consentForm = useForm<GiveConsentFormData>({
    resolver: zodResolver(giveConsentSchema),
    defaultValues: { channels: [], confirmed: false as unknown as true },
  });
  const revokeForm = useForm<{ reason?: string }>({ resolver: zodResolver(revokeConsentSchema), defaultValues: { reason: '' } });
  const completeForm = useForm<{ resultNotes: string }>({ resolver: zodResolver(completeFollowUpSchema), defaultValues: { resultNotes: '' } });
  const editForm = useForm<PersonEditFormData>({ resolver: zodResolver(personEditSchema) });

  // ------------------------------------------------------------------
  // MUTATIONS
  // ------------------------------------------------------------------
  const scheduleMutation = useAppMutation({
    permission: 'followups.create',
    mutationFn: async (data: FollowUpFormData) => {
      if (!user || !churchId || !person) throw new Error('Contexte invalide');
      const iso = combineDateTime(data.scheduledDate, data.scheduledTime);
      if (!iso) throw new Error('Date ou heure invalide.');
      return createFollowUp({
        churchId,
        personId: person.id,
        assignedTo: person.assigned_to ?? user.id,
        actionType: data.actionType,
        scheduledDate: iso,
        notes: data.notes,
        consents,
        personStatus: person.follow_up_status,
      });
    },
    successMessage: 'Suivi planifié',
    invalidate,
    onSuccess: () => {
      setSheet(null);
      followForm.reset();
    },
  });

  const giveConsentMutation = useAppMutation({
    mutationFn: async (data: GiveConsentFormData) => {
      if (!user || !churchId || !person) throw new Error('Contexte invalide');
      return giveContactConsent({ churchId, personId: person.id, userId: user.id, channels: data.channels as ContactChannel[] });
    },
    successMessage: 'Consentement enregistré',
    successDetail: 'Accord explicite horodaté. Il reste révocable à tout moment.',
    invalidate,
    onSuccess: () => {
      setSheet(null);
      consentForm.reset({ channels: [], confirmed: false as unknown as true });
    },
  });

  const revokeMutation = useAppMutation({
    mutationFn: async (reason?: string) => {
      if (!churchId || !person || !latestConsent) throw new Error('Aucun consentement actif');
      await revokeContactConsent({ churchId, personId: person.id, consentId: latestConsent.id, reason });
    },
    successMessage: 'Consentement retiré',
    successDetail: 'Tous les suivis en attente ont été annulés. Aucun contact ne sera plus proposé.',
    invalidate,
    onSuccess: () => {
      setSheet(null);
      revokeForm.reset();
    },
  });

  const completeMutation = useAppMutation({
    mutationFn: async (vars: { followUp: FollowUp; resultNotes: string }) => {
      if (!churchId) throw new Error('Contexte invalide');
      await completeFollowUp({ churchId, followUp: vars.followUp, resultNotes: vars.resultNotes });
    },
    successMessage: 'Suivi marqué comme réalisé',
    invalidate,
    onSuccess: () => {
      setSheet(null);
      completeForm.reset();
    },
  });

  const cancelMutation = useAppMutation({
    mutationFn: async (followUpId: string) => cancelFollowUp(churchId!, followUpId),
    successMessage: 'Suivi annulé',
    invalidate,
  });

  const editMutation = useAppMutation({
    permission: 'people.edit',
    mutationFn: async (data: PersonEditFormData) => {
      if (!churchId || !person) throw new Error('Contexte invalide');
      return updatePerson(churchId, person.id, {
        firstName: data.firstName ?? '',
        lastName: data.lastName ?? '',
        generalArea: data.generalArea ?? '',
        notes: data.notes ?? '',
        // Coordonnées uniquement conservées sous consentement actif.
        phone: showPhone ? data.phone ?? '' : '',
        email: showEmail ? data.email ?? '' : '',
      });
    },
    successMessage: 'Fiche mise à jour',
    invalidate,
    onSuccess: () => setSheet(null),
  });

  const assignMutation = useAppMutation({
    mutationFn: async () => updatePerson(churchId!, person!.id, { assignedTo: user!.id }),
    successMessage: 'Vous êtes responsable de ce suivi',
    invalidate,
  });

  const anonymizeMutation = useAppMutation({
    mutationFn: async () => anonymizePerson({ churchId: churchId!, personId: person!.id }),
    successMessage: 'Données anonymisées',
    successDetail: 'Les coordonnées et les notes ont été effacées.',
    invalidate,
  });

  // ------------------------------------------------------------------
  // CONTACT (uniquement si consentement actif ET canal autorisé)
  // ------------------------------------------------------------------
  const phone = sanitizePhone(person?.phone);
  const openLink = async (url: string) => {
    try {
      const ok = await Linking.canOpenURL(url);
      if (!ok && !url.startsWith('http')) throw new Error('unsupported');
      await Linking.openURL(url);
    } catch {
      toast.error('Action indisponible', "Cet appareil ne peut pas ouvrir ce type de lien.");
    }
  };
  const contactButtons = useMemo(() => {
    if (consentState !== 'active') return [];
    const buttons: Array<{ key: ContactChannel; label: string; icon: React.ReactNode; onPress: () => void }> = [];
    if (allowed.includes('call') && phone)
      buttons.push({ key: 'call', label: 'Appeler', icon: <Phone size={18} color={colors.textPrimary} strokeWidth={iconStroke.regular} />, onPress: () => openLink(`tel:${phone}`) });
    if (allowed.includes('sms') && phone)
      buttons.push({ key: 'sms', label: 'SMS', icon: <MessageSquare size={18} color={colors.textPrimary} strokeWidth={iconStroke.regular} />, onPress: () => openLink(`sms:${phone}`) });
    if (allowed.includes('whatsapp') && phone)
      buttons.push({
        key: 'whatsapp',
        label: 'WhatsApp',
        icon: <MessageCircle size={18} color={colors.textPrimary} strokeWidth={iconStroke.regular} />,
        onPress: () => openLink(`https://wa.me/${phone.replace('+', '')}`),
      });
    if (allowed.includes('email') && person?.email)
      buttons.push({ key: 'email', label: 'E-mail', icon: <Mail size={18} color={colors.textPrimary} strokeWidth={iconStroke.regular} />, onPress: () => openLink(`mailto:${person.email}`) });
    return buttons;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consentState, allowed.join(','), phone, person?.email]);

  // ------------------------------------------------------------------
  // RENDU
  // ------------------------------------------------------------------
  if (personQuery.isLoading) {
    return (
      <ScreenContainer>
        <DetailHeader title="Fiche" fallbackHref="/(app)/(tabs)/people" />
        <StateFeedback type="loading" skeletonCount={4} />
      </ScreenContainer>
    );
  }

  if (personQuery.isError || !person) {
    return (
      <ScreenContainer>
        <DetailHeader title="Fiche introuvable" fallbackHref="/(app)/(tabs)/people" />
        <StateFeedback
          type="error"
          title={personQuery.isError ? 'Chargement impossible' : 'Fiche introuvable'}
          message={personQuery.isError ? toUserMessage(personQuery.error) : "Cette fiche n'existe pas ou n'appartient pas à votre église."}
          onRetry={() => personQuery.refetch()}
        />
      </ScreenContainer>
    );
  }

  const followUps = person.follow_ups ?? [];
  const pending = followUps.filter((f) => f.status === 'pending');
  const history = followUps.filter((f) => f.status !== 'pending');
  const openConsent = () => {
    consentForm.reset({ channels: allowed, confirmed: false as unknown as true });
    setSheet('consent');
  };

  const openEdit = () => {
    editForm.reset({
      firstName: person.first_name ?? '',
      lastName: person.last_name ?? '',
      phone: showPhone ? person.phone ?? '' : '',
      email: showEmail ? person.email ?? '' : '',
      generalArea: person.general_area ?? '',
      notes: person.notes ?? '',
    });
    setSheet('edit');
  };

  const completedCount = history.filter((f) => f.status === 'completed').length;
  const ic = (Comp: typeof Phone, color: string = colors.textSecondary, size = 20) => <Comp size={size} color={color} strokeWidth={iconStroke.regular} />;
  const openSchedule = () => {
    const firstAllowed = ACTION_OPTIONS.find((o) => isActionAllowed(consents, o.value))?.value ?? 'prayer';
    followForm.reset({ actionType: firstAllowed, scheduledDate: toDateInput(addDays(new Date(), 1)), scheduledTime: '10:00', notes: '' });
    setSheet('followup');
  };

  return (
    <ScreenContainer scrollable onRefresh={() => personQuery.refetch()} refreshing={personQuery.isRefetching}>
      <View style={styles.page}>
        <DetailHeader
          title={personDisplayName(person)}
          fallbackHref="/(app)/(tabs)/people"
          right={
            canEdit && !isAnonymized ? (
              <IconButton
                icon={<Pencil size={22} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
                onPress={openEdit}
                accessibilityLabel="Modifier la fiche"
              />
            ) : undefined
          }
        />

        {/* EN-TÊTE PROFIL : anneau dégradé = consentement actif */}
        <ProfileHero
          avatar={
            <GradientRing size={92} thickness={3} gap={3} colors={consentState === 'active' ? 'story' : 'seen'}>
              <GradientAvatar name={personDisplayName(person)} size={80} />
            </GradientRing>
          }
          title={personDisplayName(person)}
          subtitle={`Rencontrée le ${formatDate(person.created_at)} · par ${displayName(person.recorder)}`}
          counters={[
            { key: 'pending', label: 'À venir', value: pending.length, onPress: () => setTab('followups') },
            { key: 'done', label: 'Réalisés', value: completedCount, onPress: () => setTab('followups') },
            { key: 'channels', label: 'Canaux', value: consentState === 'active' ? allowed.length : 0, onPress: () => setTab('journal') },
          ]}
          badges={
            <>
              <Badge
                label={FOLLOW_UP_STATUS_LABELS[person.follow_up_status] ?? person.follow_up_status}
                variant={FOLLOW_UP_STATUS_VARIANTS[person.follow_up_status] ?? 'default'}
              />
              {person.assignee ? <Badge label={`Suivi par ${displayName(person.assignee)}`} variant="primary" /> : null}
            </>
          }
          actions={
            contactButtons.length > 0 || canSchedule || (canEdit && !isAnonymized) ? (
              <>
                {contactButtons.map((b) => (
                  <Button
                    key={b.key}
                    title={b.label}
                    icon={b.icon}
                    size="sm"
                    variant="outline"
                    onPress={b.onPress}
                    accessibilityLabel={`${b.label} ${personDisplayName(person)}`}
                    style={styles.actionBtn}
                  />
                ))}
                {canSchedule ? (
                  <Button
                    title="Planifier"
                    size="sm"
                    variant="primary"
                    icon={<CalendarPlus size={18} color={colors.textWhite} strokeWidth={iconStroke.regular} />}
                    onPress={openSchedule}
                    style={styles.actionBtn}
                  />
                ) : null}
                {canEdit && !isAnonymized ? <Button title="Modifier" size="sm" variant="outline" onPress={openEdit} style={styles.actionBtn} /> : null}
              </>
            ) : undefined
          }
        />

        {/* CONSENTEMENT (toujours visible : règle éthique centrale) */}
        {consentState === 'active' ? (
          <SoftCard tone="success">
            <View style={styles.consentHeader}>
              {ic(ShieldCheck, colors.success, 22)}
              <Text style={[styles.consentTitle, { color: colors.success }]}>Consentement actif</Text>
            </View>
            <Text style={styles.consentMeta}>Accordé le {formatDateTime(latestConsent?.consented_at ?? latestConsent?.created_at)}</Text>
            <View style={styles.channelRow}>
              {allowed.map((c) => (
                <Badge key={c} label={CHANNEL_LABELS[c]} variant="success" />
              ))}
            </View>
            {allowed.includes('visit') && <InfoRow icon={ic(Home)} text="Visite acceptée — à convenir via un suivi planifié." />}
            {showPhone && !phone && <Text style={styles.consentMeta}>Numéro de téléphone manquant.</Text>}
            {showEmail && !person.email && <Text style={styles.consentMeta}>Adresse e-mail manquante.</Text>}
            {canEdit && (
              <Button title="Modifier les canaux" variant="outline" size="sm" onPress={openConsent} style={styles.inlineBtn} />
            )}
            {canEdit && (
              <Button
                title="Retirer le consentement"
                variant="ghost"
                size="sm"
                icon={<ShieldOff size={18} color={colors.error} strokeWidth={iconStroke.regular} />}
                textStyle={{ color: colors.error }}
                onPress={() => { revokeForm.reset(); setSheet('revoke'); }}
                style={styles.inlineBtn}
              />
            )}
          </SoftCard>
        ) : isAnonymized ? (
          <SoftCard tone="muted">
            <Text style={styles.consentTitle}>Fiche anonymisée</Text>
            <Text style={styles.consentMeta}>Les données identifiantes ont été effacées. Aucun contact ne peut être repris.</Text>
          </SoftCard>
        ) : consentState === 'revoked' ? (
          <SoftCard tone="error">
            <View style={styles.consentHeader}>
              {ic(ShieldOff, colors.error, 22)}
              <Text style={[styles.consentTitle, { color: colors.error }]}>Consentement retiré</Text>
            </View>
            <Text style={styles.consentMeta}>
              Le {formatDateTime(latestConsent?.revoked_at)}
              {(latestConsent as any)?.revocation_reason ? ` — ${(latestConsent as any).revocation_reason}` : ''}
            </Text>
            <Text style={styles.blockedText}>
              Aucun contact, aucune relance et aucun suivi ne sont possibles. Respectez la décision de la personne.
            </Text>
            {canEdit && !isAnonymized && (
              <Button
                title="Nouvel accord"
                variant="outline"
                size="sm"
                onPress={openConsent}
                style={[styles.inlineBtn, { marginTop: spacing.md }]}
              />
            )}
          </SoftCard>
        ) : (
          <SoftCard tone="muted">
            <View style={styles.consentHeader}>
              {ic(ShieldQuestion, colors.textSecondary, 22)}
              <Text style={styles.consentTitle}>Simple rencontre</Text>
            </View>
            <Text style={styles.consentMeta}>
              La personne n'a pas donné son accord pour être recontactée : aucun suivi personnel ne peut être planifié.
            </Text>
            {canEdit && !isAnonymized && (
              <Button
                title="Enregistrer son consentement explicite"
                variant="primary"
                size="sm"
                icon={<ShieldCheck size={18} color={colors.textWhite} strokeWidth={iconStroke.regular} />}
                onPress={openConsent}
                style={[styles.inlineBtn, { marginTop: spacing.md }]}
              />
            )}
          </SoftCard>
        )}

        <ContentTabs
          tabs={[
            { key: 'followups', label: 'Suivis', Icon: CalendarClock, count: pending.length },
            { key: 'infos', label: 'Infos', Icon: UserRound },
            { key: 'journal', label: 'Journal', Icon: History, count: consents.length },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'followups' ? (
          <View>
            {pending.length === 0 ? (
              <Text style={[styles.muted, styles.emptyLine]}>Aucun suivi en attente.</Text>
            ) : (
              pending.map((f) => {
                const late = new Date(f.scheduled_date).getTime() < Date.now();
                return (
                  <View key={f.id} style={styles.followItem}>
                    <View style={[styles.followIcon, late && { backgroundColor: colors.errorLight }]}>
                      {ic(CalendarClock, late ? colors.error : colors.primary, 20)}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.followTitle}>{FOLLOW_UP_ACTION_LABELS[f.action_type]}</Text>
                      <Text style={[styles.followMeta, late && { color: colors.error }]}>
                        {formatDateTime(f.scheduled_date)} · {relativeDay(f.scheduled_date)}
                      </Text>
                      {f.result_notes ? <Text style={styles.followNotes} numberOfLines={2}>{f.result_notes}</Text> : null}
                    </View>
                    <IconButton
                      icon={<CheckCircle2 size={24} color={colors.success} strokeWidth={iconStroke.regular} />}
                      onPress={() => {
                        completeForm.reset({ resultNotes: '' });
                        setSheet({ complete: f });
                      }}
                      accessibilityLabel="Marquer comme réalisé"
                    />
                    <IconButton
                      icon={<XCircle size={24} color={colors.error} strokeWidth={iconStroke.regular} />}
                      onPress={async () => {
                        const ok = await confirmAction({ title: 'Annuler ce suivi ?', confirmLabel: 'Annuler le suivi', destructive: true });
                        if (ok) cancelMutation.submit(f.id);
                      }}
                      accessibilityLabel="Annuler ce suivi"
                    />
                  </View>
                );
              })
            )}
            {canSchedule ? (
              <Button
                title="Planifier un suivi"
                icon={<CalendarPlus size={18} color={colors.textWhite} strokeWidth={iconStroke.regular} />}
                onPress={openSchedule}
                fullWidth
                style={{ marginTop: spacing.md }}
              />
            ) : (
              <Text style={[styles.muted, { marginTop: spacing.sm }]}>Planification impossible sans consentement actif.</Text>
            )}
            {!person.assigned_to && canSchedule && user && (
              <Button
                title="Je m'occupe de ce suivi"
                variant="outline"
                icon={<UserCheck size={18} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
                onPress={() => assignMutation.submit()}
                loading={assignMutation.isPending}
                fullWidth
                style={{ marginTop: spacing.sm }}
              />
            )}

            {history.length > 0 && (
              <>
                <SectionTitle title="Historique des actions" />
                {history.map((f) => (
                  <View key={f.id} style={styles.historyItem}>
                    {ic(History)}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.followTitle}>
                        {FOLLOW_UP_ACTION_LABELS[f.action_type]} · {formatDate(f.completed_at ?? f.scheduled_date)}
                      </Text>
                      {f.result_notes ? <Text style={styles.followNotes}>{f.result_notes}</Text> : null}
                    </View>
                    <Badge label={FOLLOW_UP_STATE_LABELS[f.status]} variant={FOLLOW_UP_STATE_VARIANTS[f.status]} />
                  </View>
                ))}
              </>
            )}
          </View>
        ) : tab === 'infos' ? (
          <View>
            <View style={styles.infoList}>
              {person.general_area ? <InfoLine icon={ic(MapPin)} label="Zone générale" value={person.general_area} /> : null}
              {person.campaign ? (
                <PressableScale
                  onPress={() => router.push(`/(app)/campaign/${person.campaign!.id}`)}
                  accessibilityRole="link"
                  accessibilityLabel={`Campagne ${person.campaign.title}`}
                  style={styles.infoLine}
                >
                  {ic(Megaphone, colors.primary)}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.infoLabel}>Campagne</Text>
                    <Text style={[styles.infoValue, { color: colors.primary }]}>{person.campaign.title}</Text>
                  </View>
                  <ChevronRight size={20} color={colors.textMuted} strokeWidth={iconStroke.regular} />
                </PressableScale>
              ) : null}
              {showPhone && person.phone ? <InfoLine icon={ic(Phone)} label="Téléphone" value={person.phone} /> : null}
              {showEmail && person.email ? <InfoLine icon={ic(Mail)} label="E-mail" value={person.email} /> : null}
              {person.notes ? <InfoLine icon={ic(StickyNote)} label="Notes factuelles" value={person.notes} /> : null}
              {!person.general_area && !person.notes && !person.campaign ? (
                <Text style={[styles.muted, styles.emptyLine]}>Aucune information complémentaire.</Text>
              ) : null}
            </View>

            {!isAnonymized && activeChurch ? (
              <PersonMessagesCard
                churchId={activeChurch.id}
                personId={person.id}
                personName={personDisplayName(person)}
                linked={Boolean(person.account_linked)}
                consentActive={consentState === 'active'}
              />
            ) : null}

            {(isAdmin || person.recorded_by === user?.id) && !isAnonymized && (
              <SoftCard style={{ marginTop: spacing.xl }}>
                <Text style={styles.cardTitle}>Protection des données</Text>
                <Text style={styles.muted}>
                  À la demande de la personne, ses données identifiantes peuvent être effacées immédiatement. Cette action est irréversible.
                </Text>
                <Button
                  title="Effacer les données personnelles"
                  variant="destructive"
                  size="sm"
                  icon={<Trash2 size={18} color={colors.textWhite} strokeWidth={iconStroke.regular} />}
                  loading={anonymizeMutation.isPending}
                  onPress={async () => {
                    const ok = await confirmAction({
                      title: 'Effacer les données de cette personne ?',
                      message: 'Nom, coordonnées, zone et notes seront supprimés. Le consentement sera retiré. Action irréversible.',
                      confirmLabel: 'Effacer',
                      destructive: true,
                    });
                    if (ok) anonymizeMutation.submit();
                  }}
                  style={[styles.inlineBtn, { marginTop: spacing.md }]}
                />
              </SoftCard>
            )}
          </View>
        ) : (
          <View>
            {consents.length === 0 ? (
              <Text style={[styles.muted, styles.emptyLine]}>Aucun consentement enregistré pour cette personne.</Text>
            ) : (
              <SectionTitle title="Journal du consentement" />
            )}
            {consents.map((c) => (
              <View key={c.id} style={styles.historyItem}>
                {c.revoked_at ? ic(ShieldOff, colors.error) : ic(ShieldCheck, colors.success)}
                <Text style={[styles.followNotes, { flex: 1, marginTop: 0 }]}>
                  {c.revoked_at
                    ? `Retiré le ${formatDateTime(c.revoked_at)}${c.revocation_reason ? ` (${c.revocation_reason})` : ''}`
                    : `Accordé le ${formatDateTime(c.consented_at ?? c.created_at)} · ${(c.channels_authorized ?? [])
                        .map((ch) => CHANNEL_LABELS[ch as ContactChannel] ?? ch)
                        .join(', ')}`}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* ---------------- FEUILLES ---------------- */}
      <FormSheet
        visible={canSchedule && sheet === 'followup'}
        title="Planifier un suivi"
        subtitle={`Avec ${personDisplayName(person)} — uniquement par les canaux acceptés.`}
        onClose={() => setSheet(null)}
        busy={scheduleMutation.isPending}
        footer={
          <Button
            title="Planifier"
            onPress={followForm.handleSubmit((d) => scheduleMutation.submit(d))}
            loading={scheduleMutation.isPending}
            fullWidth
          />
        }
      >
        <Text style={sheetFieldLabel.label}>Type d'action</Text>
        <Controller
          control={followForm.control}
          name="actionType"
          render={({ field: { value, onChange } }) => (
            <ChipGroup
              options={ACTION_OPTIONS.filter((o) => isActionAllowed(consents, o.value))}
              value={value}
              onChange={onChange}
              accessibilityLabel="Type d'action"
            />
          )}
        />
        <Text style={[sheetFieldLabel.label, { marginTop: spacing.md }]}>Date</Text>
        <Controller
          control={followForm.control}
          name="scheduledDate"
          render={({ field: { value, onChange, onBlur } }) => (
            <>
              <DateQuickPicker value={value} onChange={onChange} />
              <View style={styles.row2}>
                <Input label="Date (AAAA-MM-JJ)" value={value} onChangeText={onChange} onBlur={onBlur} error={followForm.formState.errors.scheduledDate?.message} containerStyle={styles.row2Item} />
                <Controller
                  control={followForm.control}
                  name="scheduledTime"
                  render={({ field: t }) => (
                    <Input label="Heure (HH:MM)" value={t.value} onChangeText={t.onChange} onBlur={t.onBlur} error={followForm.formState.errors.scheduledTime?.message} containerStyle={styles.row2Item} keyboardType="numbers-and-punctuation" />
                  )}
                />
              </View>
            </>
          )}
        />
        <Controller
          control={followForm.control}
          name="notes"
          render={({ field: { value, onChange, onBlur } }) => (
            <Input label="Objet (facultatif)" placeholder="Ex : prendre des nouvelles, inviter au culte…" value={value ?? ''} onChangeText={onChange} onBlur={onBlur} multiline error={followForm.formState.errors.notes?.message} />
          )}
        />
      </FormSheet>

      <FormSheet
        visible={sheet === 'consent'}
        title={consentState === 'active' ? "Modifier les canaux" : "Consentement explicite"}
        subtitle={consentState === 'active'
          ? "Ce nouvel accord remplace le précédent. Les suivis devenus incompatibles seront annulés."
          : "À recueillir directement auprès de la personne."}
        onClose={() => setSheet(null)}
        busy={giveConsentMutation.isPending}
        footer={
          <Button
            title="Enregistrer le consentement"
            onPress={consentForm.handleSubmit((d) => giveConsentMutation.submit(d))}
            loading={giveConsentMutation.isPending}
            fullWidth
          />
        }
      >
        <Text style={sheetFieldLabel.label}>Canaux de contact acceptés *</Text>
        <Controller
          control={consentForm.control}
          name="channels"
          render={({ field: { value, onChange } }) => (
            <ChipGroup multiple options={CONTACT_CHANNELS.map((c) => ({ value: c, label: CHANNEL_LABELS[c] }))} value={value} onChange={onChange} />
          )}
        />
        {consentForm.formState.errors.channels?.message ? <Text style={styles.error}>{consentForm.formState.errors.channels.message}</Text> : null}
        <Controller
          control={consentForm.control}
          name="confirmed"
          render={({ field: { value, onChange } }) => (
            <PressableScale
              onPress={() => onChange(!value)}
              style={styles.checkRow}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: Boolean(value) }}
            >
              {value ? <CheckCircle2 size={24} color={colors.primary} strokeWidth={iconStroke.active} /> : <View style={styles.checkEmpty} />}
              <Text style={styles.checkText}>
                Je confirme que la personne a donné son accord explicite et qu'elle sait pouvoir le retirer à tout moment.
              </Text>
            </PressableScale>
          )}
        />
        {consentForm.formState.errors.confirmed?.message ? <Text style={styles.error}>{consentForm.formState.errors.confirmed.message}</Text> : null}
      </FormSheet>

      <FormSheet
        visible={sheet === 'revoke'}
        title="Retirer le consentement"
        subtitle="Effet immédiat : plus aucun contact ni relance."
        onClose={() => setSheet(null)}
        busy={revokeMutation.isPending}
        footer={
          <Button
            title="Confirmer le retrait"
            variant="destructive"
            onPress={revokeForm.handleSubmit((d) => revokeMutation.submit(d.reason))}
            loading={revokeMutation.isPending}
            fullWidth
          />
        }
      >
        <Controller
          control={revokeForm.control}
          name="reason"
          render={({ field: { value, onChange, onBlur } }) => (
            <Input label="Motif (facultatif)" placeholder="Ex : ne souhaite plus être contactée" value={value ?? ''} onChangeText={onChange} onBlur={onBlur} multiline error={revokeForm.formState.errors.reason?.message} />
          )}
        />
        <Text style={styles.muted}>Les suivis en attente seront automatiquement annulés.</Text>
      </FormSheet>

      <FormSheet
        visible={typeof sheet === 'object' && sheet !== null}
        title="Suivi réalisé"
        subtitle="Consignez un résultat factuel et non sensible."
        onClose={() => setSheet(null)}
        busy={completeMutation.isPending}
        footer={
          <Button
            title="Valider"
            onPress={completeForm.handleSubmit((d) => {
              if (typeof sheet === 'object' && sheet) completeMutation.submit({ followUp: sheet.complete, resultNotes: d.resultNotes });
            })}
            loading={completeMutation.isPending}
            fullWidth
          />
        }
      >
        <Controller
          control={completeForm.control}
          name="resultNotes"
          render={({ field: { value, onChange, onBlur } }) => (
            <Input label="Résultat *" placeholder="Ex : appel effectué, souhaite venir dimanche" value={value} onChangeText={onChange} onBlur={onBlur} multiline error={completeForm.formState.errors.resultNotes?.message} />
          )}
        />
      </FormSheet>

      <FormSheet
        visible={sheet === 'edit'}
        title="Modifier la fiche"
        onClose={() => setSheet(null)}
        busy={editMutation.isPending}
        footer={<Button title="Enregistrer" onPress={editForm.handleSubmit((d) => editMutation.submit(d))} loading={editMutation.isPending} fullWidth />}
      >
        {(['firstName', 'lastName'] as const).map((name) => (
          <Controller
            key={name}
            control={editForm.control}
            name={name}
            render={({ field: { value, onChange, onBlur } }) => (
              <Input
                label={name === 'firstName' ? 'Prénom' : 'Nom'}
                value={value ?? ''}
                onChangeText={onChange}
                onBlur={onBlur}
                error={editForm.formState.errors[name]?.message}
              />
            )}
          />
        ))}
        <Controller
          control={editForm.control}
          name="generalArea"
          render={({ field: { value, onChange } }) => (
            <CityPicker
              optional
              label="Zone générale"
              placeholder="Ville, quartier, marché…"
              sheetTitle="Zone générale"
              country={activeChurch?.country}
              value={value ?? ''}
              onChange={onChange}
              error={editForm.formState.errors.generalArea?.message}
            />
          )}
        />
        {consentState === 'active' ? (
          <>
            {showPhone && (
              <Controller
                control={editForm.control}
                name="phone"
                render={({ field: { value, onChange, onBlur } }) => (
                  <Input label="Téléphone" keyboardType="phone-pad" value={value ?? ''} onChangeText={onChange} onBlur={onBlur} error={editForm.formState.errors.phone?.message} />
                )}
              />
            )}
            {showEmail && (
              <Controller
                control={editForm.control}
                name="email"
                render={({ field: { value, onChange, onBlur } }) => (
                  <Input label="E-mail" keyboardType="email-address" autoCapitalize="none" value={value ?? ''} onChangeText={onChange} onBlur={onBlur} error={editForm.formState.errors.email?.message} />
                )}
              />
            )}
          </>
        ) : (
          <Text style={[styles.muted, { marginBottom: spacing.md }]}>Les coordonnées ne peuvent être conservées sans consentement actif.</Text>
        )}
        <Controller
          control={editForm.control}
          name="notes"
          render={({ field: { value, onChange, onBlur } }) => (
            <Input label="Notes factuelles" value={value ?? ''} onChangeText={onChange} onBlur={onBlur} multiline error={editForm.formState.errors.notes?.message} />
          )}
        />
      </FormSheet>
    </ScreenContainer>
  );
}

const InfoLine: React.FC<{ icon: React.ReactNode; label: string; value: string }> = ({ icon, label, value }) => (
  <View style={styles.infoLine} accessible accessibilityLabel={`${label} : ${value}`}>
    {icon}
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  </View>
);

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingBottom: spacing.xxl },
  actionBtn: { flexGrow: 1, flexBasis: 96 },
  inlineBtn: { alignSelf: 'flex-start', marginTop: spacing.sm },
  consentHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  consentTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.textPrimary },
  consentMeta: { ...typography.bodySecondary, marginTop: 6 },
  blockedText: { ...typography.body, color: colors.error, marginTop: spacing.sm, fontSize: 14 },
  channelRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.sm },
  cardTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary, marginBottom: 4 },
  muted: { ...typography.bodySecondary },
  emptyLine: { textAlign: 'center', paddingVertical: spacing.xl },
  infoList: { marginTop: spacing.sm },
  infoLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  infoLabel: { ...typography.caption, fontSize: 12 },
  infoValue: { ...typography.body, fontSize: 15, marginTop: 1 },
  followItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    minHeight: 64,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  followIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  followTitle: { fontFamily: fonts.semiBold, fontSize: 15, color: colors.textPrimary },
  followMeta: { ...typography.bodySecondary, marginTop: 2 },
  followNotes: { ...typography.bodySecondary, marginTop: 2 },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  row2: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.sm },
  row2Item: { flexGrow: 1, flexBasis: 130 },
  error: { ...typography.caption, fontSize: 12, color: colors.error, marginTop: 6 },
  checkRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', marginTop: spacing.lg, minHeight: 44 },
  checkEmpty: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.textMuted },
  checkText: { ...typography.body, flex: 1, fontSize: 14 },
});

export default function GuardedPersonDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { activeChurch } = useChurch();
  const { user } = useAuth();
  return (
    <RequirePermission perm="people.view_own">
      <PersonDetailScreen key={`${user?.id}:${activeChurch?.id}:${id}`} />
    </RequirePermission>
  );
}
