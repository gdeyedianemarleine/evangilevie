// ====================================================================
// ÉVANGILE CONNECT — CONTRÔLES DE FORMULAIRE & DE LISTE PARTAGÉS
// Recherche, puces de filtre, contrôle segmenté, interrupteur,
// sélection de date, avatar, en-tête de détail, tuile statistique,
// mini-graphique en barres. Cibles tactiles ≥ 44 px, accessibilité.
// ====================================================================

import React from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, View, ViewStyle, StyleProp } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronLeft, Search, X, Calendar } from '../icons';
import { colors, fonts, spacing, borderRadius, typography, shadows, iconStroke } from '../../lib/theme';
import { GradientAvatar, GradientRing } from '../visuals/Gradient';
import { quickDates } from '../../lib/dates';
import { PressableScale } from '../motion/PressableScale';
import { AnimatedEntrance } from '../motion/AnimatedEntrance';

// --------------------------------------------------------------------
// BARRE DE RECHERCHE
// --------------------------------------------------------------------
export const SearchBar: React.FC<{
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
}> = ({ value, onChangeText, placeholder = 'Rechercher…', style }) => (
  <View style={[styles.search, style]}>
    <Search size={18} color={colors.textSecondary} strokeWidth={iconStroke.regular} />
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      style={styles.searchInput}
      numberOfLines={1}
      multiline={false}
      maxFontSizeMultiplier={1.3}
      accessibilityLabel={placeholder}
      returnKeyType="search"
      autoCorrect={false}
    />
    {value ? (
      <PressableScale onPress={() => onChangeText('')} style={styles.searchClear} accessibilityRole="button" accessibilityLabel="Effacer la recherche">
        <View style={styles.searchClearDot}>
          <X size={12} color={colors.textWhite} strokeWidth={3} />
        </View>
      </PressableScale>
    ) : null}
  </View>
);

// --------------------------------------------------------------------
// PUCES (sélection simple ou multiple)
// --------------------------------------------------------------------
export interface ChipOption<T extends string = string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

export function ChipGroup<T extends string = string>({
  options,
  value,
  onChange,
  multiple,
  scrollable,
  style,
  accessibilityLabel,
}: {
  options: ChipOption<T>[];
  value: T | T[] | null | undefined;
  onChange: (value: any) => void;
  multiple?: boolean;
  scrollable?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const selected = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  const toggle = (v: T) => {
    if (multiple) {
      const current = Array.isArray(value) ? value : [];
      onChange(current.includes(v) ? current.filter((x) => x !== v) : [...current, v]);
    } else {
      onChange(v);
    }
  };
  const chips = options.map((opt) => {
    const isOn = selected(opt.value);
    return (
      <PressableScale
        key={opt.value}
        onPress={() => toggle(opt.value)}
        scaleTo={0.95}
        style={[styles.chip, isOn && styles.chipOn]}
        accessibilityRole={multiple ? 'checkbox' : 'radio'}
        accessibilityState={multiple ? { checked: isOn } : { selected: isOn }}
        accessibilityLabel={opt.label}
      >
        {opt.icon}
        <Text style={[styles.chipText, isOn && styles.chipTextOn]} numberOfLines={1}>
          {opt.label}
        </Text>
      </PressableScale>
    );
  });
  if (scrollable) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.chipRow, styles.chipRowScroll]}
        // flexGrow: 0 — sinon le ScrollView horizontal s'étire sur toute la
        // hauteur disponible d'un écran défilant (puces géantes sur Android).
        style={[styles.chipScroll, style]}
        accessibilityLabel={accessibilityLabel}
      >
        {chips}
      </ScrollView>
    );
  }
  return (
    <View style={[styles.chipRow, styles.chipWrap, style]} accessibilityLabel={accessibilityLabel}>
      {chips}
    </View>
  );
}

// --------------------------------------------------------------------
// CONTRÔLE SEGMENTÉ
// --------------------------------------------------------------------
export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  style,
}: {
  segments: Array<{ value: T; label: string; icon?: (active: boolean) => React.ReactNode; count?: number }>;
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.segment, style]} accessibilityRole="tablist">
      {segments.map((s) => {
        const active = s.value === value;
        return (
          <PressableScale
            key={s.value}
            onPress={() => onChange(s.value)}
            scaleTo={0.97}
            style={[styles.segmentBtn, active && styles.segmentBtnOn]}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={s.label}
          >
            {s.icon?.(active)}
            <Text style={[styles.segmentText, active && styles.segmentTextOn]} numberOfLines={1}>
              {s.label}
            </Text>
            {typeof s.count === 'number' && s.count > 0 ? (
              <View style={[styles.segmentCount, active && styles.segmentCountOn]}>
                <Text style={[styles.segmentCountText, active && { color: colors.textWhite }]}>{s.count}</Text>
              </View>
            ) : null}
          </PressableScale>
        );
      })}
    </View>
  );
}

