import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Church,
  Bookmark,
  History,
  Download,
  Bell,
  BookOpen,
  LogOut,
  ChevronRight,
  Shield,
  Settings2,
  Users,
  ShieldCheck,
  KeyRound,
  ClipboardList,
  UserCheck,
  Megaphone,
  Plus,
  Menu,
  Grid3x3,
  Activity,
  Tv,
  Send,
  CalendarClock,
  Inbox,
} from '../../../components/icons';
import { colors, fonts, typography, spacing, borderRadius, iconStroke } from '../../../lib/theme';
import { useAuth } from '../../../hooks/useAuth';
import { useChurch } from '../../../hooks/useChurch';
import { usePermissions } from '../../../hooks/usePermissions';
import type { Permission } from '../../../lib/permissions';
import { qk, useAppMutation } from '../../../hooks/queries';
import { updateProfile, getChurchDashboardStats, getBibleFavorites } from '../../../lib/supabaseData';
import { updatePassword, updateUserMetadata } from '../../../lib/auth';
import { profileSchema, ProfileFormData, changePasswordSchema, ChangePasswordFormData } from '../../../lib/schemas';
import { confirmAction } from '../../../lib/confirm';
import { readJson, storageKeys, writeJson } from '../../../lib/storage';
import { getRoleLabel } from '../../../lib/permissions';
import { getBookByName } from '../../../lib/bible';
import { BIBLE_TRANSLATION_LABEL } from '../../../lib/config';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { FormSheet } from '../../../components/ui/FormSheet';
import { IconButton } from '../../../components/ui/IconButton';
import { StateFeedback } from '../../../components/ui/StateFeedback';
import { SwitchRow } from '../../../components/ui/Controls';
import { AnimatedEntrance, AnimatedCounter, PressableScale, Skeleton } from '../../../components/motion';
import { GradientAvatar, GradientFill, GradientRing } from '../../../components/visuals/Gradient';
import { useResponsive } from '../../../lib/responsive';
import { RequirePermission } from '../../../components/layout/RequirePermission';

interface MenuEntry {
  key: string;
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
  palette?: readonly string[];
}

const W = '#FFFFFF';

