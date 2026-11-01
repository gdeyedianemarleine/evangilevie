// ====================================================================
// ÉVANGILE CONNECT — EN-TÊTE « PROFIL » & ONGLETS DE CONTENU
// Réutilisés par les écrans de détail (personne, campagne, équipe) :
// grand avatar à anneau dégradé, compteurs, nom, méta, boutons arrondis,
// puis barre d'onglets à icônes (trait fin, actif plus épais).
// ====================================================================

import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import type { LucideIcon } from '../icons';
import { colors, fonts, spacing, typography, iconStroke } from '../../lib/theme';
import { PressableScale } from '../motion/PressableScale';
import { AnimatedEntrance } from '../motion/AnimatedEntrance';
import { AnimatedCounter } from '../motion/AnimatedCounter';
import { Skeleton } from '../motion/Skeleton';

export interface HeroCounter {
  key: string;
  label: string;
  value: number | undefined;
  onPress?: () => void;
}

export const ProfileHero: React.FC<{
  avatar: React.ReactNode;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  counters?: HeroCounter[];
  loadingCounters?: boolean;
  /** Pastilles (statut, rôle…) sous le nom */
  badges?: React.ReactNode;
  /** Boutons d'action arrondis (rangée) */
  actions?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}> = ({ avatar, title, subtitle, description, counters = [], loadingCounters, badges, actions, style }) => (
  <AnimatedEntrance direction="up" distance={10} style={style}>
    <View style={styles.row}>
      {avatar}
      {counters.length > 0 ? (
        <View style={styles.counters}>
          {counters.map((c) => {
            const content = (
              <>
                {loadingCounters ? (
                  <Skeleton width={28} height={20} />
                ) : (
                  <AnimatedCounter value={c.value ?? 0} style={styles.counterValue} />
                )}
                <Text style={styles.counterLabel} numberOfLines={2}>
                  {c.label}
                </Text>
              </>
            );
            return c.onPress ? (
              <PressableScale
                key={c.key}
                onPress={c.onPress}
                scaleTo={0.94}
                style={styles.counter}
                accessibilityRole="button"
                accessibilityLabel={`${c.label} : ${c.value ?? 0}`}
              >
                {content}
              </PressableScale>
            ) : (
              <View key={c.key} style={styles.counter} accessible accessibilityLabel={`${c.label} : ${c.value ?? 0}`}>
                {content}
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
    <Text style={styles.title} accessibilityRole="header">
      {title}
    </Text>
    {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    {description ? <Text style={styles.description}>{description}</Text> : null}
    {badges ? <View style={styles.badges}>{badges}</View> : null}
    {actions ? <View style={styles.actions}>{actions}</View> : null}
  </AnimatedEntrance>
);

export interface ContentTab<T extends string> {
  key: T;
  label: string;
  /** Icône UIcons (composant) — rendue en trait fin, plus épais si actif */
  Icon: LucideIcon;
  count?: number;
}

export function ContentTabs<T extends string>({
  tabs,
  value,
  onChange,
  style,
}: {
  tabs: ContentTab<T>[];
  value: T;
  onChange: (v: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.tabs, style]} accessibilityRole="tablist">
      {tabs.map((t) => {
        const on = t.key === value;
        const { Icon } = t;
        return (
          <PressableScale
            key={t.key}
            onPress={() => onChange(t.key)}
            scaleTo={0.95}
            style={[styles.tab, on && styles.tabOn]}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={typeof t.count === 'number' ? `${t.label} (${t.count})` : t.label}
          >
            <Icon size={22} color={on ? colors.textPrimary : colors.textMuted} strokeWidth={on ? iconStroke.active : iconStroke.regular} />
            <Text style={[styles.tabLabel, on && styles.tabLabelOn]} numberOfLines={1}>
              {t.label}
              {typeof t.count === 'number' && t.count > 0 ? ` · ${t.count}` : ''}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

/** Carte arrondie sobre (fond blanc, bordure fine) pour les blocs de contenu. */
export const SoftCard: React.FC<{
  children: React.ReactNode;
  tone?: 'plain' | 'success' | 'error' | 'muted' | 'gold' | 'info';
  style?: StyleProp<ViewStyle>;
}> = ({ children, tone = 'plain', style }) => (
  <View style={[styles.card, toneStyles[tone], style]}>{children}</View>
);

const toneStyles = StyleSheet.create({
  plain: {},
  success: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
  error: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  muted: { backgroundColor: colors.inputFill, borderColor: colors.inputFill },
  gold: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  info: { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' },
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.xs },
  counters: { flex: 1, flexDirection: 'row', justifyContent: 'space-around' },
  counter: { alignItems: 'center', minWidth: 56, minHeight: 48, justifyContent: 'center', flexShrink: 1, paddingHorizontal: 2 },
  counterValue: { fontFamily: fonts.extraBold, fontSize: 18, color: colors.textPrimary },
  counterLabel: { fontFamily: fonts.regular, fontSize: 13, color: colors.textPrimary, textAlign: 'center' },
  title: { fontFamily: fonts.extraBold, fontSize: 17, color: colors.textPrimary, marginTop: spacing.md, letterSpacing: -0.2 },
  subtitle: { ...typography.bodySecondary, marginTop: 2 },
  description: { ...typography.body, fontSize: 14, lineHeight: 20, marginTop: 6 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
    marginTop: spacing.lg,
  },
  tab: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderBottomWidth: 1.5,
    borderBottomColor: 'transparent',
    marginBottom: -StyleSheet.hairlineWidth,
    paddingHorizontal: 2,
  },
  tabOn: { borderBottomColor: colors.textPrimary },
  tabLabel: { fontFamily: fonts.semiBold, fontSize: 12, color: colors.textMuted },
  tabLabelOn: { color: colors.textPrimary, fontFamily: fonts.bold },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.separator,
    padding: spacing.lg,
    marginTop: spacing.md,
  },
});
