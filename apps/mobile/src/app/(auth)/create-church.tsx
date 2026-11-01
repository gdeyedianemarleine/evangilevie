import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, CheckSquare, Square, Church as ChurchIcon, MapPin } from '../../components/icons';
import { useChurch } from '../../hooks/useChurch';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../components/ui/Toast';
import { getChurchDirectory } from '../../lib/churchAdmin';
import { createChurchSchema, CreateChurchFormData } from '../../lib/schemas';
import { ScreenContainer } from '../../components/layout/ScreenContainer';
import { ResponsiveGrid } from '../../components/layout/ResponsiveGrid';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ChipGroup, DetailHeader } from '../../components/ui/Controls';
import { sheetFieldLabel } from '../../components/ui/FormSheet';
import { AnimatedEntrance, PressableScale } from '../../components/motion';
import { useResponsive } from '../../lib/responsive';
import { CountryPicker, CityPicker } from '../../components/ui/CountryCityPicker';
import { DEFAULT_COUNTRY_CODE, getCountry } from '../../lib/geo';
import { colors, fonts, typography, spacing, borderRadius, iconStroke } from '../../lib/theme';
import { ChurchVisualIdentityPicker } from '../../components/visuals/ChurchIdentityBanner';

const DENOMINATIONS = [
  'Évangélique',
  'Assemblées de Dieu',
  'Baptiste',
  'Pentecôtiste',
  'Méthodiste',
  'Presbytérienne',
  'Indépendante',
  'Autre',
].map((d) => ({ value: d, label: d }));


const normalize = (v: string) => v.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