// --------------------------------------------------------------------
// INTERRUPTEUR AVEC LIBELLÉ
// --------------------------------------------------------------------
export const SwitchRow: React.FC<{
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
}> = ({ title, subtitle, value, onValueChange, disabled }) => (
  <View style={styles.switchRow}>
    <View style={{ flex: 1 }}>
      <Text style={styles.switchTitle}>{title}</Text>
      {subtitle ? <Text style={styles.switchSubtitle}>{subtitle}</Text> : null}
    </View>
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      trackColor={{ false: colors.border, true: colors.primary }}
      thumbColor={colors.surface}
      accessibilityLabel={title}
    />
  </View>
);

// --------------------------------------------------------------------
// SÉLECTEUR DE DATE (raccourcis + saisie AAAA-MM-JJ)
// --------------------------------------------------------------------
export const DateQuickPicker: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chipRow, styles.chipRowScroll]}>
    {quickDates().map((d) => {
      const on = d.value === value;
      return (
        <PressableScale
          key={d.label}
          onPress={() => onChange(d.value)}
          style={[styles.chip, on && styles.chipOn]}
          accessibilityRole="radio"
          accessibilityState={{ selected: on }}
          accessibilityLabel={`${d.label} (${d.value})`}
        >
          <Calendar size={13} color={on ? colors.textWhite : colors.primary} />
          <Text style={[styles.chipText, on && styles.chipTextOn]}>{d.label}</Text>
        </PressableScale>
      );
    })}
  </ScrollView>
);

// --------------------------------------------------------------------
// AVATAR À INITIALES
// --------------------------------------------------------------------
export const Avatar: React.FC<{
  name?: string | null;
  size?: number;
  tone?: 'primary' | 'gold' | 'midnight' | 'auto';
  /** Anneau dégradé façon « story » (ex. consentement actif) ; 'space' réserve la place sans anneau */
  ring?: boolean | 'seen' | 'space';
}> = ({ name, size = 40, tone = 'auto', ring }) => {
  const palette =
    tone === 'gold'
      ? (['#D4A84F', '#F08A3C'] as const)
      : tone === 'midnight'
        ? (['#14213D', '#2563EB'] as const)
        : tone === 'primary'
          ? (['#2563EB', '#8B3FD1'] as const)
          : undefined;
  if (!ring) return <GradientAvatar name={name} size={size} palette={palette} />;
  const outer = size + 8;
  if (ring === 'space') {
    return (
      <View style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}>
        <GradientAvatar name={name} size={size} palette={palette} />
      </View>
    );
  }
  return (
    <GradientRing size={outer} thickness={2} gap={2} colors={ring === 'seen' ? 'seen' : 'story'}>
      <GradientAvatar name={name} size={size} palette={palette} />
    </GradientRing>
  );
};

// --------------------------------------------------------------------
// EN-TÊTE D'ÉCRAN DE DÉTAIL (retour + titre + action)
// --------------------------------------------------------------------
export const DetailHeader: React.FC<{
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  fallbackHref?: string;
}> = ({ title, subtitle, right, fallbackHref = '/(app)/(tabs)' }) => {
  const router = useRouter();
  return (
    <AnimatedEntrance direction="down" distance={8} duration={220}>
      <View style={styles.detailHeader}>
        <PressableScale
          onPress={() => (router.canGoBack() ? router.back() : router.replace(fallbackHref as any))}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <ChevronLeft size={28} color={colors.textPrimary} strokeWidth={iconStroke.regular} />
        </PressableScale>
        <View style={{ flex: 1 }}>
          <Text style={styles.detailTitle} numberOfLines={2} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? <Text style={styles.detailSubtitle} numberOfLines={2}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
    </AnimatedEntrance>
  );
};

// --------------------------------------------------------------------
// TITRE DE SECTION
// --------------------------------------------------------------------
export const SectionTitle: React.FC<{ title: string; action?: React.ReactNode; style?: StyleProp<ViewStyle> }> = ({
  title,
  action,
  style,
}) => (
  <View style={[styles.sectionRow, style]}>
    <Text style={styles.sectionTitle} accessibilityRole="header">
      {title}
    </Text>
    {action}
  </View>
);

// --------------------------------------------------------------------
// TUILE STATISTIQUE
// --------------------------------------------------------------------
export const StatTile: React.FC<{
  label: string;
  value: React.ReactNode;
  icon?: React.ReactNode;
  accent?: string;
  onPress?: () => void;
  hint?: string;
}> = ({ label, value, icon, accent = colors.primary, onPress, hint }) => {
  const content = (
    <View style={[styles.statTile, { borderLeftColor: accent }]}>
      <View style={styles.statTop}>
        {icon}
        <Text style={styles.statValue}>{value}</Text>
      </View>
      <Text style={styles.statLabel} numberOfLines={2}>
        {label}
      </Text>
      {hint ? <Text style={styles.statHint}>{hint}</Text> : null}
    </View>
  );
  if (!onPress) return content;
  return (
    <PressableScale onPress={onPress} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={`${label}`}>
      {content}
    </PressableScale>
  );
};

