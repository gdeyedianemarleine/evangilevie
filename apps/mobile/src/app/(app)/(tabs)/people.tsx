import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { PlusSquare, ShieldCheck, ShieldOff, ShieldQuestion, Lock, CalendarClock, UserSearch, ChevronRight } from '../../../components/icons';
import { useAuth } from '../../../hooks/useAuth';
import { useChurch } from '../../../hooks/useChurch';
import { usePermissions } from '../../../hooks/usePermissions';
import { qk, peopleRelatedKeys, useAppMutation } from '../../../hooks/queries';
import { EvangelizedPerson } from '../../../types/database.types';
import { getEvangelizedPeople, registerPersonWithConsent, getCampaigns, personDisplayName } from '../../../lib/supabaseData';
import { db } from '../../../lib/postgrest';
import { personSchema, PersonFormData } from '../../../lib/schemas';
import { CHANNEL_LABELS, CONTACT_CHANNELS, ContactChannel, getConsentState, ConsentLike } from '../../../lib/consent';
import { FOLLOW_UP_STATUS_LABELS, FOLLOW_UP_STATUS_VARIANTS, PERSON_STATUS_FILTERS } from '../../../lib/labels';
import { relativeDay } from '../../../lib/dates';
import { toUserMessage } from '../../../lib/errors';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { Header } from '../../../components/layout/Header';
import { IconButton } from '../../../components/ui/IconButton';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Badge } from '../../../components/ui/Badge';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { FormSheet, sheetFieldLabel } from '../../../components/ui/FormSheet';
import { CityPicker } from '../../../components/ui/CountryCityPicker';
import { SearchBar, ChipGroup, SwitchRow, Avatar } from '../../../components/ui/Controls';
import { AnimatedEntrance, PressableScale } from '../../../components/motion';
import { colors, typography, spacing, borderRadius, fonts, iconStroke } from '../../../lib/theme';
import { useResponsive } from '../../../lib/responsive';
import { RequirePermission } from '../../../components/layout/RequirePermission';

function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

const EMPTY_FORM: PersonFormData = {
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
  generalArea: '',
  notes: '',
  campaignId: '',
  groupId: '',
  consentGiven: false,
  channels: [],
};

function PeopleScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ new?: string; campaign?: string; status?: string; pick?: string }>();
  const { user } = useAuth();
  const { activeChurch } = useChurch();
  const { canRecordEncounter, peopleScope } = usePermissions();
  const { gutter, width } = useResponsive();
  const churchId = activeChurch?.id;
  const [sheetOpen, setSheetOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const debouncedSearch = useDebounced(search);
  const columns = width >= 1100 ? 3 : width >= 720 ? 2 : 1;

  useEffect(() => {
    if (params.new && canRecordEncounter) setSheetOpen(true);
  }, [params.new, canRecordEncounter]);

  // Filtre initial (ex. « À planifier » depuis le bouton de création de suivi).
  useEffect(() => {
    if (params.status && PERSON_STATUS_FILTERS.some((f) => f.value === params.status)) setStatus(params.status);
  }, [params.status, params.pick]);

  const filters = { search: debouncedSearch, status };
  const peopleQuery = useQuery({
    queryKey: qk.people(churchId, filters),
    queryFn: () => getEvangelizedPeople(churchId, filters),
    enabled: Boolean(churchId),
    placeholderData: (prev) => prev,
  });

  // États de consentement (lecture groupée, sans donnée sensible).
  const consentsQuery = useQuery({
    queryKey: ['people', churchId, 'consents'],
    queryFn: async () => {
      const { data, error } = await db
        .from<Array<ConsentLike & { person_id: string }>>('contact_consents')
        .select('person_id,consent_given,revoked_at,consented_at,created_at,channels_authorized')
        .eq('church_id', churchId!)
        .order('created_at', { ascending: false })
        .limit(2000);
      if (error) throw error;
      const map = new Map<string, ConsentLike[]>();
      (data || []).forEach((c) => map.set(c.person_id, [...(map.get(c.person_id) ?? []), c]));
      return map;
    },
    enabled: Boolean(churchId),
  });

  const campaignsQuery = useQuery({
    queryKey: qk.campaigns(churchId),
    queryFn: () => getCampaigns(churchId),
    enabled: Boolean(churchId) && sheetOpen,
  });

  const { control, handleSubmit, reset, watch, setValue, formState: { errors } } = useForm<PersonFormData>({
    resolver: zodResolver(personSchema),
    defaultValues: { ...EMPTY_FORM, campaignId: params.campaign ?? '' },
  });
  const consentGiven = watch('consentGiven');

  useEffect(() => {
    if (!consentGiven) {
      setValue('channels', []);
      setValue('phone', '');
      setValue('email', '');
    }
  }, [consentGiven, setValue]);

  const createPerson = useAppMutation({
    permission: 'people.create',
    mutationFn: async (data: PersonFormData) => {
      if (!user || !churchId) throw new Error('Contexte invalide');
      return registerPersonWithConsent({
        churchId,
        userId: user.id,
        firstName: data.firstName,
        lastName: data.lastName,
        phone: data.phone,
        email: data.email,
        generalArea: data.generalArea,
        notes: data.notes,
        campaignId: data.campaignId || null,
        groupId: data.groupId || null,
        consentGiven: data.consentGiven,
        channels: data.channels as ContactChannel[],
      });
    },
    successMessage: 'Rencontre enregistrée',
    successDetail: (res) =>
      res.consentId
        ? 'Consentement horodaté enregistré. Vous pouvez planifier un suivi.'
        : 'Aucun suivi ne sera proposé sans accord de la personne.',
    invalidate: peopleRelatedKeys(churchId),
    onSuccess: (res) => {
      setSheetOpen(false);
      reset(EMPTY_FORM);
      router.push(`/(app)/person/${res.person.id}`);
    },
  });

  const campaignOptions = useMemo(
    () => [
      { value: '', label: 'Aucune' },
      ...(campaignsQuery.data ?? [])
        .filter((c) => c.status !== 'cancelled')
        .slice(0, 12)
        .map((c) => ({ value: c.id, label: c.title })),
    ],
    [campaignsQuery.data],
  );

  // Défense en profondeur (la RLS ec_people_select reste l'autorité) : un membre simple
  // ne voit que les fiches qu'il a enregistrées ou qui lui sont confiées, même si le
  // serveur distant n'a pas encore reçu les politiques les plus strictes.
  const people = useMemo(() => {
    const rows = peopleQuery.data ?? [];
    if (peopleScope !== 'own' || !user) return rows;
    return rows.filter((p) => p.recorded_by === user.id || p.assigned_to === user.id);
  }, [peopleQuery.data, peopleScope, user]);

  // Vue people_directory : état fourni par le serveur ; sinon calcul local.
  const consentStateOf = (person: EvangelizedPerson) =>
    person.follow_up_status === 'stopped_by_person'
      ? 'revoked'
      : typeof person.consent_active === 'boolean'
        ? person.consent_active
          ? 'active'
          : getConsentState(consentsQuery.data?.get(person.id)) === 'revoked'
            ? 'revoked'
            : 'none'
        : getConsentState(consentsQuery.data?.get(person.id));

  const renderConsent = (person: EvangelizedPerson) => {
    const state = consentStateOf(person);
    if (state === 'active')
      return (
        <View style={styles.consentRow}>
          <ShieldCheck size={14} color={colors.success} />
          <Text style={[styles.consentText, { color: colors.success }]}>Consentement actif</Text>
        </View>
      );
    if (state === 'revoked')
      return (
        <View style={styles.consentRow}>
          <ShieldOff size={14} color={colors.error} />
          <Text style={[styles.consentText, { color: colors.error }]}>Consentement retiré — aucun contact</Text>
        </View>
      );
    return (
      <View style={styles.consentRow}>
        <ShieldQuestion size={14} color={colors.textSecondary} />
        <Text style={styles.consentText}>Simple rencontre (pas de suivi)</Text>
      </View>
    );
  };

  const header = (
    <View>
      <Header
        title="Personnes rencontrées"
        subtitle="Un accompagnement humain, respectueux et consenti"
        churchName={activeChurch?.name}
        rightAction={
          canRecordEncounter ? (
            <IconButton
              icon={<PlusSquare size={27} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
              onPress={() => setSheetOpen(true)}
              accessibilityLabel="Enregistrer une nouvelle rencontre"
            />
          ) : undefined
        }
      />
      {params.pick && status === 'to_plan' ? (
        <View style={styles.pickHint} accessibilityRole="summary">
          <CalendarClock size={20} color={colors.primary} strokeWidth={iconStroke.regular} />
          <Text style={styles.pickHintText}>
            Choisissez une personne ayant accepté d’être recontactée : le suivi se planifie depuis sa fiche.
          </Text>
        </View>
      ) : null}
      <SearchBar value={search} onChangeText={setSearch} placeholder="Rechercher un prénom, un nom, une zone…" />
      <ChipGroup
        options={PERSON_STATUS_FILTERS}
        value={status}
        onChange={setStatus}
        scrollable
        style={{ marginTop: spacing.md, marginBottom: spacing.md }}
        accessibilityLabel="Filtrer par statut de suivi"
      />
      {peopleQuery.isSuccess && (
        <Text style={styles.count}>
          {people.length} {people.length > 1 ? 'personnes' : 'personne'}
          {peopleQuery.isFetching ? ' · actualisation…' : ''}
        </Text>
      )}
    </View>
  );

  return (
    <ScreenContainer withPadding={false}>
      <FlatList
        key={`cols-${columns}`}
        data={peopleQuery.isLoading || peopleQuery.isError ? [] : people}
        numColumns={columns}
        keyExtractor={(item) => item.id}
        columnWrapperStyle={columns > 1 ? { gap: spacing.md } : undefined}
        contentContainerStyle={[styles.list, { paddingHorizontal: gutter }]}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={peopleQuery.isRefetching}
            onRefresh={() => {
              peopleQuery.refetch();
              consentsQuery.refetch();
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListEmptyComponent={
          peopleQuery.isLoading ? (
            <StateFeedback type="loading" skeletonCount={4} />
          ) : peopleQuery.isError ? (
            <StateFeedback type="error" message={toUserMessage(peopleQuery.error)} onRetry={() => peopleQuery.refetch()} />
          ) : (
            <StateFeedback
              type="empty"
              icon={<UserSearch size={32} color={colors.textPrimary} strokeWidth={1.6} />}
              title={search || status !== 'all' ? 'Aucun résultat' : 'Aucune rencontre enregistrée'}
              message={
                search || status !== 'all'
                  ? 'Modifiez la recherche ou les filtres.'
                  : "Enregistrez votre première rencontre en toute simplicité, dans le respect de la personne."
              }
              actionTitle={canRecordEncounter && !search ? 'Enregistrer une rencontre' : undefined}
              onAction={canRecordEncounter && !search ? () => setSheetOpen(true) : undefined}
            />
          )
        }
        renderItem={({ item, index }) => {
          const name = personDisplayName(item);
          const statusLabel = FOLLOW_UP_STATUS_LABELS[item.follow_up_status] ?? item.follow_up_status;
          return (
            <AnimatedEntrance direction="up" distance={8} delay={Math.min(index, 8) * 35} style={{ flex: 1 }}>
              <PressableScale
                onPress={() => router.push(`/(app)/person/${item.id}`)}
                scaleTo={0.985}
                style={styles.row}
                accessibilityRole="button"
                accessibilityLabel={`Fiche de ${name}, ${statusLabel}`}
              >
                {/* Anneau dégradé = consentement actif */}
                <Avatar name={name} size={50} ring={consentStateOf(item) === 'active' ? true : 'space'} />
                <View style={styles.rowBody}>
                  <Text style={styles.name} numberOfLines={1}>{name}</Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {item.general_area ? `${item.general_area} · ` : ''}
                    {relativeDay(item.created_at)}
                  </Text>
                  {renderConsent(item)}
                </View>
                <View style={styles.rowRight}>
                  <Badge label={statusLabel} variant={FOLLOW_UP_STATUS_VARIANTS[item.follow_up_status] ?? 'default'} />
                  <ChevronRight size={18} color={colors.textMuted} />
                </View>
              </PressableScale>
            </AnimatedEntrance>
          );
        }}
      />

      <FormSheet
        visible={sheetOpen}
        title="Nouvelle rencontre"
        subtitle="Ne collectez que le strict nécessaire."
        onClose={() => setSheetOpen(false)}
        busy={createPerson.isPending}
        footer={
          <>
            <Button title="Annuler" variant="outline" onPress={() => setSheetOpen(false)} style={{ flex: 1 }} disabled={createPerson.isPending} />
            <Button
              title="Enregistrer"
              onPress={handleSubmit((data) => createPerson.submit(data))}
              loading={createPerson.isPending}
              style={{ flex: 1 }}
            />
          </>
        }
      >
        <View style={styles.row2}>
          <Controller
            control={control}
            name="firstName"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input label="Prénom (si communiqué)" placeholder="Ex : David" value={value ?? ''} onBlur={onBlur} onChangeText={onChange} error={errors.firstName?.message} containerStyle={{ flex: 1 }} />
            )}
          />
          <Controller
            control={control}
            name="lastName"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input label="Nom (facultatif)" placeholder="—" value={value ?? ''} onBlur={onBlur} onChangeText={onChange} error={errors.lastName?.message} containerStyle={{ flex: 1 }} />
            )}
          />
        </View>
        <Controller
          control={control}
          name="generalArea"
          render={({ field: { onChange, onBlur, value } }) => (
            <CityPicker
              optional
              label="Zone générale (facultatif)"
              placeholder="Ville, quartier, marché…"
              sheetTitle="Zone générale"
              country={activeChurch?.country}
              value={value ?? ''}
              onChange={onChange}
              error={errors.generalArea?.message}
              helperText="Une zone générale suffit : jamais d’adresse précise."
            />
          )}
        />

        <View style={styles.consentCard}>
          <Controller
            control={control}
            name="consentGiven"
            render={({ field: { value, onChange } }) => (
              <SwitchRow
                title="La personne accepte d'être recontactée"
                subtitle="Accord explicite, horodaté et révocable à tout moment."
                value={value}
                onValueChange={onChange}
              />
            )}
          />
          {consentGiven ? (
            <>
              <Text style={sheetFieldLabel.label}>Canaux de contact acceptés *</Text>
              <Controller
                control={control}
                name="channels"
                render={({ field: { value, onChange } }) => (
                  <ChipGroup
                    multiple
                    options={CONTACT_CHANNELS.map((c) => ({ value: c, label: CHANNEL_LABELS[c] }))}
                    value={value}
                    onChange={onChange}
                    accessibilityLabel="Canaux de contact acceptés"
                  />
                )}
              />
              {errors.channels?.message ? <Text style={styles.error}>{errors.channels.message}</Text> : null}
              <View style={{ height: spacing.md }} />
              <Controller
                control={control}
                name="phone"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input label="Téléphone" placeholder="+225 07 00 00 00 00" keyboardType="phone-pad" value={value ?? ''} onBlur={onBlur} onChangeText={onChange} error={errors.phone?.message} />
                )}
              />
              <Controller
                control={control}
                name="email"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input label="E-mail (facultatif)" placeholder="—" keyboardType="email-address" autoCapitalize="none" value={value ?? ''} onBlur={onBlur} onChangeText={onChange} error={errors.email?.message} />
                )}
              />
            </>
          ) : (
            <View style={styles.privacyNote}>
              <Lock size={14} color={colors.textSecondary} />
              <Text style={styles.privacyText}>
                Sans accord, aucune coordonnée n'est conservée et aucun suivi ne pourra être planifié.
              </Text>
            </View>
          )}
          {errors.phone?.message && !consentGiven ? <Text style={styles.error}>{errors.phone.message}</Text> : null}
        </View>

        {campaignOptions.length > 1 && (
          <>
            <Text style={sheetFieldLabel.label}>Campagne associée</Text>
            <Controller
              control={control}
              name="campaignId"
              render={({ field: { value, onChange } }) => (
                <ChipGroup options={campaignOptions} value={value ?? ''} onChange={onChange} scrollable accessibilityLabel="Campagne associée" />
              )}
            />
            <View style={{ height: spacing.md }} />
          </>
        )}

        <Controller
          control={control}
          name="notes"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Notes factuelles (facultatif)"
              placeholder="Contexte de la rencontre, prochaine action convenue…"
              helperText="Pas de données sensibles (santé, opinions, famille…)."
              multiline
              numberOfLines={3}
              value={value ?? ''}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.notes?.message}
            />
          )}
        />
      </FormSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 120, flexGrow: 1 },
  count: { ...typography.caption, marginBottom: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 10,
    minHeight: 72,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  rowBody: { flex: 1, minWidth: 0 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  meta: { ...typography.bodySecondary, marginTop: 1 },
  pickHint: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  pickHintText: { ...typography.bodySecondary, color: colors.primaryDark, flex: 1 },
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  consentText: { ...typography.caption, fontSize: 12 },
  row2: { flexDirection: 'row', gap: spacing.md },
  consentCard: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  privacyNote: { flexDirection: 'row', gap: 6, alignItems: 'flex-start', marginTop: 4 },
  privacyText: { ...typography.bodySecondary, flex: 1 },
  error: { ...typography.caption, color: colors.error, marginTop: 6 },
});

export default function GuardedPeopleScreen() {
  return (
    <RequirePermission perm="people.view_own">
      <PeopleScreen />
    </RequirePermission>
  );
}
