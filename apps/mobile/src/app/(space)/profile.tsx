import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  Church,
  KeyRound,
  LogOut,
  Clock,
  ArrowRight,
  ShieldCheck,
  ChevronRight,
  UserRound,
  Settings2,
  Lock,
} from '../../components/icons';
import { useAuth } from '../../hooks/useAuth';
import { useChurch } from '../../hooks/useChurch';
import { qk } from '../../hooks/queries';
import { getBibleFavorites } from '../../lib/supabaseData';
import { getJournal } from '../../lib/growth';
import { BIBLE_COURSES, getCourseProgress } from '../../lib/courses';
import { getMyChurchFollowUps } from '../../lib/spaceData';
import { confirmAction } from '../../lib/confirm';
import { getRoleLabel } from '../../lib/permissions';
import { ScreenContainer } from '../../components/layout/ScreenContainer';
import { Button } from '../../components/ui/Button';
import { SectionTitle, Avatar } from '../../components/ui/Controls';
import { GradientAvatar, GradientFill } from '../../components/visuals/Gradient';
import { SPACE_SHORTCUTS } from '../../components/space/SpaceShortcuts';
import { PressableScale } from '../../components/motion';
import { colors, fonts, typography, spacing, borderRadius, shadows, iconStroke } from '../../lib/theme';

