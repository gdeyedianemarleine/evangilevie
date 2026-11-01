import React from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { Church as ChurchIcon, MapPin, Sparkles, CheckCircle2 } from '../icons';
import {
  CHURCH_VISUAL_PRESETS,
  ChurchVisualPreset,
  resolveChurchBranding,
} from '../../lib/churchBranding';
import { PressableScale } from '../motion/PressableScale';
import { GradientAvatar, GradientRing } from './Gradient';
import { colors, fonts, spacing, borderRadius, shadows, typography } from '../../lib/theme';

interface ChurchIdentityBannerProps {
  church?: {
    id?: string | null;
    name?: string | null;
    city?: string | null;
    country?: string | null;
    denomination?: string | null;
    description?: string | null;
    logo_url?: string | null;
  } | null;
  height?: number;
  compact?: boolean;
  onPress?: () => void;
  rightBadgeLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Bannière d'identité visuelle d'une église avec photographie HD de personnes physiques,
 * emblème de l'assemblée, couleurs d'accentuation et devise spirituelle.
 */
export const ChurchIdentityBanner: React.FC<ChurchIdentityBannerProps> = ({
  church,
  height = 188,
  compact = false,
  onPress,
  rightBadgeLabel,
  style,
}) => {
  const branding = resolveChurchBranding(church);
  const name = church?.name?.trim() || 'Évangile Connect';
  const location = [church?.city, church?.country].filter(Boolean).join(' · ');
  const badgeLabel = rightBadgeLabel || church?.denomination || branding.preset.label;

  const content = (
    <View
      style={[
        styles.bannerContainer,
        { height: compact ? 132 : height, borderColor: branding.accent },
        style,
      ]}
    >
      <Image
        source={branding.bannerSource}
        style={styles.bannerImage}
        resizeMode="cover"
      />
      {/* Voile d'assombrissement assurant un contraste WCAG AA sur le texte blanc */}
      <View
        style={[
          styles.overlay,
          { backgroundColor: 'rgba(20, 33, 61, 0.56)' },
        ]}
      />
      <View
        style={[
          styles.accentBar,
          { backgroundColor: branding.accent },
        ]}
      />

      {/* Badge supérieur (dénomination ou identité) */}
      <View style={styles.topRow}>
        <View
          style={[
            styles.identityPill,
            { backgroundColor: 'rgba(20, 33, 61, 0.82)', borderColor: branding.accent },
          ]}
        >
          <Sparkles size={12} color={colors.gold} strokeWidth={2} />
          <Text style={styles.identityPillText} numberOfLines={1}>
            {badgeLabel}
          </Text>
        </View>
      </View>

      {/* Informations de l'église en bas de bannière */}
      <View style={styles.bottomRow}>
        <GradientRing size={compact ? 48 : 56} thickness={2.5} gap={2}>
          <GradientAvatar
            name={name}
            size={compact ? 40 : 48}
            palette={branding.palette}
            icon={<ChurchIcon size={compact ? 20 : 24} color="#FFFFFF" strokeWidth={1.9} />}
          />
        </GradientRing>

        <View style={styles.textColumn}>
          <Text style={[styles.churchName, compact && styles.churchNameCompact]} numberOfLines={1}>
            {name}
          </Text>
          {location ? (
            <View style={styles.locationRow}>
              <MapPin size={13} color={colors.goldLight} strokeWidth={2} />
              <Text style={styles.locationText} numberOfLines={1}>
                {location}
              </Text>
            </View>
          ) : null}
          {!compact && (
            <Text style={styles.mottoText} numberOfLines={2}>
              « {branding.motto} »
            </Text>
          )}
        </View>
      </View>
    </View>
  );

  if (onPress) {
    return (
      <PressableScale
        onPress={onPress}
        scaleTo={0.985}
        accessibilityRole="button"
        accessibilityLabel={`Espace de l'église ${name}`}
      >
        {content}
      </PressableScale>
    );
  }

  return content;
};

interface ChurchVisualIdentityPickerProps {
  value?: string | null;
  onChange: (token: string) => void;
  churchName?: string;
  churchCity?: string | null;
  churchDenomination?: string | null;
  city?: string | null;
  country?: string | null;
  denomination?: string | null;
}

/**
 * Sélecteur interactif permettant à chaque église de choisir son identité visuelle
 * parmi les 5 bannières HD de croyants et palettes identitaires.
 */
export const ChurchVisualIdentityPicker: React.FC<ChurchVisualIdentityPickerProps> = ({
  value,
  onChange,
  churchName,
  churchCity,
  churchDenomination,
  city,
  country,
  denomination,
}) => {
  const effectiveCity = city ?? churchCity ?? undefined;
  const effectiveDenomination = denomination ?? churchDenomination ?? undefined;
  const currentBranding = resolveChurchBranding({
    name: churchName,
    denomination: effectiveDenomination,
    logo_url: value,
  });

  return (
    <View style={styles.pickerWrap}>
      <Text style={styles.pickerTitle}>Identité visuelle de l’église</Text>
      <Text style={styles.pickerSubtitle}>
        Chaque église dispose de sa propre bannière HD et de son ambiance chromatique dans l’application.
      </Text>

      {/* Aperçu en temps réel */}
      <ChurchIdentityBanner
        church={{
          name: churchName || 'Votre Assemblée',
          city: effectiveCity || 'Votre ville',
          country: country || undefined,
          denomination: effectiveDenomination,
          logo_url: value || currentBranding.preset.token,
        }}
        height={168}
        style={{ marginBottom: spacing.md }}
      />

      {/* Grille des thèmes visuels HD */}
      <View style={styles.presetGrid}>
        {CHURCH_VISUAL_PRESETS.map((preset: ChurchVisualPreset) => {
          const selected =
            value === preset.token ||
            (!value && currentBranding.preset.id === preset.id);

          return (
            <PressableScale
              key={preset.id}
              onPress={() => onChange(preset.token)}
              scaleTo={0.97}
              style={[
                styles.presetCard,
                selected && { borderColor: preset.accent, borderWidth: 2 },
              ]}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={`Identité visuelle ${preset.label} : ${preset.subtitle}`}
            >
              <View style={styles.presetThumbWrap}>
                <Image
                  source={preset.banner}
                  style={styles.presetThumb}
                  resizeMode="cover"
                />
                <View style={styles.presetThumbOverlay} />
                <View
                  style={[
                    styles.presetColorDot,
                    { backgroundColor: preset.accent },
                  ]}
                />
                {selected && (
                  <View style={styles.selectedCheck}>
                    <CheckCircle2 size={18} color="#FFFFFF" strokeWidth={2.3} />
                  </View>
                )}
              </View>
              <View style={styles.presetInfo}>
                <Text style={styles.presetLabel} numberOfLines={1}>
                  {preset.label}
                </Text>
                <Text style={styles.presetSub} numberOfLines={1}>
                  {preset.subtitle}
                </Text>
              </View>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bannerContainer: {
    width: '100%',
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    backgroundColor: colors.midnight,
    borderWidth: 1.5,
    justifyContent: 'space-between',
    padding: spacing.md,
    ...shadows.card,
  },
  bannerImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
  },
  accentBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 4,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  identityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    maxWidth: '80%',
  },
  identityPillText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.gold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  textColumn: {
    flex: 1,
    minWidth: 0,
  },
  churchName: {
    fontFamily: fonts.heading,
    fontSize: 20,
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  churchNameCompact: {
    fontSize: 17,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  locationText: {
    fontFamily: fonts.semiBold,
    fontSize: 12,
    color: colors.goldLight,
  },
  mottoText: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.88)',
    marginTop: 4,
    fontStyle: 'italic',
    lineHeight: 17,
  },
  pickerWrap: {
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  pickerTitle: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.midnight,
    marginBottom: 2,
  },
  pickerSubtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    lineHeight: 18,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  presetCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  presetThumbWrap: {
    width: '100%',
    height: 76,
    backgroundColor: colors.midnight,
  },
  presetThumb: {
    width: '100%',
    height: '100%',
  },
  presetThumbOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(20, 33, 61, 0.28)',
  },
  presetColorDot: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  selectedCheck: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: colors.primary,
    borderRadius: 12,
    padding: 2,
  },
  presetInfo: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  presetLabel: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.midnight,
  },
  presetSub: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
  },
});
