import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Church as ChurchIcon,
  PlusCircle,
  KeyRound,
  MapPin,
  Clock,
  CheckCircle2,
  LogOut,
  ArrowRight,
  Info,
} from '../../components/icons';
import { useAuth } from '../../hooks/useAuth';
import { useChurch } from '../../hooks/useChurch';
import { useAppMutation } from '../../hooks/queries';
import { acceptInvitation, getChurchDirectory, requestJoinChurch, ChurchDirectoryEntry } from '../../lib/churchAdmin';
import { joinCodeSchema } from '../../lib/schemas';
import { confirmAction } from '../../lib/confirm';
import { getRoleLabel } from '../../lib/permissions';
import { MEMBER_STATUS_LABELS } from '../../lib/labels';
import { ScreenContainer } from '../../components/layout/ScreenContainer';
import { ResponsiveGrid } from '../../components/layout/ResponsiveGrid';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { StateFeedback } from '../../components/ui/StateFeedback';
import { SearchBar, SectionTitle, Avatar } from '../../components/ui/Controls';
import { AnimatedEntrance, PressableScale, SkeletonList } from '../../components/motion';
import { colors, fonts, typography, spacing, borderRadius, iconStroke } from '../../lib/theme';
import { GradientAvatar, GradientFill, GradientRing } from '../../components/visuals/Gradient';
import { resolveChurchBranding } from '../../lib/churchBranding';
import { findCountryByName, formatCountryLabel, normalizeSearch } from '../../lib/geo';
import { useResponsive } from '../../lib/responsive';