/** Profil de l'espace personnel : identité, raccourcis, compte, communautés. */
export default function SpaceProfileScreen() {
  const router = useRouter();
  const { profile, user, signOut } = useAuth();
  const { activeChurch, memberships, switchChurch } = useChurch();

  const name = profile?.full_name || user?.user_metadata?.full_name || 'Mon compte';
  const favorites = useQuery({ queryKey: qk.bibleFavorites(user?.id), queryFn: () => getBibleFavorites(user?.id), enabled: Boolean(user?.id) });
  const journal = useQuery({ queryKey: qk.journal(user?.id), queryFn: () => getJournal(user?.id), enabled: Boolean(user?.id) });
  const progress = useQuery({ queryKey: qk.courseProgress(user?.id), queryFn: () => getCourseProgress(user?.id) });
  const links = useQuery({ queryKey: qk.myFollowUpLinks(user?.id), queryFn: getMyChurchFollowUps, enabled: Boolean(user?.id) });
  const unread = (links.data ?? []).reduce((sum, l) => sum + (l.unread_count ?? 0), 0);
  const totalLessons = BIBLE_COURSES.reduce((sum, c) => sum + c.lessons.length, 0);

  const stats = [
    { key: 'favorites', label: 'Versets favoris', value: favorites.data?.length ?? 0, href: '/(space)/bible?tab=favorites' },
    { key: 'journal', label: 'Méditations', value: journal.data?.length ?? 0, href: '/(space)/growth' },
    { key: 'lessons', label: `Leçons / ${totalLessons}`, value: progress.data?.size ?? 0, href: '/(space)/courses' },
  ];

  const onLogout = async () => {
    const ok = await confirmAction({
      title: 'Déconnexion',
      message: 'Voulez-vous vous déconnecter d’Évangile Connect ?',
      confirmLabel: 'Se déconnecter',
      destructive: true,
    });
    if (!ok) return;
    await signOut();
    router.replace('/(auth)/login');
  };

  const activeMemberships = memberships.filter((m) => m.status === 'active' && m.church);
  const pending = memberships.filter((m) => m.status === 'pending');

  const MenuRow = ({ icon, label, hint, onPress, badge }: { icon: React.ReactNode; label: string; hint?: string; onPress: () => void; badge?: number }) => (
    <PressableScale onPress={onPress} scaleTo={0.985} style={styles.menuRow} accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge} non lu(s)` : label}>
      {icon}
      <View style={{ flex: 1 }}>
        <Text style={styles.menuLabel}>{label}</Text>
        {hint ? <Text style={styles.menuHint} numberOfLines={1}>{hint}</Text> : null}
      </View>
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
      <ChevronRight size={18} color={colors.textMuted} />
    </PressableScale>
  );

  const HINTS: Record<string, string> = {
    messages: "Messages et exhortations de l'église qui vous accompagne",
    sermons: 'Prédications audio et vidéo des églises',
    growth: 'Une parole biblique selon ce que vous vivez',
    courses: 'Parcours pour grandir dans la foi',
    favorites: 'Les versets que vous avez gardés',
  };

  return (
    <ScreenContainer scrollable onRefresh={() => { favorites.refetch(); journal.refetch(); progress.refetch(); links.refetch(); }} refreshing={false}>
      <View style={styles.hero}>
        <GradientAvatar name={name} size={84} />
        <Text style={styles.name} numberOfLines={1}>{name}</Text>
        <Text style={styles.meta} numberOfLines={1}>{user?.email ?? user?.phone ?? ''}</Text>
        <View style={styles.stats}>
          {stats.map((s) => (
            <PressableScale key={s.key} onPress={() => router.push(s.href as any)} style={styles.stat} accessibilityRole="button" accessibilityLabel={`${s.value} ${s.label}`}>
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel} numberOfLines={1}>{s.label}</Text>
            </PressableScale>
          ))}
        </View>
      </View>

      {activeChurch ? (
        <View style={[styles.card, { backgroundColor: '#14213D', borderColor: colors.gold, borderWidth: 1.5, marginTop: spacing.md, marginBottom: spacing.md, padding: spacing.lg, borderRadius: borderRadius.lg }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(212,168,79,0.18)', alignItems: 'center', justifyContent: 'center' }}>
              <Church size={24} color={colors.gold} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: colors.textWhite }}>
                {activeChurch.name}
              </Text>
              <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: 'rgba(255,255,255,0.78)', marginTop: 2 }}>
                Espace connecté &middot; Droits Super-Admin
              </Text>
            </View>
          </View>
          <Button
            title="Accéder à l'Accueil & Fil Social Facebook"
            variant="gold"
            size="sm"
            icon={<ArrowRight size={15} color={colors.midnight} />}
            onPress={() => router.push('/(app)/(tabs)')}
            style={{ marginTop: spacing.md }}
          />
        </View>
      ) : null}

      <SectionTitle title="Mon espace" />
      <View style={styles.group}>
        {SPACE_SHORTCUTS.map(({ key, label, href, Icon, palette }) => (
          <MenuRow
            key={key}
            icon={
              <View style={styles.menuIcon}>
                <GradientFill colors={palette} radius={10} />
                <View>
                  <Icon size={18} color={colors.textWhite} strokeWidth={2} />
                </View>
              </View>
            }
            label={label}
            hint={HINTS[key]}
            badge={key === 'messages' ? unread : undefined}
            onPress={() => router.push(href as any)}
          />
        ))}
      </View>

      <SectionTitle title="Compte" style={{ marginTop: spacing.lg }} />
      <View style={styles.group}>
        <MenuRow icon={<UserRound size={22} color={colors.textPrimary} strokeWidth={iconStroke.regular} />} label="Informations personnelles" hint={profile?.phone ?? 'Nom, téléphone'} onPress={() => router.push('/(space)/settings?section=personal')} />
        <MenuRow icon={<Lock size={22} color={colors.textPrimary} strokeWidth={iconStroke.regular} />} label="Sécurité" hint="Mot de passe" onPress={() => router.push('/(space)/settings?section=password')} />
        <MenuRow icon={<Settings2 size={22} color={colors.textPrimary} strokeWidth={iconStroke.regular} />} label="Paramètres" hint="Préférences, confidentialité, à propos" onPress={() => router.push('/(space)/settings')} />
      </View>

      {activeMemberships.length > 0 ? (
        <>
          <SectionTitle title="Mes communautés" style={{ marginTop: spacing.lg }} />
          {activeMemberships.map((m) => (
            <View key={m.id} style={styles.card}>
              <Avatar name={m.church!.name} tone="midnight" />
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>{m.church!.name}</Text>
                <Text style={styles.meta}>{getRoleLabel(m.role)}</Text>
              </View>
              <Button
                title="Entrer"
                size="sm"
                icon={<ArrowRight size={15} color={colors.textWhite} />}
                onPress={() => {
                  switchChurch(m.church!);
                  router.replace('/(app)/(tabs)');
                }}
                accessibilityLabel={`Entrer dans l'espace de ${m.church!.name}`}
              />
            </View>
          ))}
        </>
      ) : null}

      {pending.length > 0 ? (
        <View style={styles.notice}>
          <Clock size={16} color={colors.goldDark} />
          <Text style={styles.noticeText}>
            {pending.length === 1 ? 'Une demande d’adhésion est en attente' : `${pending.length} demandes d’adhésion sont en attente`} de validation par un administrateur.
          </Text>
        </View>
      ) : null}

      <View style={[styles.card, styles.adminCard]}>
        <View style={styles.adminHeader}>
          <ShieldCheck size={20} color={colors.gold} />
          <Text style={styles.adminTitle}>Pasteur, administrateur ou responsable ?</Text>
        </View>
        <Text style={styles.adminText}>
          Le code d’église est requis uniquement pour rejoindre l’administration d’une communauté. Vous pouvez aussi créer l’espace de votre église.
        </Text>
        <Button
          title={activeChurch ? 'Gérer mes églises' : 'Code d’église / créer'}
          variant="gold"
          size="sm"
          icon={<KeyRound size={15} color={colors.midnight} />}
          onPress={() => router.push('/(auth)/select-church')}
          style={{ alignSelf: 'flex-start' }}
        />
      </View>

      <View style={styles.footer}>
        <Church size={14} color={colors.textMuted} />
        <Text style={styles.footerText}>
          Sans église, vous recevez toutes les publications publiques des églises. Si une église vous accompagne, ses messages arrivent dans « Messages ».
        </Text>
      </View>

      <Button title="Se déconnecter" variant="ghost" icon={<LogOut size={16} color={colors.primary} />} onPress={onLogout} style={{ marginBottom: spacing.xxl }} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingTop: spacing.xl, paddingBottom: spacing.md },
  name: { fontFamily: fonts.extraBold, fontSize: 21, color: colors.textPrimary, marginTop: spacing.md },
  meta: { ...typography.bodySecondary, marginTop: 2 },
  stats: { flexDirection: 'row', marginTop: spacing.lg, alignSelf: 'stretch' },
  stat: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm },
  statValue: { fontFamily: fonts.headingExtraBold, fontSize: 24, color: colors.midnight },
  statLabel: { ...typography.caption, marginTop: 2 },
  group: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    minHeight: 58,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  menuIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  menuLabel: { fontFamily: fonts.semiBold, fontSize: 15, color: colors.textPrimary },
  menuHint: { ...typography.caption, marginTop: 2 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: colors.like, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: fonts.bold, fontSize: 11, color: colors.textWhite },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
    ...shadows.card,
  },
  cardTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  adminCard: { flexDirection: 'column', alignItems: 'stretch', backgroundColor: colors.midnight, borderColor: colors.midnight, marginTop: spacing.lg, gap: spacing.sm },
  adminHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  adminTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.textWhite, flex: 1 },
  adminText: { ...typography.bodySecondary, color: 'rgba(255,255,255,0.78)' },
  notice: { flexDirection: 'row', gap: spacing.sm, backgroundColor: colors.goldLight, borderRadius: borderRadius.md, padding: spacing.md, marginTop: spacing.sm },
  noticeText: { ...typography.bodySecondary, color: colors.textPrimary, flex: 1 },
  footer: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: spacing.xl, marginBottom: spacing.md },
  footerText: { ...typography.caption, flex: 1 },
});
