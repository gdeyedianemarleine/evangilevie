import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, Mail, Phone, ShieldCheck, Info, Users, ChevronRight, CheckCircle2, AlertTriangle, Church as ChurchIcon } from '../../../components/icons';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { AdminGuard } from '../../../components/layout/AdminGuard';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { DetailHeader, SectionTitle } from '../../../components/ui/Controls';
import { CountryPicker, CityPicker } from '../../../components/ui/CountryCityPicker';
import { AnimatedEntrance } from '../../../components/motion/AnimatedEntrance';
import { PressableScale } from '../../../components/motion/PressableScale';
import { ResponsiveGrid } from '../../../components/layout/ResponsiveGrid';
import { GradientAvatar, GradientRing } from '../../../components/visuals/Gradient';
import { ChurchVisualIdentityPicker } from '../../../components/visuals/ChurchIdentityBanner';
import { encodePresetLogoUrl, pickDefaultPreset } from '../../../lib/churchBranding';
import { useChurch } from '../../../hooks/useChurch';
import { usePermissions } from '../../../hooks/usePermissions';
import { updateChurch } from '../../../lib/churchAdmin';
import { churchSettingsSchema, ChurchSettingsFormData } from '../../../lib/schemas';
import { formatCountryLabel } from '../../../lib/geo';
import { colors, typography, spacing, borderRadius, fonts, iconStroke } from '../../../lib/theme';
import { useResponsive } from '../../../lib/responsive';

/**
 * ÉCRAN RÉSERVÉ AUX ADMINISTRATEURS D'ÉGLISE
 * Configuration de l'identité, des contacts et de l'activation de l'église.
 */
