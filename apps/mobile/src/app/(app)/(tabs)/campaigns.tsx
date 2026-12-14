import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { PlusSquare, MapPin, Clock, Target, Megaphone } from '../../../components/icons';
import { useAuth } from '../../../hooks/useAuth';
import { useChurch } from '../../../hooks/useChurch';
import { usePermissions } from '../../../hooks/usePermissions';
import { qk, useAppMutation } from '../../../hooks/queries';
import { getCampaigns, createCampaign } from '../../../lib/supabaseData';
import { campaignSchema, CampaignFormData } from '../../../lib/schemas';
import { combineDateTime, formatDateTime, relativeDay, toDateInput, addDays } from '../../../lib/dates';
import { CAMPAIGN_ACTIVITY_TYPES, CAMPAIGN_STATUS_LABELS, CAMPAIGN_STATUS_VARIANTS, activityTypeLabel } from '../../../lib/labels';
import { toUserMessage } from '../../../lib/errors';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { Header } from '../../../components/layout/Header';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Badge } from '../../../components/ui/Badge';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { FormSheet, sheetFieldLabel } from '../../../components/ui/FormSheet';
import { SearchBar, ChipGroup, DateQuickPicker, InfoRow, Avatar } from '../../../components/ui/Controls';
import { IconButton } from '../../../components/ui/IconButton';
import { AnimatedEntrance, PressableScale } from '../../../components/motion';
import { colors, typography, spacing, fonts, iconStroke } from '../../../lib/theme';
import { useResponsive } from '../../../lib/responsive';
import { RequirePermission } from '../../../components/layout/RequirePermission';

type Filter = 'upcoming' | 'in_progress' | 'completed' | 'draft' | 'all';

const defaultValues = (): CampaignFormData => ({
  title: '',
  description: '',
  activityType: 'evangelisation_rue',
  startDate: toDateInput(addDays(new Date(), 3)),
  startTime: '09:00',
  endDate: '',
  location: '',
  status: 'scheduled',
  targetEncounters: '',
});

function CampaignsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ new?: string }>();
  const { user } = useAuth();
  const { activeChurch } = useChurch();
  const { canCreateCampaign } = usePermissions();
  const { gutter, width } = useResponsive();
  const churchId = activeChurch?.id;
  const [sheetOpen, setSheetOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('upcoming');
  const columns = width >= 1100 ? 3 : width >= 720 ? 2 : 1;

  useEffect(() => {
    if (params.new && canCreateCampaign) setSheetOpen(true);
  }, [params.new, canCreateCampaign]);

  const query = useQuery({ queryKey: qk.campaigns(churchId), queryFn: () => getCampaigns(churchId), enabled: Boolean(churchId) });

  const { control, handleSubmit, reset, formState: { errors } } = useForm<CampaignFormData>({
    resolver: zodResolver(campaignSchema),
    defaultValues: defaultValues(),
  });

  const create = useAppMutation({
    permission: 'campaigns.create',
    mutationFn: async (data: CampaignFormData) => {
      if (!user || !churchId) throw new Error('Contexte invalide');
      const start = combineDateTime(data.startDate, data.startTime);
      if (!start) throw new Error('Date de début invalide.');
      return createCampaign({
        churchId,
        userId: user.id,
        title: data.title,
        description: data.description,
        location: data.location,
        activityType: data.activityType,
        startDate: start,
        endDate: data.endDate ? combineDateTime(data.endDate, '20:00') : null,
        status: data.status,
        targetEncounters: data.targetEncounters ? Number(data.targetEncounters) : null,
      });
    },
    successMessage: (c) => (c.status === 'draft' ? 'Brouillon enregistré' : 'Campagne planifiée'),
    invalidate: [qk.campaigns(churchId), ['church-stats', churchId]],
    onSuccess: (campaign) => {
      setSheetOpen(false);
      reset(defaultValues());
      router.push(`/(app)/campaign/${campaign.id}`);
    },
  });

  const campaigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (query.data ?? [])
      .filter((c) => {
        switch (filter) {
          case 'upcoming':
            return c.status === 'scheduled';
          case 'in_progress':
            return c.status === 'in_progress';
          case 'completed':
            return c.status === 'completed' || c.status === 'cancelled';
          case 'draft':
            return c.status === 'draft';
          default:
            return true;
        }
      })
      .filter((c) => !q || [c.title, c.location, c.description].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) =>
        filter === 'upcoming' || filter === 'in_progress'
          ? new Date(a.start_date).getTime() - new Date(b.start_date).getTime()
          : new Date(b.start_date).getTime() - new Date(a.start_date).getTime(),
      );
  }, [query.data, search, filter]);

  const counts = useMemo(() => {
    const all = query.data ?? [];
    return {
      upcoming: all.filter((c) => c.status === 'scheduled').length,
      in_progress: all.filter((c) => c.status === 'in_progress').length,
      draft: all.filter((c) => c.status === 'draft').length,
    };
  }, [query.data]);

  return (
    <ScreenContainer withPadding={false}>
      <FlatList
        key={`cols-${columns}`}
        data={query.isLoading || query.isError ? [] : campaigns}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? { gap: spacing.md } : undefined}
        keyExtractor={(c) => c.id}
        contentContainerStyle={[styles.list, { paddingHorizontal: gutter }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => query.refetch()} tintColor={colors.primary} colors={[colors.primary]} />}
        ListHeaderComponent={
          <View>
            <Header
              title="Campagnes & sorties"
              subtitle="Planifiez, vivez et faites le bilan de vos missions"
              churchName={activeChurch?.name}
              rightAction={
                canCreateCampaign ? (
                  <IconButton
                    icon={<PlusSquare size={27} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
                    onPress={() => setSheetOpen(true)}
                    accessibilityLabel="Planifier une campagne"
                  />
                ) : undefined
              }
            />
            <SearchBar value={search} onChangeText={setSearch} placeholder="Rechercher une campagne, un lieu…" />
            <ChipGroup
              scrollable
              options={[
                { value: 'upcoming', label: `Planifiées${counts.upcoming ? ` · ${counts.upcoming}` : ''}` },
                { value: 'in_progress', label: `En cours${counts.in_progress ? ` · ${counts.in_progress}` : ''}` },
                { value: 'completed', label: 'Terminées' },
                { value: 'draft', label: `Brouillons${counts.draft ? ` · ${counts.draft}` : ''}` },
                { value: 'all', label: 'Toutes' },
              ]}
              value={filter}
              onChange={setFilter}
              style={{ marginVertical: spacing.md }}
            />
          </View>
        }
        ListEmptyComponent={
          query.isLoading ? (
            <StateFeedback type="loading" skeletonCount={3} />
          ) : query.isError ? (
            <StateFeedback type="error" message={toUserMessage(query.error)} onRetry={() => query.refetch()} />
          ) : (
            <StateFeedback
              type="empty"
              icon={<Megaphone size={32} color={colors.textPrimary} strokeWidth={1.6} />}
              title="Aucune campagne"
              message={canCreateCampaign ? 'Organisez une sortie d’évangélisation pour votre communauté.' : 'Aucune campagne dans cette catégorie pour le moment.'}
              actionTitle={canCreateCampaign ? 'Planifier une campagne' : undefined}
              onAction={canCreateCampaign ? () => setSheetOpen(true) : undefined}
            />
          )
        }
        renderItem={({ item, index }) => {
          const goal = Number((item.target_goals as any)?.encounters) || 0;
          return (
            <AnimatedEntrance direction="up" distance={10} delay={Math.min(index, 8) * 40} style={{ flex: 1 }}>
              <PressableScale
                onPress={() => router.push(`/(app)/campaign/${item.id}`)}
                style={styles.card}
                scaleTo={0.985}
                accessibilityRole="button"
                accessibilityLabel={`Campagne ${item.title}, ${CAMPAIGN_STATUS_LABELS[item.status]}`}
              >
                <Avatar
                  name={item.title}
                  size={48}
                  ring={item.status === 'in_progress' ? true : item.status === 'scheduled' ? 'seen' : 'space'}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
                    <Badge label={CAMPAIGN_STATUS_LABELS[item.status]} variant={CAMPAIGN_STATUS_VARIANTS[item.status]} />
                  </View>
                  <Text style={styles.type}>{activityTypeLabel(item.activity_type)}</Text>
                  <InfoRow icon={<Clock size={14} color={colors.textSecondary} strokeWidth={iconStroke.regular} />} text={`${formatDateTime(item.start_date)} · ${relativeDay(item.start_date)}`} />
                  {item.location ? <InfoRow icon={<MapPin size={14} color={colors.textSecondary} strokeWidth={iconStroke.regular} />} text={item.location} /> : null}
                  {goal ? <InfoRow icon={<Target size={14} color={colors.textSecondary} strokeWidth={iconStroke.regular} />} text={`Objectif : ${goal} rencontres`} /> : null}
                </View>
              </PressableScale>
            </AnimatedEntrance>
          );
        }}
      />

      <FormSheet
        visible={canCreateCampaign && sheetOpen}
        title="Planifier une campagne"
        onClose={() => setSheetOpen(false)}
        busy={create.isPending}
        footer={
          <>
            <Controller
              control={control}
              name="status"
              render={({ field: { onChange } }) => (
                <Button
                  title="Brouillon"
                  variant="outline"
                  style={{ flex: 1 }}
                  disabled={create.isPending}
                  onPress={() => {
                    onChange('draft');
                    handleSubmit((d) => create.submit({ ...d, status: 'draft' }))();
                  }}
                />
              )}
            />
            <Button
              title="Planifier"
              style={{ flex: 1 }}
              loading={create.isPending}
              onPress={handleSubmit((d) => create.submit({ ...d, status: 'scheduled' }))}
            />
          </>
        }
      >
        <Controller control={control} name="title" render={({ field: { value, onChange, onBlur } }) => (
          <Input label="Titre *" placeholder="Ex : Sortie au marché de Treichville" value={value} onChangeText={onChange} onBlur={onBlur} error={errors.title?.message} />
        )} />
        <Text style={sheetFieldLabel.label}>Type d'activité</Text>
        <Controller control={control} name="activityType" render={({ field: { value, onChange } }) => (
          <ChipGroup options={CAMPAIGN_ACTIVITY_TYPES} value={value} onChange={onChange} scrollable />
        )} />
        <Text style={[sheetFieldLabel.label, { marginTop: spacing.md }]}>Date de début</Text>
        <Controller control={control} name="startDate" render={({ field: { value, onChange, onBlur } }) => (
          <>
            <DateQuickPicker value={value} onChange={onChange} />
            <View style={styles.row2}>
              <Input label="Date (AAAA-MM-JJ) *" value={value} onChangeText={onChange} onBlur={onBlur} error={errors.startDate?.message} containerStyle={{ flex: 1 }} />
              <Controller control={control} name="startTime" render={({ field: t }) => (
                <Input label="Heure *" value={t.value} onChangeText={t.onChange} onBlur={t.onBlur} error={errors.startTime?.message} containerStyle={{ flex: 1 }} keyboardType="numbers-and-punctuation" />
              )} />
            </View>
          </>
        )} />
        <View style={styles.row2}>
          <Controller control={control} name="endDate" render={({ field: { value, onChange, onBlur } }) => (
            <Input label="Fin (facultatif)" placeholder="AAAA-MM-JJ" value={value ?? ''} onChangeText={onChange} onBlur={onBlur} error={errors.endDate?.message} containerStyle={{ flex: 1 }} />
          )} />
          <Controller control={control} name="targetEncounters" render={({ field: { value, onChange, onBlur } }) => (
            <Input label="Objectif rencontres" placeholder="Ex : 30" keyboardType="number-pad" value={value ?? ''} onChangeText={onChange} onBlur={onBlur} error={errors.targetEncounters?.message} containerStyle={{ flex: 1 }} />
          )} />
        </View>
        <Controller control={control} name="location" render={({ field: { value, onChange, onBlur } }) => (
          <Input label="Lieu ou zone générale" placeholder="Ex : Place de la République" value={value ?? ''} onChangeText={onChange} onBlur={onBlur} error={errors.location?.message} />
        )} />
        <Controller control={control} name="description" render={({ field: { value, onChange, onBlur } }) => (
          <Input label="Description, matériel, consignes" multiline numberOfLines={3} value={value ?? ''} onChangeText={onChange} onBlur={onBlur} error={errors.description?.message} />
        )} />
      </FormSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 120, flexGrow: 1 },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, justifyContent: 'space-between' },
  title: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary, flex: 1 },
  type: { ...typography.caption, color: colors.primary, marginTop: 2, fontSize: 12 },
  row2: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
});

export default function GuardedCampaignsScreen() {
  return (
    <RequirePermission perm="campaigns.view">
      <CampaignsScreen />
    </RequirePermission>
  );
}