function ProfileScreen() {
  const router = useRouter();
  const { profile, user, signOut, refreshProfile } = useAuth();
  const { activeChurch, memberships, switchChurch } = useChurch();
  const { isAdmin, roleLabel, can } = usePermissions();
  const { isPhone } = useResponsive();
  const [sheet, setSheet] = useState<null | 'profile' | 'password' | 'privacy' | 'menu'>(null);
  const [reminders, setReminders] = useState(true);
  const [contentTab, setContentTab] = useState<'shortcuts' | 'verses'>('shortcuts');

  useEffect(() => {
    readJson<boolean>(storageKeys.reminderPreference, true).then(setReminders);
  }, []);

  const name = profile?.full_name || user?.user_metadata?.full_name || 'Membre';
  const profileForm = useForm<ProfileFormData>({ resolver: zodResolver(profileSchema) });
  const passwordForm = useForm<ChangePasswordFormData>({ resolver: zodResolver(changePasswordSchema), defaultValues: { password: '', confirmPassword: '' } });

  const stats = useQuery({
    queryKey: qk.stats(activeChurch?.id, user?.id),
    queryFn: () => getChurchDashboardStats(activeChurch?.id, user?.id),
    enabled: Boolean(activeChurch?.id),
  });
  const favorites = useQuery({
    queryKey: qk.bibleFavorites(user?.id),
    queryFn: () => getBibleFavorites(user?.id),
    enabled: Boolean(user?.id),
  });

  const saveProfile = useAppMutation({
    mutationFn: async (data: ProfileFormData) => {
      if (!user) throw new Error('Session expirée');
      await updateProfile(user.id, { fullName: data.fullName, phone: data.phone });
      await updateUserMetadata({ full_name: data.fullName.trim() }).catch(() => undefined);
      await refreshProfile();
    },
    successMessage: 'Profil mis à jour',
    onSuccess: () => setSheet(null),
  });

  const savePassword = useAppMutation({
    mutationFn: async (data: ChangePasswordFormData) => updatePassword(data.password),
    successMessage: 'Mot de passe modifié',
    onSuccess: () => {
      setSheet(null);
      passwordForm.reset();
    },
  });

  const handleLogout = async () => {
    setSheet(null);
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

  const openProfileEditor = () => {
    profileForm.reset({ fullName: name === 'Membre' ? '' : name, phone: profile?.phone ?? '' });
    setSheet('profile');
  };

  const navigate = (href: string) => {
    setSheet(null);
    router.push(href as any);
  };

  const iconW = { size: 24, color: W, strokeWidth: 1.9 };
  const allShortcuts: MenuEntry[] = [
    { key: 'announcements', label: 'Annonces', icon: <Inbox {...iconW} />, palette: ['#14213D', '#D4A84F'], onPress: () => navigate('/(app)/announcements') },
    { key: 'calendar', label: 'Calendrier', icon: <CalendarClock {...iconW} />, palette: ['#2563EB', '#14213D'], onPress: () => navigate('/(app)/calendar') },
    { key: 'pastoral', label: 'Prière & Soin', icon: <Bookmark {...iconW} />, palette: ['#8B3FD1', '#2563EB'], onPress: () => navigate('/(app)/pastoral-care') },
    { key: 'resources', label: 'Ressources & Dons', icon: <BookOpen {...iconW} />, palette: ['#15803D', '#0EA5E9'], onPress: () => navigate('/(app)/resources-giving') },
    { key: 'notifications', label: 'Notifications', icon: <Bell {...iconW} />, palette: ['#0EA5E9', '#8B3FD1'], onPress: () => navigate('/(app)/notifications') },
    { key: 'followups', label: 'Mes suivis', icon: <ClipboardList {...iconW} />, palette: ['#15803D', '#0EA5E9'], onPress: () => navigate('/(app)/follow-ups') },
    { key: 'people', label: 'Personnes', icon: <UserCheck {...iconW} />, palette: ['#2563EB', '#8B3FD1'], onPress: () => navigate('/(app)/(tabs)/people') },
    { key: 'groups', label: 'Équipes', icon: <Users {...iconW} />, palette: ['#14213D', '#2563EB'], onPress: () => navigate('/(app)/(tabs)/groups') },
    { key: 'campaigns', label: 'Campagnes', icon: <Megaphone {...iconW} />, palette: ['#D4A84F', '#F08A3C'], onPress: () => navigate('/(app)/(tabs)/campaigns') },
    { key: 'activities', label: 'Activités', icon: <Activity {...iconW} />, palette: ['#F08A3C', '#E1306C'], onPress: () => navigate('/(app)/(tabs)/activities') },
    { key: 'media', label: 'Médias', icon: <Tv {...iconW} />, palette: ['#8B3FD1', '#E1306C'], onPress: () => navigate('/(app)/(tabs)/media') },
    { key: 'media-favorites', label: 'Favoris média', icon: <Bookmark {...iconW} />, palette: ['#E1306C', '#8B3FD1'], onPress: () => navigate('/(app)/media/favorites') },
    { key: 'history', label: 'Historique', icon: <History {...iconW} />, palette: ['#0EA5E9', '#2563EB'], onPress: () => navigate('/(app)/media/history') },
    { key: 'downloads', label: 'Téléchargeables', icon: <Download {...iconW} />, palette: ['#14213D', '#D4A84F'], onPress: () => navigate('/(app)/media/downloads') },
    ...(can('messages.broadcast')
      ? [{ key: 'evangelized-messages', label: 'Messages aux personnes', icon: <Send {...iconW} />, palette: ['#D4A84F', '#2563EB'], onPress: () => navigate('/(app)/evangelized-messages') }]
      : []),
  ];
  // Raccourcis filtrés selon la matrice de permissions (aucun accès à un écran non permis).
  const SHORTCUT_PERMISSIONS: Record<string, Permission> = {
    announcements: 'announcements.view',
    calendar: 'calendar.view',
    pastoral: 'pastoral.request',
    resources: 'giving.view',
    notifications: 'notifications.view',
    followups: 'followups.view_own',
    people: 'people.view_own',
    groups: 'groups.view',
    campaigns: 'campaigns.view',
    activities: 'campaigns.view',
  };
  const shortcuts = allShortcuts.filter((e) => !SHORTCUT_PERMISSIONS[e.key] || can(SHORTCUT_PERMISSIONS[e.key]));
  const adminEntries: MenuEntry[] = [
    { key: 'church-settings', label: 'Configuration de l’église', icon: <Settings2 size={22} color={colors.textPrimary} strokeWidth={iconStroke.regular} />, onPress: () => navigate('/(app)/church/settings') },
    { key: 'church-members', label: 'Membres, rôles & invitations', icon: <Users size={22} color={colors.textPrimary} strokeWidth={iconStroke.regular} />, onPress: () => navigate('/(app)/church/members') },
  ].filter((e) => can(e.key === 'church-settings' ? 'church.settings' : 'members.view'));

  const activeMemberships = memberships.filter((m) => m.status === 'active' && m.church);
  const s = stats.data;
  const counters = [
    { key: 'people', label: 'Personnes', value: s?.encounters, onPress: () => router.push('/(app)/(tabs)/people') },
    { key: 'followups', label: 'Suivis', value: s?.myPendingFollowUps, onPress: () => router.push('/(app)/follow-ups') },
    { key: 'campaigns', label: 'Campagnes', value: s?.campaigns, onPress: () => router.push('/(app)/(tabs)/campaigns') },
  ];

  const renderMenuRow = (entry: MenuEntry, last = false) => (
    <PressableScale
      key={entry.key}
      onPress={entry.onPress}
      scaleTo={0.985}
      style={[styles.menuItem, last && styles.menuItemLast]}
      accessibilityRole="button"
      accessibilityLabel={entry.label}
    >
      {entry.icon}
      <Text style={styles.menuItemLabel}>{entry.label}</Text>
      <ChevronRight size={18} color={colors.textMuted} />
    </PressableScale>
  );

  return (
    <ScreenContainer scrollable withPadding onRefresh={() => { refreshProfile(); stats.refetch(); favorites.refetch(); }} refreshing={false}>
      <View style={styles.content}>
        {/* ---------------- BARRE SUPÉRIEURE ---------------- */}
        <View style={styles.topBar}>
          <Text style={styles.handle} numberOfLines={1} accessibilityRole="header">
            {activeChurch?.name ?? name}
          </Text>
          <IconButton
            icon={<Plus size={26} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
            onPress={() => router.push('/(auth)/select-church')}
            accessibilityLabel="Rejoindre ou créer une autre église"
          />
          <IconButton
            icon={<Menu size={26} color={colors.textPrimary} strokeWidth={iconStroke.regular} />}
            onPress={() => setSheet('menu')}
            accessibilityLabel="Paramètres, sécurité et déconnexion"
          />
        </View>

        {/* ---------------- EN-TÊTE PROFIL ---------------- */}
        <AnimatedEntrance direction="up" distance={10}>
          <View style={styles.profileRow}>
            <PressableScale onPress={openProfileEditor} scaleTo={0.95} accessibilityRole="button" accessibilityLabel="Modifier mon profil">
              <GradientRing size={92} thickness={3} gap={3}>
                <GradientAvatar name={name} size={80} />
              </GradientRing>
            </PressableScale>
            <View style={styles.counters}>
              {counters.map((c) => (
                <PressableScale
                  key={c.key}
                  onPress={c.onPress}
                  scaleTo={0.94}
                  style={styles.counter}
                  accessibilityRole="button"
                  accessibilityLabel={`${c.label} : ${c.value ?? 0}`}
                >
                  {stats.isLoading ? (
                    <Skeleton width={28} height={20} />
                  ) : (
                    <AnimatedCounter value={c.value ?? 0} style={styles.counterValue} />
                  )}
                  <Text style={styles.counterLabel}>{c.label}</Text>
                </PressableScale>
              ))}
            </View>
          </View>
          <Text style={styles.name} numberOfLines={2}>{name}</Text>
          <Text style={styles.role}>{roleLabel}</Text>
          <Text style={styles.email} numberOfLines={1}>{profile?.email || user?.email || user?.phone}</Text>

          <View style={styles.actionsRow}>
            <Button title="Modifier le profil" variant="outline" size="sm" onPress={openProfileEditor} style={{ flex: 1 }} />
            <Button title="Mes suivis" variant="outline" size="sm" onPress={() => router.push('/(app)/follow-ups')} style={{ flex: 1 }} />
          </View>
        </AnimatedEntrance>

        {/* ---------------- MES ÉGLISES (À LA UNE) ---------------- */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.highlights} accessibilityLabel="Mes églises">
          {activeMemberships.map((m) => {
            const isActive = m.church_id === activeChurch?.id;
            return (
              <PressableScale
                key={m.id}
                onPress={() => !isActive && switchChurch(m.church!)}
                scaleTo={0.92}
                style={styles.highlight}
                accessibilityRole="radio"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={`${m.church!.name}, ${getRoleLabel(m.role)}${isActive ? ', église active' : ', toucher pour basculer'}`}
              >
                <GradientRing size={68} thickness={2} gap={3} colors={isActive ? 'story' : 'seen'}>
                  <GradientAvatar name={m.church!.name} size={58} icon={<Church size={24} color={W} strokeWidth={1.9} />} />
                </GradientRing>
                <Text style={[styles.highlightLabel, isActive && styles.highlightLabelActive]} numberOfLines={1}>
                  {m.church!.name}
                </Text>
              </PressableScale>
            );
          })}
          <PressableScale
            onPress={() => router.push('/(auth)/select-church')}
            scaleTo={0.92}
            style={styles.highlight}
            accessibilityRole="button"
            accessibilityLabel="Rejoindre ou créer une autre église"
          >
            <View style={styles.newHighlight}>
              <Plus size={26} color={colors.textPrimary} strokeWidth={iconStroke.regular} />
            </View>
            <Text style={styles.highlightLabel}>Nouvelle</Text>
          </PressableScale>
        </ScrollView>

        {/* ---------------- ONGLETS DE CONTENU ---------------- */}
        <View style={styles.tabs} accessibilityRole="tablist">
          {(
            [
              { key: 'shortcuts', label: 'Raccourcis', icon: (on: boolean) => <Grid3x3 size={24} color={on ? colors.textPrimary : colors.textMuted} strokeWidth={on ? 2.2 : iconStroke.regular} /> },
              { key: 'verses', label: 'Versets favoris', icon: (on: boolean) => <Bookmark size={24} color={on ? colors.textPrimary : colors.textMuted} strokeWidth={on ? 2.2 : iconStroke.regular} fill={on ? colors.textPrimary : 'transparent'} /> },
            ] as const
          ).map((t) => {
            const on = contentTab === t.key;
            return (
              <PressableScale
                key={t.key}
                onPress={() => setContentTab(t.key)}
                scaleTo={0.95}
                style={[styles.tab, on && styles.tabOn]}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t.label}
              >
                {t.icon(on)}
              </PressableScale>
            );
          })}
        </View>

        {contentTab === 'shortcuts' ? (
          <View style={styles.grid}>
            {shortcuts.map((entry) => (
              <PressableScale
                key={entry.key}
                onPress={entry.onPress}
                scaleTo={0.95}
                style={[styles.gridCell, { width: isPhone ? '33.333%' : '20%' }]}
                accessibilityRole="button"
                accessibilityLabel={entry.label}
              >
                <View style={styles.gridTile}>
                  <GradientFill colors={entry.palette ?? 'story'} radius={4} />
                  {entry.icon}
                  <Text style={styles.gridLabel} numberOfLines={1}>
                    {entry.label}
                  </Text>
                </View>
              </PressableScale>
            ))}
          </View>
        ) : favorites.isLoading ? (
          <View style={{ gap: 10, marginTop: spacing.md }}>
            <Skeleton height={64} />
            <Skeleton height={64} />
          </View>
        ) : favorites.isError ? (
          <StateFeedback type="error" message="Impossible de charger vos versets favoris." onRetry={() => favorites.refetch()} />
        ) : (favorites.data ?? []).length === 0 ? (
          <StateFeedback
            type="empty"
            icon={<Bookmark size={32} color={colors.textPrimary} strokeWidth={1.6} />}
            title="Aucun verset enregistré"
            message="Enregistrez un verset depuis la Bible ou le verset du jour sur l’accueil."
            actionTitle="Ouvrir la Bible"
            onAction={() => router.push('/(app)/(tabs)/bible')}
          />
        ) : (
          <View style={{ marginTop: spacing.sm }}>
            {(favorites.data ?? []).slice(0, 30).map((f) => {
              const nr = getBookByName(f.book)?.nr;
              return (
                <PressableScale
                  key={f.id}
                  onPress={() =>
                    router.push(nr ? `/(app)/(tabs)/bible?book=${nr}&chapter=${f.chapter}&verse=${f.verse}` : '/(app)/(tabs)/bible?tab=favorites')
                  }
                  scaleTo={0.985}
                  style={styles.verseRow}
                  accessibilityRole="button"
                  accessibilityLabel={`${f.book} ${f.chapter}:${f.verse}. ${f.verse_text}`}
                >
                  <View style={styles.verseBar} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.verseRef}>{`${f.book} ${f.chapter}:${f.verse}`}</Text>
                    <Text style={styles.verseText} numberOfLines={3}>{f.verse_text}</Text>
                  </View>
                </PressableScale>
              );
            })}
            <Text style={styles.translation}>{BIBLE_TRANSLATION_LABEL}</Text>
          </View>
        )}

        <Button
          title="Se déconnecter"
          variant="ghost"
          icon={<LogOut size={18} color={colors.primary} />}
          onPress={handleLogout}
          style={{ marginTop: spacing.xl, alignSelf: 'center' }}
        />
      </View>

      {/* ---------------- MENU (PARAMÈTRES) ---------------- */}
      <FormSheet visible={sheet === 'menu'} title="Paramètres" onClose={() => setSheet(null)}>
        {isAdmin ? (
          <>
            <Text style={styles.menuSection}>Administration</Text>
            {adminEntries.map((e, i) => renderMenuRow(e, i === adminEntries.length - 1))}
          </>
        ) : null}
        <Text style={styles.menuSection}>Préférences & sécurité</Text>
        <View style={styles.menuItem}>
          <Bell size={22} color={colors.textPrimary} strokeWidth={iconStroke.regular} />
          <View style={{ flex: 1 }}>
            <SwitchRow
              title="Rappels dans l’application"
              subtitle="Mise en avant de vos suivis à faire sur l’accueil."
              value={reminders}
              onValueChange={(v) => {
                setReminders(v);
                writeJson(storageKeys.reminderPreference, v);
              }}
            />
          </View>
        </View>
        {renderMenuRow({ key: 'password', label: 'Changer mon mot de passe', icon: <KeyRound size={22} color={colors.textPrimary} strokeWidth={iconStroke.regular} />, onPress: () => setSheet('password') })}
        {renderMenuRow({ key: 'privacy', label: 'Protection des données & éthique', icon: <Shield size={22} color={colors.success} strokeWidth={iconStroke.regular} />, onPress: () => setSheet('privacy') })}
        {renderMenuRow({ key: 'verses', label: 'Versets favoris', icon: <BookOpen size={22} color={colors.textPrimary} strokeWidth={iconStroke.regular} />, onPress: () => navigate('/(app)/(tabs)/bible?tab=favorites') }, true)}
        <PressableScale onPress={handleLogout} style={styles.logoutRow} accessibilityRole="button" accessibilityLabel="Se déconnecter">
          <LogOut size={22} color={colors.error} strokeWidth={iconStroke.regular} />
          <Text style={styles.logoutText}>Se déconnecter</Text>
        </PressableScale>
      </FormSheet>

      <FormSheet
        visible={sheet === 'profile'}
        title="Modifier le profil"
        onClose={() => setSheet(null)}
        busy={saveProfile.isPending}
        footer={<Button title="Enregistrer" onPress={profileForm.handleSubmit((d) => saveProfile.submit(d))} loading={saveProfile.isPending} fullWidth />}
      >
        <View style={styles.sheetAvatar}>
          <GradientAvatar name={name} size={72} />
        </View>
        <Controller control={profileForm.control} name="fullName" render={({ field: { value, onChange, onBlur } }) => (
          <Input label="Nom et prénom *" value={value ?? ''} onChangeText={onChange} onBlur={onBlur} error={profileForm.formState.errors.fullName?.message} />
        )} />
        <Controller control={profileForm.control} name="phone" render={({ field: { value, onChange, onBlur } }) => (
          <Input label="Téléphone (facultatif)" keyboardType="phone-pad" value={value ?? ''} onChangeText={onChange} onBlur={onBlur} error={profileForm.formState.errors.phone?.message} />
        )} />
      </FormSheet>

      <FormSheet
        visible={sheet === 'password'}
        title="Changer mon mot de passe"
        onClose={() => setSheet(null)}
        busy={savePassword.isPending}
        footer={<Button title="Mettre à jour" onPress={passwordForm.handleSubmit((d) => savePassword.submit(d))} loading={savePassword.isPending} fullWidth />}
      >
        <Controller control={passwordForm.control} name="password" render={({ field: { value, onChange, onBlur } }) => (
          <Input label="Nouveau mot de passe *" isPassword value={value} onChangeText={onChange} onBlur={onBlur} error={passwordForm.formState.errors.password?.message} />
        )} />
        <Controller control={passwordForm.control} name="confirmPassword" render={({ field: { value, onChange, onBlur } }) => (
          <Input label="Confirmation *" isPassword value={value} onChangeText={onChange} onBlur={onBlur} error={passwordForm.formState.errors.confirmPassword?.message} />
        )} />
      </FormSheet>

      <FormSheet visible={sheet === 'privacy'} title="Protection des données" onClose={() => setSheet(null)}>
        {[
          ['Consentement explicite', 'Aucune coordonnée d’une personne rencontrée n’est conservée sans son accord explicite, horodaté et révocable.'],
          ['Retrait immédiat', 'Le retrait du consentement annule automatiquement les suivis et bloque toute action de contact.'],
          ['Minimisation', 'Seules les informations strictement utiles sont demandées. Aucune donnée sensible (santé, opinions, famille) ne doit être saisie.'],
          ['Isolation des églises', 'Les données de votre église sont strictement isolées de celles des autres églises.'],
          ['Effacement', 'À la demande d’une personne, ses données identifiantes peuvent être effacées depuis sa fiche.'],
        ].map(([title, text]) => (
          <View key={title} style={styles.privacyItem}>
            <ShieldCheck size={18} color={colors.success} />
            <View style={{ flex: 1 }}>
              <Text style={styles.privacyTitle}>{title}</Text>
              <Text style={styles.privacyText}>{text}</Text>
            </View>
          </View>
        ))}
      </FormSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 900, alignSelf: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', minHeight: 52, marginRight: -8 },
  handle: { flex: 1, fontFamily: fonts.extraBold, fontSize: 21, color: colors.textPrimary, letterSpacing: -0.3 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.sm },
  counters: { flex: 1, flexDirection: 'row', justifyContent: 'space-around' },
  counter: { alignItems: 'center', minWidth: 64, minHeight: 48, justifyContent: 'center' },
  counterValue: { fontFamily: fonts.extraBold, fontSize: 18, color: colors.textPrimary },
  counterLabel: { fontFamily: fonts.regular, fontSize: 13, color: colors.textPrimary },
  name: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary, marginTop: spacing.md },
  role: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 1 },
  email: { fontFamily: fonts.regular, fontSize: 13, color: colors.textPrimary, marginTop: 1 },
  actionsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  highlights: { gap: spacing.md, paddingVertical: spacing.lg, paddingRight: spacing.lg },
  highlight: { alignItems: 'center', width: 76 },
  highlightLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.textPrimary, marginTop: 5, maxWidth: 76, textAlign: 'center' },
  highlightLabelActive: { fontFamily: fonts.bold },
  newHighlight: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
  tab: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1.5, borderTopColor: 'transparent', marginTop: -1 },
  tabOn: { borderTopColor: colors.textPrimary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -1, marginTop: 2 },
  gridCell: { padding: 1 },
  gridTile: { width: '100%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', gap: 8 },
  gridLabel: { fontFamily: fonts.bold, fontSize: 12, color: W, paddingHorizontal: 6, textAlign: 'center' },
  verseRow: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
  verseBar: { width: 3, borderRadius: 2, backgroundColor: colors.gold },
  verseRef: { fontFamily: fonts.extraBold, fontSize: 13, color: colors.goldDark },
  verseText: { ...typography.body, fontSize: 14, marginTop: 2 },
  translation: { ...typography.caption, marginTop: spacing.sm },
  menuSection: { fontFamily: fonts.bold, fontSize: 12, color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: spacing.md, marginBottom: 2 },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  menuItemLast: { borderBottomWidth: 0 },
  menuItemLabel: { fontFamily: fonts.semiBold, fontSize: 15, color: colors.textPrimary, flex: 1 },
  logoutRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, marginTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
  logoutText: { fontFamily: fonts.bold, fontSize: 15, color: colors.error },
  sheetAvatar: { alignItems: 'center', marginBottom: spacing.md },
  privacyItem: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
  privacyTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.midnight },
  privacyText: { ...typography.bodySecondary, marginTop: 2 },
});

export default function GuardedProfileScreen() {
  return (
    <RequirePermission perm="profile.edit">
      <ProfileScreen />
    </RequirePermission>
  );
}