function ChurchSettingsContent() {
  const router = useRouter();
  const { activeChurch, refreshChurches } = useChurch();
  const { roleLabel } = usePermissions();
  const { isPhone } = useResponsive();
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ChurchSettingsFormData>({
    resolver: zodResolver(churchSettingsSchema),
    defaultValues: {
      name: activeChurch?.name ?? '',
      city: activeChurch?.city ?? '',
      country: activeChurch?.country ?? '',
      contact_email: activeChurch?.contact_email ?? '',
      phone: activeChurch?.phone ?? '',
      // Valeurs existantes conservées (évite d'effacer ces champs à l'enregistrement).
      denomination: activeChurch?.denomination ?? '',
      address: activeChurch?.address ?? '',
      description: activeChurch?.description ?? '',
      logo_url: activeChurch?.logo_url ?? encodePresetLogoUrl(pickDefaultPreset(activeChurch).id),
      display_name: activeChurch?.settings?.branding?.display_name ?? activeChurch?.name ?? '',
      welcome_message: activeChurch?.settings?.branding?.welcome_message ?? '',
      service_times: activeChurch?.settings?.branding?.service_times ?? '',
      join_policy: activeChurch?.settings?.branding?.join_policy ?? 'approval',
    },
  });

  const country = watch('country');
  const city = watch('city');
  const typedName = watch('name');
  const typedDenomination = watch('denomination');

  const onSubmit = async (data: ChurchSettingsFormData) => {
    if (!activeChurch || saving) return;

    try {
      setSaving(true);
      setErrorMessage(null);
      setSuccessMessage(null);

      const existingSettings = (activeChurch.settings && typeof activeChurch.settings === 'object') ? activeChurch.settings : {};
      const existingBranding = (existingSettings.branding && typeof existingSettings.branding === 'object') ? existingSettings.branding : {};

      await updateChurch(activeChurch.id, {
        name: data.name,
        city: data.city,
        country: data.country,
        contact_email: data.contact_email || null,
        phone: data.phone || null,
        denomination: data.denomination || null,
        address: data.address || null,
        description: data.description || null,
        logo_url: data.logo_url || null,
        settings: {
          ...existingSettings,
          branding: {
            ...existingBranding,
            display_name: data.display_name?.trim() || null,
            welcome_message: data.welcome_message?.trim() || null,
            service_times: data.service_times?.trim() || null,
            join_policy: data.join_policy || 'approval',
          },
        },
      });

      await refreshChurches();
      setSuccessMessage('Les informations de votre église ont été enregistrées.');
    } catch (e: any) {
      setErrorMessage(
        e.message ||
          "Impossible d'enregistrer. Seul l'administrateur de l'église peut modifier ces informations.",
      );
    } finally {
      setSaving(false);
    }
  };

  const gridMin = isPhone ? 999 : 260;
  const icon = (Comp: typeof Mail) => <Comp size={20} color={colors.textSecondary} strokeWidth={iconStroke.regular} />;

  return (
    <ScreenContainer scrollable withPadding>
      <View style={styles.container}>
        <DetailHeader title="Configuration de l’église" subtitle={`Connecté en tant que ${roleLabel}`} fallbackHref="/(app)/(tabs)/profile" />

        {/* En-tête façon profil */}
        <AnimatedEntrance direction="up" distance={10}>
          <View style={styles.hero}>
            <GradientRing size={84} thickness={3} gap={3}>
              <GradientAvatar name={activeChurch?.name} size={72} icon={<ChurchIcon size={30} color="#FFFFFF" strokeWidth={1.9} />} />
            </GradientRing>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.heroName} numberOfLines={2}>
                {activeChurch?.name ?? 'Mon église'}
              </Text>
              <Text style={styles.heroMeta} numberOfLines={2}>
                {[city, formatCountryLabel(country)].filter(Boolean).join(' · ') || 'Localisation à compléter'}
              </Text>
              <View style={[styles.statusPill, !activeChurch?.is_active && styles.statusPillOff]}>
                <View style={[styles.statusDot, { backgroundColor: activeChurch?.is_active ? colors.success : colors.textMuted }]} />
                <Text style={styles.statusText}>{activeChurch?.is_active ? 'Église active' : 'Église en pause'}</Text>
              </View>
            </View>
          </View>
        </AnimatedEntrance>

        <View style={styles.adminNote}>
          <ShieldCheck size={20} color={colors.goldDark} strokeWidth={iconStroke.regular} />
          <Text style={styles.adminNoteText}>
            Réservé aux administrateurs. Les modifications sont appliquées immédiatement et tracées.
          </Text>
        </View>

        {successMessage ? (
          <AnimatedEntrance direction="up" distance={10}>
            <View style={[styles.banner, styles.bannerSuccess]} accessibilityLiveRegion="polite">
              <CheckCircle2 size={20} color={colors.success} strokeWidth={iconStroke.regular} />
              <Text style={[styles.bannerText, { color: colors.success }]}>{successMessage}</Text>
            </View>
          </AnimatedEntrance>
        ) : null}

        {errorMessage ? (
          <AnimatedEntrance direction="up" distance={10}>
            <View style={[styles.banner, styles.bannerError]} accessibilityLiveRegion="polite">
              <AlertTriangle size={20} color={colors.error} strokeWidth={iconStroke.regular} />
              <Text style={[styles.bannerText, { color: colors.error }]}>{errorMessage}</Text>
            </View>
          </AnimatedEntrance>
        ) : null}

        {/* Identité */}
        <SectionTitle title="Identité visuelle de l'assemblée" />
        <Controller
          control={control}
          name="logo_url"
          render={({ field: { value, onChange } }) => (
            <ChurchVisualIdentityPicker
              value={value}
              onChange={onChange}
              churchName={typedName || activeChurch?.name}
              city={city || activeChurch?.city}
              country={country || activeChurch?.country}
              denomination={typedDenomination || activeChurch?.denomination}
            />
          )}
        />

        <SectionTitle title="Identité" />
        <Controller
          control={control}
          name="name"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Nom de l’église / assemblée *"
              placeholder="Église Évangélique de Cocody"
              onBlur={onBlur}
              onChangeText={onChange}
              value={value}
              error={errors.name?.message}
              leftIcon={icon(Building2)}
            />
          )}
        />
        <Controller
          control={control}
          name="denomination"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Dénomination / courant"
              placeholder="Évangélique, Assemblées de Dieu…"
              onBlur={onBlur}
              onChangeText={onChange}
              value={value ?? ''}
              error={errors.denomination?.message}
              helperText="Facultatif."
            />
          )}
        />
        <Controller
          control={control}
          name="description"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Présentation de l’assemblée"
              placeholder="Quelques mots sur votre église, ses activités, ses horaires…"
              multiline
              numberOfLines={4}
              style={styles.textarea}
              onBlur={onBlur}
              onChangeText={onChange}
              value={value ?? ''}
              error={errors.description?.message}
            />
          )}
        />

        {/* Localisation */}
        <SectionTitle title="Accueil & personnalisation de l’espace" />
        <Controller
          control={control}
          name="display_name"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Nom d’affichage court"
              placeholder="Ex. : Église de Cocody"
              onBlur={onBlur}
              onChangeText={onChange}
              value={value ?? ''}
              error={errors.display_name?.message}
              helperText="Nom affiché dans l’en-tête et le fil de votre communauté."
            />
          )}
        />
        <Controller
          control={control}
          name="welcome_message"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Message de bienvenue aux nouveaux membres"
              placeholder="Bienvenue dans notre famille spirituelle ! Que la grâce du Seigneur vous accompagne…"
              multiline
              numberOfLines={3}
              style={styles.textarea}
              onBlur={onBlur}
              onChangeText={onChange}
              value={value ?? ''}
              error={errors.welcome_message?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="service_times"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Horaires des cultes & réunions"
              placeholder="Dimanche 09h00 · Mercredi 18h30 · Vendredi 19h00"
              onBlur={onBlur}
              onChangeText={onChange}
              value={value ?? ''}
              error={errors.service_times?.message}
            />
          )}
        />

        {/* Localisation */}
        <SectionTitle title="Localisation" />
        <ResponsiveGrid minItemWidth={gridMin} gap={spacing.md} animate={false}>
          <Controller
            control={control}
            name="country"
            render={({ field: { onChange, value } }) => (
              <CountryPicker label="Pays *" value={value} onChange={(name) => onChange(name)} error={errors.country?.message} />
            )}
          />
          <Controller
            control={control}
            name="city"
            render={({ field: { onChange, value } }) => (
              <CityPicker label="Ville / commune *" country={country} value={value} onChange={onChange} error={errors.city?.message} />
            )}
          />
        </ResponsiveGrid>
        <Controller
          control={control}
          name="address"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Adresse du siège"
              placeholder="Cocody Angré, 8e Tranche, Rue L88"
              onBlur={onBlur}
              onChangeText={onChange}
              value={value ?? ''}
              error={errors.address?.message}
            />
          )}
        />

        {/* Contacts */}
        <SectionTitle title="Contacts officiels" />
        <ResponsiveGrid minItemWidth={gridMin} gap={spacing.md} animate={false}>
          <Controller
            control={control}
            name="contact_email"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="E-mail de contact"
                placeholder="contact@mon-eglise.org"
                keyboardType="email-address"
                autoCapitalize="none"
                onBlur={onBlur}
                onChangeText={onChange}
                value={value}
                error={errors.contact_email?.message}
                leftIcon={icon(Mail)}
              />
            )}
          />
          <Controller
            control={control}
            name="phone"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Téléphone"
                placeholder="+225 07 00 00 00 00"
                keyboardType="phone-pad"
                onBlur={onBlur}
                onChangeText={onChange}
                value={value ?? ''}
                error={errors.phone?.message}
                leftIcon={icon(Phone)}
              />
            )}
          />
        </ResponsiveGrid>

        <Button
          title="Enregistrer les modifications"
          onPress={handleSubmit(onSubmit)}
          loading={saving}
          disabled={saving}
          variant="primary"
          size="lg"
          fullWidth
          style={{ marginTop: spacing.lg }}
        />

        <SectionTitle title="Administration" />
        <PressableScale
          onPress={() => router.push('/(app)/church/members')}
          scaleTo={0.985}
          style={styles.linkRow}
          accessibilityRole="button"
          accessibilityLabel="Gérer les membres, rôles et invitations"
        >
          <Users size={22} color={colors.textPrimary} strokeWidth={iconStroke.regular} />
          <Text style={styles.linkText}>Membres, rôles & invitations</Text>
          <ChevronRight size={20} color={colors.textMuted} strokeWidth={iconStroke.regular} />
        </PressableScale>

        <View style={styles.noteBox}>
          <Info size={20} color={colors.textMuted} strokeWidth={iconStroke.regular} />
          <Text style={styles.noteText}>
            L’activation ou la suspension de l’espace et le plan d’abonnement sont gérés par la plateforme. Les modifications sont protégées côté serveur : seul un administrateur de cette église peut les valider.
          </Text>
        </View>
      </View>
    </ScreenContainer>
  );
}