export default function CreateChurchScreen() {
  const router = useRouter();
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();
  const { createChurch } = useChurch();
  const { isPhone } = useResponsive();
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  React.useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/(auth)/login');
    }
  }, [user, authLoading, router]);

  const directory = useQuery({ queryKey: ['church-directory'], queryFn: getChurchDirectory, staleTime: 600000 });

  const { control, handleSubmit, watch, setValue, formState: { errors } } = useForm<CreateChurchFormData>({
    resolver: zodResolver(createChurchSchema),
    defaultValues: {
      name: '',
      denomination: 'Évangélique',
      country: getCountry(DEFAULT_COUNTRY_CODE)?.name ?? "Côte d'Ivoire",
      city: '',
      address: '',
      phone: '',
      email: '',
      description: '',
      logo_url: 'theme:sanctuary_gold',
      termsAccepted: false as unknown as true,
    },
  });

  const typedName = watch('name');
  const typedCity = watch('city');
  const typedCountry = watch('country');
  const typedDenomination = watch('denomination');
  const termsAccepted = watch('termsAccepted');

  // Détection prudente de doublons (si l'annuaire est disponible).
  const similarChurch = useMemo(() => {
    const key = normalize(typedName || '');
    if (key.length < 4) return null;
    return (directory.data ?? []).find((c) => {
      const other = normalize(c.name);
      return other.includes(key) || key.includes(other);
    });
  }, [typedName, directory.data]);

  const onSubmit = async (data: CreateChurchFormData) => {
    if (submitting) return;
    setSubmitting(true);
    setServerError(null);
    const { church, error } = await createChurch({
      name: data.name,
      city: data.city,
      country: data.country,
      denomination: data.denomination || undefined,
      address: data.address || undefined,
      phone: data.phone || undefined,
      email: data.email || undefined,
      description: data.description || undefined,
      logo_url: data.logo_url || 'theme:sanctuary_gold',
    });
    setSubmitting(false);
    if (error || !church) {
      setServerError(error?.message ?? "Impossible de créer l'église.");
      return;
    }
    toast.success('Espace créé', `Vous êtes administrateur de « ${church.name} ».`);
    router.replace('/(app)/(tabs)');
  };

  const field = (
    name: keyof CreateChurchFormData,
    label: string,
    placeholder: string,
    extra: Record<string, unknown> = {},
  ) => (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, onBlur, value } }) => (
        <Input
          label={label}
          placeholder={placeholder}
          value={String(value ?? '')}
          onBlur={onBlur}
          onChangeText={onChange}
          error={(errors as any)[name]?.message}
          {...extra}
        />
      )}
    />
  );

  if (!authLoading && !user) {
    return (
      <ScreenContainer scrollable={false} withPadding>
        <DetailHeader
          title="Création d'église protégée"
          subtitle="Authentification requise"
          fallbackHref="/(auth)/login"
        />
        <View style={styles.card}>
          <View style={styles.warning}>
            <AlertTriangle color={colors.warning} size={24} />
            <Text style={styles.warningText}>
              Pour créer et administrer un espace d'église sécurisé sur Évangile Connect, vous devez être connecté à votre compte utilisateur.
            </Text>
          </View>
          <Button
            title="Se connecter à mon compte"
            variant="primary"
            fullWidth
            onPress={() => router.replace('/(auth)/login')}
          />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer scrollable withPadding>
      <View style={styles.content}>
        <DetailHeader
          title="Créer l'espace de votre église"
          subtitle="Vous en deviendrez l'administrateur et pourrez inviter vos membres."
          fallbackHref="/(auth)/select-church"
        />

        <AnimatedEntrance direction="up" distance={12}>
          <View style={[styles.card, isPhone && styles.cardPhone]}>
            <View style={styles.cardHeader}>
              <ChurchIcon size={20} color={colors.primary} strokeWidth={iconStroke.regular} />
              <Text style={styles.cardTitle}>Identité de l'église</Text>
            </View>
            {field('name', "Nom de l'église *", 'Ex : Église Évangélique de Cocody')}
            {similarChurch && (
              <View style={styles.warning}>
                <AlertTriangle size={20} color={colors.warning} strokeWidth={iconStroke.regular} />
                <Text style={styles.warningText}>
                  Une église au nom proche existe déjà : « {similarChurch.name} »
                  {similarChurch.city ? ` (${similarChurch.city})` : ''}. Vérifiez qu'il ne s'agit pas de la vôtre avant de continuer.
                </Text>
              </View>
            )}
            <Text style={sheetFieldLabel.label}>Dénomination</Text>
            <Controller
              control={control}
              name="denomination"
              render={({ field: { value, onChange } }) => (
                <ChipGroup options={DENOMINATIONS} value={value || ''} onChange={onChange} accessibilityLabel="Dénomination" />
              )}
            />
            <View style={{ height: spacing.md }} />
            {field('description', 'Présentation (facultatif)', 'Quelques mots sur votre assemblée', { multiline: true, numberOfLines: 3 })}
            <View style={{ height: spacing.md }} />
            <Controller
              control={control}
              name="logo_url"
              render={({ field: { value, onChange } }) => (
                <ChurchVisualIdentityPicker
                  value={value}
                  onChange={onChange}
                  churchName={typedName || 'Mon Église'}
                  city={typedCity}
                  country={typedCountry}
                  denomination={typedDenomination}
                />
              )}
            />
          </View>
        </AnimatedEntrance>

        <AnimatedEntrance direction="up" delay={80} distance={12}>
          <View style={[styles.card, isPhone && styles.cardPhone]}>
            <View style={styles.cardHeader}>
              <MapPin size={20} color={colors.primary} strokeWidth={iconStroke.regular} />
              <Text style={styles.cardTitle}>Localisation & contact</Text>
            </View>
            <ResponsiveGrid minItemWidth={isPhone ? 999 : 240} gap={spacing.md}>
              <Controller
                control={control}
                name="country"
                render={({ field: { value, onChange } }) => (
                  <CountryPicker label="Pays *" value={value} onChange={(name) => onChange(name)} error={errors.country?.message} />
                )}
              />
              <Controller
                control={control}
                name="city"
                render={({ field: { value, onChange } }) => (
                  <CityPicker label="Ville / commune *" country={typedCountry} value={value ?? ''} onChange={onChange} error={errors.city?.message} />
                )}
              />
              {field('address', 'Adresse (facultatif)', 'Rue, quartier')}
              {field('phone', 'Téléphone (facultatif)', '+225 07 00 00 00 00', { keyboardType: 'phone-pad' })}
              {field('email', 'E-mail de contact (facultatif)', 'contact@mon-eglise.org', {
                keyboardType: 'email-address',
                autoCapitalize: 'none',
              })}
            </ResponsiveGrid>
            {typedCity ? null : <Text style={styles.hint}>La ville permet à vos membres de retrouver votre église.</Text>}
          </View>
        </AnimatedEntrance>

        <AnimatedEntrance direction="up" delay={140} distance={12}>
          <PressableScale
            style={styles.termsRow}
            onPress={() => setValue('termsAccepted', (!termsAccepted) as true, { shouldValidate: true })}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: Boolean(termsAccepted) }}
            accessibilityLabel="J'accepte les conditions d'utilisation"
          >
            {termsAccepted ? <CheckSquare size={24} color={colors.primary} strokeWidth={iconStroke.active} /> : <Square size={24} color={colors.textSecondary} strokeWidth={iconStroke.regular} />}
            <Text style={styles.termsText}>
              J'accepte les conditions d'utilisation et m'engage à respecter la confidentialité et le consentement des personnes rencontrées.
            </Text>
          </PressableScale>
          {errors.termsAccepted && <Text style={styles.errorText}>{errors.termsAccepted.message}</Text>}
          {serverError && (
            <View style={[styles.warning, { backgroundColor: colors.errorLight }]}>
              <AlertTriangle size={20} color={colors.error} strokeWidth={iconStroke.regular} />
              <Text style={[styles.warningText, { color: colors.error }]}>{serverError}</Text>
            </View>
          )}
          <Button
            title="Créer l'espace de mon église"
            onPress={handleSubmit(onSubmit)}
            loading={submitting}
            variant="primary"
            size="lg"
            fullWidth
            style={{ marginTop: spacing.md }}
          />
        </AnimatedEntrance>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingBottom: spacing.xxl },
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  cardPhone: { padding: spacing.lg, borderRadius: borderRadius.lg },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  cardTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.midnight },
  warning: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.warningLight,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  warningText: { ...typography.bodySecondary, color: colors.textPrimary, flex: 1 },
  hint: { ...typography.caption, marginTop: spacing.xs },
  termsRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingVertical: spacing.sm, minHeight: 44 },
  termsText: { ...typography.bodySecondary, color: colors.textPrimary, flex: 1, fontSize: 14, lineHeight: 20 },
  errorText: { ...typography.caption, fontSize: 12, color: colors.error, marginBottom: spacing.sm },
});