export default function SelectChurchScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { memberships, switchChurch, refreshChurches } = useChurch();
  const { isPhone } = useResponsive();
  const [search, setSearch] = useState('');

  const { control, handleSubmit, reset, formState: { errors } } = useForm<{ code: string }>({
    resolver: zodResolver(joinCodeSchema),
    defaultValues: { code: '' },
  });

  const directory = useQuery({
    queryKey: ['church-directory'],
    queryFn: getChurchDirectory,
    enabled: Boolean(user),
    staleTime: 1000 * 60 * 10,
  });

  const memberChurchIds = useMemo(() => new Set(memberships.map((m) => m.church_id)), [memberships]);

  const filtered = useMemo(() => {
    // Recherche insensible aux accents (ex. « cote divoire », « yaounde »).
    const q = normalizeSearch(search);
    return (directory.data ?? [])
      .filter((c) => !memberChurchIds.has(c.id))
      .filter((c) => !q || [c.name, c.city, c.country, findCountryByName(c.country)?.name, c.denomination].some((v) => normalizeSearch(v).includes(q)));
  }, [directory.data, search, memberChurchIds]);

  const joinByCode = useAppMutation({
    mutationFn: (code: string) => acceptInvitation(code),
    successMessage: (res) => `Bienvenue ! Rôle : ${getRoleLabel(res.role)}`,
    errorTitle: 'Code non valide',
    onSuccess: async () => {
      reset({ code: '' });
      await refreshChurches();
      router.replace('/(auth)/loading-session');
    },
  });

  const requestJoin = useAppMutation({
    mutationFn: async (church: ChurchDirectoryEntry) => {
      if (!user) throw new Error('Session expirée');
      await requestJoinChurch(church.id, user.id);
      return church;
    },
    successMessage: 'Demande envoyée',
    successDetail: (church) => `Un administrateur de « ${church.name} » validera votre adhésion.`,
    onSuccess: () => {
      refreshChurches();
    },
  });

  const onRequestJoin = async (church: ChurchDirectoryEntry) => {
    const ok = await confirmAction({
      title: `Rejoindre « ${church.name} » ?`,
      message: "Votre demande sera transmise aux administrateurs. Vous rejoindrez l'église en tant que membre.",
      confirmLabel: 'Envoyer la demande',
    });
    if (ok) requestJoin.submit(church);
  };

  return (
    <ScreenContainer scrollable withPadding onRefresh={() => { refreshChurches(); directory.refetch(); }} refreshing={directory.isRefetching}>
      <View style={styles.content}>
        <AnimatedEntrance direction="down" distance={12}>
          <View style={styles.header}>
            <GradientRing size={84} thickness={3} gap={3} style={{ marginBottom: spacing.md }}>
              <GradientAvatar name="Église" size={72} palette={['#14213D', '#2563EB']} icon={<ChurchIcon size={30} color="#FFFFFF" strokeWidth={1.9} />} />
            </GradientRing>
            <Text style={styles.title} accessibilityRole="header">Administrer une communauté</Text>
            <Text style={styles.subtitle}>
              Le code d'église est obligatoire uniquement pour les administrateurs et responsables de communauté. Fidèle ou personne rencontrée ? Vous n'en avez pas besoin : continuez sans église.
            </Text>
          </View>
        </AnimatedEntrance>

        {memberships.length > 0 && (
          <>
            <SectionTitle title="Mes adhésions" />
            {memberships.map((m, index) => {
              const active = m.status === 'active' && m.church;
              const branding = resolveChurchBranding(m.church);
              return (
                <AnimatedEntrance key={m.id} direction="up" delay={index * 50} distance={10}>
                  <View style={styles.membershipCard}>
                    <GradientRing size={54} thickness={2.5} gap={2} colors={branding.palette}>
                      <GradientAvatar name={m.church?.name ?? 'Église'} size={44} palette={branding.palette} />
                    </GradientRing>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {m.church?.name ?? 'Église en attente de validation'}
                      </Text>
                      <Text style={styles.cardMeta} numberOfLines={1}>
                        {getRoleLabel(m.role)} · {MEMBER_STATUS_LABELS[m.status] ?? m.status} · {branding.preset.label}
                      </Text>
                    </View>
                    {active ? (
                      <Button
                        title="Entrer"
                        size="sm"
                        onPress={() => {
                          switchChurch(m.church!);
                          router.replace('/(app)/(tabs)');
                        }}
                        icon={<ArrowRight size={18} color={colors.textWhite} strokeWidth={iconStroke.regular} />}
                        accessibilityLabel={`Entrer dans ${m.church?.name}`}
                      />
                    ) : (
                      <Badge label={m.status === 'pending' ? 'En attente' : 'Suspendu'} variant={m.status === 'pending' ? 'warning' : 'error'} />
                    )}
                  </View>
                </AnimatedEntrance>
              );
            })}
            {memberships.some((m) => m.status === 'pending') && (
              <View style={styles.notice}>
                <Clock size={20} color={colors.goldDark} strokeWidth={iconStroke.regular} />
                <Text style={styles.noticeText}>
                  Votre demande est en attente de validation par un administrateur. Tirez vers le bas pour actualiser.
                </Text>
              </View>
            )}
          </>
        )}

        <ResponsiveGrid minItemWidth={isPhone ? 999 : 320} gap={spacing.md} style={{ marginTop: spacing.lg }}>
          <View style={[styles.actionCard, isPhone && styles.actionCardPhone]}>
            <View style={styles.actionHeader}>
              <KeyRound size={22} color={colors.primary} strokeWidth={iconStroke.regular} />
              <Text style={styles.actionTitle}>J'ai un code d'église</Text>
            </View>
            <Text style={styles.actionText}>Réservé à l'équipe d'administration : le rôle attribué est celui défini par l'administrateur qui vous a invité.</Text>
            <Controller
              control={control}
              name="code"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input
                  label="Code d'église"
                  placeholder="EX : K7M2P9QX4T"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  value={value}
                  onBlur={onBlur}
                  onChangeText={(t) => onChange(t.toUpperCase())}
                  error={errors.code?.message}
                />
              )}
            />
            <Button
              title="Rejoindre avec ce code"
              onPress={handleSubmit(({ code }) => joinByCode.submit(code))}
              loading={joinByCode.isPending}
              fullWidth
            />
          </View>

          <View style={[styles.actionCard, styles.createCard, isPhone && styles.actionCardPhone]}>
            <GradientFill colors="night" radius={16} />
            <View style={styles.actionHeader}>
              <PlusCircle size={22} color={colors.gold} strokeWidth={iconStroke.regular} />
              <Text style={[styles.actionTitle, { color: colors.textWhite }]}>Créer l'espace de mon église</Text>
            </View>
            <Text style={[styles.actionText, { color: 'rgba(255,255,255,0.75)' }]}>
              Pasteur ou responsable ? Créez votre espace : vous en deviendrez l'administrateur et pourrez inviter vos membres.
            </Text>
            <Button
              title="Créer mon église"
              variant="gold"
              onPress={() => router.push('/(auth)/create-church')}
              fullWidth
            />
          </View>
        </ResponsiveGrid>

        <Button
          title="Continuer en fidèle indépendant (sans église)"
          variant="outline"
          onPress={() => router.replace('/(app)/(tabs)')}
          icon={<ArrowRight size={18} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
          fullWidth
          style={{ marginTop: spacing.lg }}
          accessibilityLabel="Continuer sans église vers l'accueil"
        />
        <Text style={styles.skipHint}>
          Vous recevrez les messages, enseignements et prédications publics de toutes les églises.
        </Text>

        <SectionTitle title="Annuaire des églises (adhésion facultative)" />
        {directory.isLoading ? (
          <SkeletonList count={3} itemHeight={72} />
        ) : directory.isError ? (
          <StateFeedback type="error" message="Impossible de charger l'annuaire." onRetry={() => directory.refetch()} />
        ) : directory.data === null ? (
          <View style={styles.notice}>
            <Info size={20} color={colors.primary} strokeWidth={iconStroke.regular} />
            <Text style={styles.noticeText}>
              L'annuaire public n'est pas disponible sur ce serveur. Administrateur ou responsable ? Demandez un code d'église à l'administrateur de votre communauté.
            </Text>
          </View>
        ) : (
          <>
            <SearchBar value={search} onChangeText={setSearch} placeholder="Nom, ville, pays…" style={{ marginBottom: spacing.md }} />
            {filtered.length === 0 ? (
              <StateFeedback
                type="empty"
                icon={<ChurchIcon size={32} color={colors.textPrimary} strokeWidth={iconStroke.thin} />}
                title="Aucune église trouvée"
                message="Essayez un autre nom, une autre ville ou un autre pays."
              />
            ) : (
              filtered.slice(0, 50).map((church, index) => {
                const branding = resolveChurchBranding(church);
                return (
                <AnimatedEntrance key={church.id} direction="up" delay={Math.min(index, 8) * 40} distance={8}>
                  <PressableScale
                    onPress={() => onRequestJoin(church)}
                    scaleTo={0.985}
                    style={styles.churchRow}
                    accessibilityRole="button"
                    accessibilityLabel={`Demander à rejoindre ${church.name}`}
                    disabled={requestJoin.isPending}
                  >
                    <GradientRing size={54} thickness={2.5} gap={2} colors={branding.palette}>
                      <GradientAvatar name={church.name} size={44} palette={branding.palette} />
                    </GradientRing>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.cardTitle} numberOfLines={1}>{church.name}</Text>
                      <View style={styles.metaRow}>
                        <MapPin size={14} color={colors.textSecondary} strokeWidth={iconStroke.regular} />
                        <Text style={styles.cardMeta} numberOfLines={1}>
                          {[church.city, church.country ? formatCountryLabel(church.country) : null].filter(Boolean).join(', ') || 'Localisation non précisée'}
                          {church.denomination ? ` · ${church.denomination}` : ` · ${branding.preset.label}`}
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.joinPill, { backgroundColor: branding.accent === colors.gold ? colors.primary : branding.accent }]}>
                      <Text style={styles.joinLink}>Rejoindre</Text>
                    </View>
                  </PressableScale>
                </AnimatedEntrance>
                );
              })
            )}
          </>
        )}

        <View style={styles.footer}>
          <CheckCircle2 size={18} color={colors.textMuted} strokeWidth={iconStroke.regular} />
          <Text style={styles.footerText}>
            Toute adhésion démarre avec le rôle « Membre ». Seul un administrateur peut attribuer des responsabilités.
          </Text>
        </View>
        <Button
          title="Se déconnecter"
          variant="ghost"
          size="sm"
          icon={<LogOut size={18} color={colors.primary} strokeWidth={iconStroke.regular} />}
          onPress={async () => {
            await signOut();
            router.replace('/(auth)/login');
          }}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 860, alignSelf: 'center', paddingVertical: spacing.lg },
  header: { alignItems: 'center', marginBottom: spacing.md },
  title: { ...typography.titleLarge, color: colors.textPrimary, textAlign: 'center' },
  subtitle: { ...typography.bodySecondary, textAlign: 'center', marginTop: 6, maxWidth: 560, fontSize: 14, lineHeight: 20 },
  membershipCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 68,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  cardTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  cardMeta: { ...typography.bodySecondary, marginTop: 2, flexShrink: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  notice: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.inputFill,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  noticeText: { ...typography.bodySecondary, color: colors.textPrimary, flex: 1 },
  actionCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.separator,
    padding: spacing.xl,
    gap: spacing.sm,
    overflow: 'hidden',
  },
  actionCardPhone: { padding: spacing.lg },
  createCard: { borderColor: colors.midnight, justifyContent: 'space-between' },
  actionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  actionTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.textPrimary, flexShrink: 1 },
  actionText: { ...typography.bodySecondary, marginBottom: spacing.sm },
  churchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 68,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  joinPill: { backgroundColor: colors.primary, borderRadius: 10, paddingHorizontal: 12, minHeight: 34, justifyContent: 'center' },
  joinLink: { fontFamily: fonts.bold, color: colors.textWhite, fontSize: 13 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.xl, marginBottom: spacing.sm, justifyContent: 'center' },
  footerText: { ...typography.caption, fontSize: 12, textAlign: 'center', flexShrink: 1 },
  skipHint: { ...typography.caption, fontSize: 12, textAlign: 'center', marginTop: spacing.sm },
});