export default function ChurchSettingsScreen() {
  return (
    <AdminGuard>
      <ChurchSettingsContent />
    </AdminGuard>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingBottom: spacing.xxl },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.xs },
  heroName: { fontFamily: fonts.extraBold, fontSize: 19, color: colors.textPrimary, letterSpacing: -0.2 },
  heroMeta: { ...typography.bodySecondary, marginTop: 2 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: spacing.sm,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: borderRadius.full,
    backgroundColor: colors.successLight,
  },
  statusPillOff: { backgroundColor: colors.inputFill },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontFamily: fonts.semiBold, fontSize: 12, color: colors.textPrimary },
  adminNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.goldLight,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  adminNoteText: { ...typography.bodySecondary, color: colors.textPrimary, flex: 1 },
  banner: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, borderRadius: borderRadius.lg, padding: spacing.md, marginTop: spacing.md },
  bannerSuccess: { backgroundColor: colors.successLight },
  bannerError: { backgroundColor: colors.errorLight },
  bannerText: { ...typography.bodySecondary, flex: 1, fontFamily: fonts.semiBold },
  textarea: { minHeight: 96, textAlignVertical: 'top' },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.separator,
  },
  linkText: { flex: 1, fontFamily: fonts.semiBold, fontSize: 15, color: colors.textPrimary },
  noteBox: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.lg },
  noteText: { ...typography.bodySecondary, color: colors.textSecondary, flex: 1 },
});
