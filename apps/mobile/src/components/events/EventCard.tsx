// ====================================================================
// ÉVANGILE CONNECT — CARTE D'ÉVÉNEMENT (bloc date bleu nuit)
// ====================================================================

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Bell, MapPin, Clock, Radio } from '../icons';
import { PressableScale } from '../motion/PressableScale';
import { colors, fonts, spacing } from '../../lib/theme';
import { ChurchEvent, dateBlockParts, timeRangeLabel } from '../../lib/memberHome';

export const DateBlock: React.FC<{ iso: string; size?: 'md' | 'lg' }> = ({ iso, size = 'md' }) => {
  const parts = dateBlockParts(iso);
  const lg = size === 'lg';
  return (
    <View style={[styles.dateBlock, lg && { width: 74, minHeight: 84 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={styles.dateDay} numberOfLines={1} maxFontSizeMultiplier={1.1}>
        {parts.day}
      </Text>
      <Text style={[styles.dateNum, lg && { fontSize: 30, lineHeight: 34 }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>
        {parts.date}
      </Text>
      <Text style={styles.dateMonth} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>
        {parts.month}
      </Text>
    </View>
  );
};

export const EventCard: React.FC<{
  event: ChurchEvent;
  onPress: () => void;
  /** Cloche or : ouvre les rappels / préférences de notification */
  onBellPress?: () => void;
}> = ({ event, onPress, onBellPress }) => {
  const time = timeRangeLabel(event.start, event.end);
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${new Date(event.start).toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })}${time ? `, ${time}` : ''}${event.location ? `, ${event.location}` : ''}`}
    >
      <DateBlock iso={event.start} />
      <View style={styles.body}>
        {event.isNow ? (
          <View style={styles.nowPill}>
            <Radio size={12} color={colors.like} />
            <Text style={styles.nowText} maxFontSizeMultiplier={1.15}>
              {event.kind === 'live' ? 'En direct' : 'En cours'}
            </Text>
          </View>
        ) : (
          <Text style={styles.category} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {event.category}
          </Text>
        )}
        <Text style={styles.title} numberOfLines={2} maxFontSizeMultiplier={1.2}>
          {event.title}
        </Text>
        {time ? (
          <View style={styles.metaRow}>
            <Clock size={14} color={colors.textSecondary} />
            <Text style={styles.meta} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {time}
            </Text>
          </View>
        ) : null}
        {event.location ? (
          <View style={styles.metaRow}>
            <MapPin size={14} color={colors.primary} />
            <Text style={styles.meta} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {event.location}
            </Text>
          </View>
        ) : null}
      </View>
      {onBellPress ? (
        <PressableScale
          onPress={onBellPress}
          scaleTo={0.88}
          style={styles.bell}
          accessibilityRole="button"
          accessibilityLabel="Gérer les rappels et notifications"
        >
          <Bell size={22} color={colors.gold} fill={colors.gold} />
        </PressableScale>
      ) : null}
    </PressableScale>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm + 2,
  },
  dateBlock: {
    width: 64,
    minHeight: 74,
    borderRadius: 12,
    backgroundColor: colors.midnight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  dateDay: { fontFamily: fonts.bold, fontSize: 11, color: 'rgba(255,255,255,0.85)', letterSpacing: 0.5 },
  dateNum: { fontFamily: fonts.headingExtraBold, fontSize: 26, lineHeight: 30, color: colors.textWhite },
  dateMonth: { fontFamily: fonts.bold, fontSize: 11, color: colors.gold, letterSpacing: 0.5 },
  body: { flex: 1, minWidth: 0 },
  category: { fontFamily: fonts.semiBold, fontSize: 12, color: colors.primary },
  nowPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  nowText: { fontFamily: fonts.bold, fontSize: 12, color: colors.like },
  title: { fontFamily: fonts.extraBold, fontSize: 16, color: colors.midnight, marginTop: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  meta: { flexShrink: 1, fontFamily: fonts.medium, fontSize: 13, color: colors.textSecondary },
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