// --------------------------------------------------------------------
// MINI-GRAPHIQUE EN BARRES (sans dépendance)
// --------------------------------------------------------------------
export const MiniBarChart: React.FC<{
  data: Array<{ label: string; count: number }>;
  height?: number;
  color?: string;
  accessibilityLabel?: string;
}> = ({ data, height = 120, color = colors.primary, accessibilityLabel }) => {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <View
      style={styles.chart}
      accessible
      accessibilityLabel={accessibilityLabel ?? data.map((d) => `${d.label} : ${d.count}`).join(', ')}
    >
      <View style={[styles.chartBars, { height }]}>
        {data.map((d, i) => (
          <View key={`${d.label}-${i}`} style={styles.chartCol}>
            <Text style={styles.chartValue}>{d.count > 0 ? d.count : ''}</Text>
            <View
              style={{
                width: '62%',
                height: Math.max(4, (d.count / max) * (height - 22)),
                backgroundColor: i === data.length - 1 ? colors.gold : color,
                borderRadius: 6,
                opacity: d.count === 0 ? 0.25 : 1,
              }}
            />
          </View>
        ))}
      </View>
      <View style={styles.chartLabels}>
        {data.map((d, i) => (
          <Text key={`${d.label}-l-${i}`} style={styles.chartLabel} numberOfLines={1}>
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );
};

// --------------------------------------------------------------------
// LIGNE D'INFORMATION (icône + texte)
// --------------------------------------------------------------------
export const InfoRow: React.FC<{ icon: React.ReactNode; text: string; style?: StyleProp<ViewStyle> }> = ({ icon, text, style }) => (
  <View style={[styles.infoRow, style]}>
    {icon}
    <Text style={styles.infoText} numberOfLines={2}>
      {text}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.inputFill,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.textPrimary,
    paddingVertical: 10,
  },
  searchClear: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  searchClearDot: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.textMuted, alignItems: 'center', justifyContent: 'center' },
  chipRow: { flexDirection: 'row', gap: 8 },
  chipRowScroll: { paddingVertical: 4, paddingRight: spacing.lg, alignItems: 'center' },
  chipScroll: { flexGrow: 0, flexShrink: 0 },
  chipWrap: { flexWrap: 'wrap' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.inputFill,
    backgroundColor: colors.inputFill,
  },
  chipOn: { backgroundColor: colors.midnight, borderColor: colors.midnight },
  chipText: { fontFamily: fonts.semiBold, fontSize: 13, color: colors.textPrimary },
  chipTextOn: { color: colors.textWhite },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.inputFill,
    borderRadius: 12,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: borderRadius.md,
    paddingHorizontal: 6,
  },
  segmentBtnOn: { backgroundColor: colors.surface, ...shadows.hairline },
  segmentText: { fontFamily: fonts.semiBold, fontSize: 13, color: colors.textSecondary },
  segmentTextOn: { color: colors.textPrimary, fontFamily: fonts.bold },
  segmentCount: { backgroundColor: colors.separator, borderRadius: 999, paddingHorizontal: 6, minWidth: 20, alignItems: 'center' },
  segmentCountOn: { backgroundColor: colors.primary },
  segmentCountText: { fontFamily: fonts.bold, fontSize: 11, color: colors.textSecondary },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 48,
  },
  switchTitle: { fontFamily: fonts.semiBold, fontSize: 14, color: colors.textPrimary },
  switchSubtitle: { ...typography.bodySecondary, marginTop: 2 },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  backBtn: {
    width: 44,
    height: 44,
    marginLeft: -10,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailTitle: { fontFamily: fonts.extraBold, fontSize: 19, color: colors.textPrimary, letterSpacing: -0.2 },
  detailSubtitle: { ...typography.bodySecondary, marginTop: 2 },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
    gap: spacing.md,
  },
  sectionTitle: { fontFamily: fonts.extraBold, fontSize: 16, color: colors.textPrimary, flex: 1, letterSpacing: -0.1 },
  statTile: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    borderLeftWidth: 3,
    padding: spacing.lg,
    minHeight: 96,
  },
  statTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statValue: { fontFamily: fonts.headingExtraBold, fontSize: 28, color: colors.midnight },
  statLabel: { ...typography.bodySecondary, marginTop: 6, color: colors.textPrimary, fontFamily: fonts.semiBold },
  statHint: { ...typography.caption, marginTop: 2 },
  chart: { width: '100%' },
  chartBars: { flexDirection: 'row', alignItems: 'flex-end' },
  chartCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  chartValue: { fontFamily: fonts.bold, fontSize: 11, color: colors.textSecondary, marginBottom: 4 },
  chartLabels: { flexDirection: 'row', marginTop: 6 },
  chartLabel: { flex: 1, textAlign: 'center', fontFamily: fonts.medium, fontSize: 10, color: colors.textSecondary },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  infoText: { ...typography.bodySecondary, flex: 1, color: colors.textSecondary },
});
