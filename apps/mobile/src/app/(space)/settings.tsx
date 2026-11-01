import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { UserRound, Lock, Bell, Type, ShieldCheck, Info, ChevronRight, Minus, Plus } from '../../components/icons';
import { useAuth } from '../../hooks/useAuth';
import { useAppMutation } from '../../hooks/queries';
import { updateProfile } from '../../lib/supabaseData';
import { updatePassword, updateUserMetadata } from '../../lib/auth';
import { profileSchema, ProfileFormData, changePasswordSchema, ChangePasswordFormData } from '../../lib/schemas';
import { readJson, storageKeys, writeJson } from '../../lib/storage';
import { BIBLE_TRANSLATION_LABEL } from '../../lib/config';
import { ScreenContainer } from '../../components/layout/ScreenContainer';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { FormSheet } from '../../components/ui/FormSheet';
import { DetailHeader, SectionTitle, SwitchRow } from '../../components/ui/Controls';
import { PressableScale } from '../../components/motion';
import { colors, fonts, typography, spacing, borderRadius, iconStroke } from '../../lib/theme';

type Sheet = null | 'personal' | 'password' | 'privacy' | 'about';

/** Paramètres du compte : informations personnelles, sécurité, préférences. */
export default function SettingsScreen() {
  const params = useLocalSearchParams<{ section?: string }>();
  const { profile, user, refreshProfile } = useAuth();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [reminders, setReminders] = useState(true);
  const [fontSize, setFontSize] = useState(17);

  useEffect(() => {
    readJson<boolean>(storageKeys.reminderPreference, true).then(setReminders);
    readJson<number | null>(storageKeys.bibleFontSize, null).then((v) => v && setFontSize(v));
  }, []);

  const profileForm = useForm<ProfileFormData>({ resolver: zodResolver(profileSchema) });
  const passwordForm = useForm<ChangePasswordFormData>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const openPersonal = () => {
    profileForm.reset({ fullName: profile?.full_name ?? user?.user_metadata?.full_name ?? '', phone: profile?.phone ?? '' });
    setSheet('personal');
  };

  // Ouverture directe d'une section (ex. depuis le profil)
  useEffect(() => {
    if (params.section === 'personal') openPersonal();
    if (params.section === 'password') setSheet('password');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.section]);

  const saveProfile = useAppMutation({
    mutationFn: async (data: ProfileFormData) => {
      if (!user) throw new Error('Session expirée');
      await updateProfile(user.id, { fullName: data.fullName, phone: data.phone });
      await updateUserMetadata({ full_name: data.fullName.trim() }).catch(() => undefined);
      await refreshProfile();
    },
    successMessage: 'Informations mises à jour',
    onSuccess: () => setSheet(null),
  });

  const savePassword = useAppMutation({
    mutationFn: (data: ChangePasswordFormData) => updatePassword(data.password),
    successMessage: 'Mot de passe modifié',
    onSuccess: () => {
      setSheet(null);
      passwordForm.reset({ password: '', confirmPassword: '' });
    },
  });

  const changeFont = (delta: number) => {
    const next = Math.min(28, Math.max(13, fontSize + delta));
    setFontSize(next);
    writeJson(storageKeys.bibleFontSize, next);
  };

  const Row = ({ icon, label, value, onPress }: { icon: React.ReactNode; label: string; value?: string; onPress: () => void }) => (
    <PressableScale onPress={onPress} scaleTo={0.985} style={styles.row} accessibilityRole="button" accessibilityLabel={label}>
      {icon}
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        {value ? <Text style={styles.rowValue} numberOfLines={1}>{value}</Text> : null}
      </View>
      <ChevronRight size={18} color={colors.textMuted} />
    </PressableScale>
  );
  const icon = (I: typeof UserRound) => <I size={22} color={colors.textPrimary} strokeWidth={iconStroke.regular} />;

  return (
    <ScreenContainer scrollable>
      <DetailHeader title="Paramètres" fallbackHref="/(space)/profile" />

      <SectionTitle title="Compte" style={{ marginTop: spacing.lg }} />
      <View style={styles.group}>
        <Row icon={icon(UserRound)} label="Informations personnelles" value={profile?.full_name ?? undefined} onPress={openPersonal} />
        <Row icon={icon(Lock)} label="Mot de passe" value="Modifier votre mot de passe" onPress={() => setSheet('password')} />
      </View>

      <SectionTitle title="Préférences" style={{ marginTop: spacing.lg }} />
      <View style={[styles.group, { padding: spacing.md, gap: spacing.md }]}>
        <SwitchRow
          title="Rappels dans l'application"
          subtitle="Afficher les rappels de suivi et de lecture"
          value={reminders}
          onValueChange={(v) => {
            setReminders(v);
            writeJson(storageKeys.reminderPreference, v);
          }}
        />
        <View style={styles.fontRow}>
          {icon(Type)}
          <View style={{ flex: 1 }}>
            <Text style={styles.rowLabel}>Taille du texte biblique</Text>
            <Text style={[styles.preview, { fontSize, lineHeight: fontSize * 1.5 }]}>Car Dieu a tant aimé le monde…</Text>
          </View>
          <PressableScale onPress={() => changeFont(-1)} style={styles.fontBtn} accessibilityRole="button" accessibilityLabel="Réduire la taille du texte">
            <Minus size={18} color={colors.textPrimary} />
          </PressableScale>
          <Text style={styles.fontValue}>{fontSize}</Text>
          <PressableScale onPress={() => changeFont(1)} style={styles.fontBtn} accessibilityRole="button" accessibilityLabel="Agrandir la taille du texte">
            <Plus size={18} color={colors.textPrimary} />
          </PressableScale>
        </View>
      </View>

      <SectionTitle title="Confidentialité & informations" style={{ marginTop: spacing.lg }} />
      <View style={styles.group}>
        <Row icon={icon(ShieldCheck)} label="Mes données et mon consentement" onPress={() => setSheet('privacy')} />
        <Row icon={icon(Bell)} label="Messages de mon église" value="Gérés dans « Mon église »" onPress={() => setSheet('privacy')} />
        <Row icon={icon(Info)} label="À propos" value="Version 1.0.0" onPress={() => setSheet('about')} />
      </View>

      <View style={{ height: spacing.xxl }} />

      <FormSheet
        visible={sheet === 'personal'}
        title="Informations personnelles"
        onClose={() => setSheet(null)}
        busy={saveProfile.isPending}
        footer={<Button title="Enregistrer" onPress={profileForm.handleSubmit((d) => saveProfile.submit(d))} loading={saveProfile.isPending} style={{ flex: 1 }} />}
      >
        <Controller
          control={profileForm.control}
          name="fullName"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input label="Nom complet" value={value} onBlur={onBlur} onChangeText={onChange} error={profileForm.formState.errors.fullName?.message} autoComplete="name" />
          )}
        />
        <Controller
          control={profileForm.control}
          name="phone"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input label="Téléphone (facultatif)" value={value ?? ''} onBlur={onBlur} onChangeText={onChange} error={profileForm.formState.errors.phone?.message} keyboardType="phone-pad" />
          )}
        />
        <Input label="Identifiant de connexion" value={user?.email ?? user?.phone ?? ''} editable={false} helperText="L'adresse e-mail ou le téléphone vérifié ne peut pas être modifié ici." />
      </FormSheet>

      <FormSheet
        visible={sheet === 'password'}
        title="Changer le mot de passe"
        onClose={() => setSheet(null)}
        busy={savePassword.isPending}
        footer={<Button title="Valider" onPress={passwordForm.handleSubmit((d) => savePassword.submit(d))} loading={savePassword.isPending} style={{ flex: 1 }} />}
      >
        <Controller
          control={passwordForm.control}
          name="password"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input label="Nouveau mot de passe" isPassword value={value} onBlur={onBlur} onChangeText={onChange} error={passwordForm.formState.errors.password?.message} autoComplete="new-password" />
          )}
        />
        <Controller
          control={passwordForm.control}
          name="confirmPassword"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input label="Confirmer le mot de passe" isPassword value={value} onBlur={onBlur} onChangeText={onChange} error={passwordForm.formState.errors.confirmPassword?.message} autoComplete="new-password" />
          )}
        />
      </FormSheet>

      <FormSheet visible={sheet === 'privacy'} title="Mes données" onClose={() => setSheet(null)}>
        <Text style={styles.sheetText}>
          • Votre compte ne contient que votre nom, votre identifiant de connexion et, si vous le souhaitez, votre téléphone.{'\n\n'}
          • Votre journal de croissance spirituelle et la progression de vos cours ne sont visibles que par vous.{'\n\n'}
          • Si une église vous a rencontré(e) et enregistré(e) avec votre accord, vous pouvez à tout moment retirer votre consentement ou délier votre compte depuis l’onglet « Mon église » : tout contact s’arrête immédiatement.{'\n\n'}
          • Le compagnon spirituel est une IA hors ligne : elle fonctionne sur votre téléphone, sans Internet, et vos demandes ne sont envoyées nulle part.
        </Text>
      </FormSheet>

      <FormSheet visible={sheet === 'about'} title="À propos d’Évangile Connect" onClose={() => setSheet(null)}>
        <Text style={styles.sheetText}>
          Évangile Connect · version 1.0.0{'\n\n'}
          Bible : {BIBLE_TRANSLATION_LABEL}, domaine public, intégrée à l’application (lecture hors ligne).{'\n\n'}
          Icônes : UIcons by Flaticon (flaticon.com/uicons).{'\n\n'}
          Conçu pour la gloire de Dieu, au service des églises locales et de l’évangélisation respectueuse.
        </Text>
      </FormSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  group: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
    minHeight: 56,
  },
  rowLabel: { fontFamily: fonts.semiBold, fontSize: 15, color: colors.textPrimary },
  rowValue: { ...typography.caption, marginTop: 2 },
  fontRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  preview: { fontFamily: fonts.regular, color: colors.textSecondary, marginTop: 4 },
  fontBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.inputFill, alignItems: 'center', justifyContent: 'center' },
  fontValue: { fontFamily: fonts.bold, fontSize: 14, color: colors.textPrimary, minWidth: 22, textAlign: 'center' },
  sheetText: { ...typography.body, lineHeight: 23, color: colors.textPrimary },
});
