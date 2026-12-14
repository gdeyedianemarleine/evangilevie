import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { PlusSquare, Users, MapPin, Crown } from '../../../components/icons';
import { useAuth } from '../../../hooks/useAuth';
import { useChurch } from '../../../hooks/useChurch';
import { usePermissions } from '../../../hooks/usePermissions';
import { qk, useAppMutation } from '../../../hooks/queries';
import { getEvangelismGroups, createEvangelismGroup, displayName } from '../../../lib/supabaseData';
import { groupSchema, GroupFormData } from '../../../lib/schemas';
import { toUserMessage } from '../../../lib/errors';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { Header } from '../../../components/layout/Header';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { CityPicker } from '../../../components/ui/CountryCityPicker';
import { Badge } from '../../../components/ui/Badge';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { FormSheet } from '../../../components/ui/FormSheet';
import { SearchBar, ChipGroup, InfoRow, Avatar } from '../../../components/ui/Controls';
import { IconButton } from '../../../components/ui/IconButton';
import { AnimatedEntrance, PressableScale } from '../../../components/motion';
import { colors, typography, spacing, fonts, iconStroke } from '../../../lib/theme';
import { useResponsive } from '../../../lib/responsive';
import { RequirePermission } from '../../../components/layout/RequirePermission';

function GroupsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ new?: string }>();
  const { user } = useAuth();
  const { activeChurch } = useChurch();
  const { canCreateGroup } = usePermissions();
  const { gutter, width } = useResponsive();
  const churchId = activeChurch?.id;
  const [sheetOpen, setSheetOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'active' | 'archived' | 'mine'>('active');
  const columns = width >= 1100 ? 3 : width >= 720 ? 2 : 1;

  useEffect(() => {
    if (params.new && canCreateGroup) setSheetOpen(true);
  }, [params.new, canCreateGroup]);

  const query = useQuery({
    queryKey: qk.groups(churchId),
    queryFn: () => getEvangelismGroups(churchId),
    enabled: Boolean(churchId),
  });

  const { control, handleSubmit, reset, formState: { errors } } = useForm<GroupFormData>({
    resolver: zodResolver(groupSchema),
    defaultValues: { name: '', description: '', targetArea: '' },
  });

  const create = useAppMutation({
    permission: 'groups.create',
    mutationFn: async (data: GroupFormData) => {
      if (!user || !churchId) throw new Error('Contexte invalide');
      return createEvangelismGroup({ churchId, userId: user.id, name: data.name, description: data.description, targetArea: data.targetArea });
    },
    successMessage: 'Équipe créée',
    invalidate: [qk.groups(churchId), ['church-stats', churchId]],
    onSuccess: (group) => {
      setSheetOpen(false);
      reset();
      router.push(`/(app)/group/${group.id}`);
    },
  });

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (query.data ?? [])
      .filter((g) => (filter === 'archived' ? !g.is_active : filter === 'mine' ? g.leader_id === user?.id : g.is_active))
      .filter((g) => !q || [g.name, g.target_area, g.description, g.leader?.full_name].some((v) => v?.toLowerCase().includes(q)));
  }, [query.data, search, filter, user?.id]);

  return (
    <ScreenContainer withPadding={false}>
      <FlatList
        key={`cols-${columns}`}
        data={query.isLoading || query.isError ? [] : groups}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? { gap: spacing.md } : undefined}
        keyExtractor={(g) => g.id}
        contentContainerStyle={[styles.list, { paddingHorizontal: gutter }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => query.refetch()} tintColor={colors.primary} colors={[colors.primary]} />}
        ListHeaderComponent={
          <View>
            <Header
              title="Équipes d'évangélisation"
              subtitle="Organisez vos équipes et leurs membres"
              churchName={activeChurch?.name}
              rightAction={
                canCreateGroup ? (
                  <IconButton
                    icon={<PlusSquare size={27} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
                    onPress={() => setSheetOpen(true)}
                    accessibilityLabel="Créer une équipe"
                  />
                ) : undefined
              }
            />
            <SearchBar value={search} onChangeText={setSearch} placeholder="Rechercher une équipe, une zone, un responsable…" />
            <ChipGroup
              options={[
                { value: 'active', label: 'Actives' },
                { value: 'mine', label: 'Que je dirige' },
                { value: 'archived', label: 'Archivées' },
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
              icon={<Users size={32} color={colors.textPrimary} strokeWidth={1.6} />}
              title="Aucune équipe"
              message={canCreateGroup ? 'Constituez une équipe pour couvrir un quartier ou une mission.' : "Votre église n'a pas encore d'équipe dans cette catégorie."}
              actionTitle={canCreateGroup ? 'Créer une équipe' : undefined}
              onAction={canCreateGroup ? () => setSheetOpen(true) : undefined}
            />
          )
        }
        renderItem={({ item, index }) => (
          <AnimatedEntrance direction="up" distance={10} delay={Math.min(index, 8) * 40} style={{ flex: 1 }}>
            <PressableScale
              onPress={() => router.push(`/(app)/group/${item.id}`)}
              style={styles.card}
              scaleTo={0.985}
              accessibilityRole="button"
              accessibilityLabel={`Équipe ${item.name}`}
            >
              <View style={styles.cardTop}>
                <Avatar name={item.name} size={50} ring={item.leader_id === user?.id ? true : 'space'} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.name} numberOfLines={2}>{item.name}</Text>
                  {item.leader ? (
                    <View style={styles.leaderRow}>
                      <Crown size={12} color={colors.goldDark} />
                      <Text style={styles.leader}>{displayName(item.leader)}</Text>
                    </View>
                  ) : null}
                </View>
                <Badge label={item.is_active ? 'Active' : 'Archivée'} variant={item.is_active ? 'success' : 'default'} />
              </View>
              {item.target_area ? <InfoRow style={{ marginLeft: 70 }} icon={<MapPin size={14} color={colors.textSecondary} strokeWidth={iconStroke.regular} />} text={item.target_area} /> : null}
              {item.description ? <Text style={styles.desc} numberOfLines={2}>{item.description}</Text> : null}
            </PressableScale>
          </AnimatedEntrance>
        )}
      />

      <FormSheet
        visible={canCreateGroup && sheetOpen}
        title="Nouvelle équipe"
        subtitle="Vous en serez le responsable."
        onClose={() => setSheetOpen(false)}
        busy={create.isPending}
        footer={<Button title="Créer l'équipe" onPress={handleSubmit((d) => create.submit(d))} loading={create.isPending} fullWidth />}
      >
        <Controller
          control={control}
          name="name"
          render={({ field: { value, onChange, onBlur } }) => (
            <Input label="Nom de l'équipe *" placeholder="Ex : Équipe Marché d'Adjamé" value={value} onChangeText={onChange} onBlur={onBlur} error={errors.name?.message} />
          )}
        />
        <Controller
          control={control}
          name="targetArea"
          render={({ field: { value, onChange, onBlur } }) => (
            <CityPicker
              optional
              label="Zone d'activité (facultatif)"
              placeholder="Ville, commune, quartier…"
              sheetTitle="Zone d'activité"
              country={activeChurch?.country}
              value={value ?? ''}
              onChange={onChange}
              error={errors.targetArea?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="description"
          render={({ field: { value, onChange, onBlur } }) => (
            <Input label="Description / objectifs (facultatif)" multiline numberOfLines={3} value={value ?? ''} onChangeText={onChange} onBlur={onBlur} error={errors.description?.message} />
          )}
        />
      </FormSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 120, flexGrow: 1 },
  card: {
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  leaderRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  leader: { ...typography.caption, color: colors.goldDark, fontSize: 12 },
  desc: { ...typography.bodySecondary, marginTop: 6, marginLeft: 70 },
});

export default function GuardedGroupsScreen() {
  return (
    <RequirePermission perm="groups.view">
      <GroupsScreen />
    </RequirePermission>
  );
}
