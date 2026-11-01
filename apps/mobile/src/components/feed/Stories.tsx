// ====================================================================
// ÉVANGILE CONNECT — STORIES (rangée de bulles + visionneuse plein écran)
// Bulles rondes avec anneau dégradé, état « vu », badge « DIRECT ».
// ====================================================================

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StatusBar, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
// Modale par portail : le <Modal> natif reste à 0 × 0 sur Android (RN 0.76).
import { AppModal as Modal } from '../ui/AppModal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { X, ChevronRight } from '../icons';
import { colors, fonts, GradientName, iconStroke } from '../../lib/theme';
import { GradientAvatar, GradientFill, GradientRing } from '../visuals/Gradient';
import { PressableScale } from '../motion/PressableScale';

export interface StoryItem {
  key: string;
  label: string;
  /** Icône centrale (sinon initiales du libellé) */
  icon?: React.ReactNode;
  /** Palette de l'intérieur de la bulle */
  palette?: readonly string[];
  seen?: boolean;
  live?: boolean;
  /** Pastille « + » (ajout) en bas à droite */
  addBadge?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}

const BUBBLE = 70;
const INNER = BUBBLE - 2 * (2.5 + 3);

export const StoryBubble: React.FC<{ item: StoryItem }> = ({ item }) => (
  <PressableScale
    onPress={item.onPress}
    scaleTo={0.92}
    style={styles.bubble}
    accessibilityRole="button"
    accessibilityLabel={item.accessibilityLabel ?? item.label}
  >
    <View>
      <GradientRing size={BUBBLE} thickness={2.5} gap={3} colors={item.seen ? 'seen' : item.live ? ['#E1306C', '#F08A3C', '#E1306C'] : 'story'}>
        <GradientAvatar name={item.label} size={INNER} palette={item.palette} icon={item.icon} />
      </GradientRing>
      {item.live ? (
        <View style={styles.liveBadge}>
          <GradientFill colors={['#E1306C', '#8B3FD1']} direction="horizontal" radius={5} />
          <Text style={styles.liveText}>DIRECT</Text>
        </View>
      ) : null}
      {item.addBadge ? (
        <View style={styles.addBadge}>
          <Text style={styles.addText}>+</Text>
        </View>
      ) : null}
    </View>
    <Text style={[styles.bubbleLabel, item.seen && styles.bubbleLabelSeen]} numberOfLines={1}>
      {item.label}
    </Text>
  </PressableScale>
);

export const StoryRail: React.FC<{ items: StoryItem[]; style?: StyleProp<ViewStyle>; contentPadding?: number }> = ({
  items,
  style,
  contentPadding = 16,
}) => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    style={style}
    contentContainerStyle={{ paddingHorizontal: contentPadding - 4, gap: 4 }}
    accessibilityRole="list"
    accessibilityLabel="Stories"
  >
    {items.map((item) => (
      <StoryBubble key={item.key} item={item} />
    ))}
  </ScrollView>
);

// --------------------------------------------------------------------
// VISIONNEUSE PLEIN ÉCRAN
// --------------------------------------------------------------------
export interface StorySlide {
  key: string;
  kicker: string;
  title: string;
  body?: string;
  meta?: string;
  icon?: React.ReactNode;
  palette?: GradientName | readonly string[];
  cta?: { label: string; onPress: () => void };
}

interface StoryViewerProps {
  visible: boolean;
  slides: StorySlide[];
  startIndex?: number;
  onClose: () => void;
  /** Signale chaque story affichée (marquage « vu ») */
  onSeen?: (key: string) => void;
  durationMs?: number;
}

export const StoryViewer: React.FC<StoryViewerProps> = ({ visible, slides, startIndex = 0, onClose, onSeen, durationMs = 6500 }) => {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(startIndex);
  const progress = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (visible) setIndex(startIndex);
  }, [visible, startIndex]);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const go = useCallback(
    (delta: number) => {
      setIndex((current) => {
        const next = current + delta;
        if (next >= slides.length) {
          // Fin de la séquence : fermeture différée hors du rendu.
          setTimeout(onClose, 0);
          return current;
        }
        return Math.max(0, next);
      });
    },
    [slides.length, onClose],
  );

  const slide = slides[index];

  useEffect(() => {
    if (!visible || !slide) return;
    onSeen?.(slide.key);
    clear();
    progress.value = 0;
    progress.value = withTiming(1, { duration: durationMs, easing: Easing.linear });
    timer.current = setTimeout(() => go(1), durationMs);
    return clear;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, index, slide?.key]);

  const barStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  if (!slide) { if (visible) { setTimeout(onClose, 0); } return null; }

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} transparent={false}>
      <StatusBar barStyle="light-content" />
      <View style={styles.viewer}>
        <GradientFill colors={slide.palette ?? 'night'} direction="diagonal" />
        <View style={[styles.viewerTop, { paddingTop: insets.top + 8 }]}>
          <View style={styles.progressRow}>
            {slides.map((s, i) => (
              <View key={s.key} style={styles.progressTrack}>
                {i < index ? <View style={[styles.progressFill, { width: '100%' }]} /> : i === index ? <Animated.View style={[styles.progressFill, barStyle]} /> : null}
              </View>
            ))}
          </View>
          <View style={styles.viewerHeader}>
            <Text style={styles.kicker} numberOfLines={1}>
              {slide.kicker}
            </Text>
            <PressableScale onPress={() => { clear(); onClose(); }} hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Fermer la story">
              <X size={26} color={colors.textWhite} strokeWidth={iconStroke.regular} />
            </PressableScale>
          </View>
        </View>

        <View style={styles.tapZones}>
          <Pressable style={{ flex: 1 }} onPress={() => go(-1)} accessibilityRole="button" accessibilityLabel="Story précédente" />
          <Pressable style={{ flex: 2 }} onPress={() => go(1)} accessibilityRole="button" accessibilityLabel="Story suivante" />
        </View>

        <View style={styles.viewerBody} pointerEvents="box-none">
          {slide.icon ? <View style={styles.viewerIcon}>{slide.icon}</View> : null}
          <Text style={styles.viewerTitle} accessibilityRole="header">
            {slide.title}
          </Text>
          {slide.body ? <Text style={styles.viewerText}>{slide.body}</Text> : null}
          {slide.meta ? <Text style={styles.viewerMeta}>{slide.meta}</Text> : null}
        </View>

        {slide.cta ? (
          <View style={[styles.viewerFooter, { paddingBottom: insets.bottom + 20 }]}>
            <PressableScale
              onPress={() => {
                clear();
                onClose();
                slide.cta!.onPress();
              }}
              style={styles.ctaBtn}
              accessibilityRole="button"
              accessibilityLabel={slide.cta.label}
            >
              <Text style={styles.ctaText}>{slide.cta.label}</Text>
              <ChevronRight size={18} color={colors.midnight} />
            </PressableScale>
          </View>
        ) : null}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  bubble: { width: 82, alignItems: 'center', paddingVertical: 4 },
  bubbleLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.textPrimary, marginTop: 5, maxWidth: 78, textAlign: 'center' },
  bubbleLabelSeen: { color: colors.textSecondary },
  liveBadge: {
    position: 'absolute',
    bottom: -4,
    alignSelf: 'center',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: colors.canvas,
    overflow: 'hidden',
  },
  liveText: { fontFamily: fonts.extraBold, fontSize: 9, color: colors.textWhite, letterSpacing: 0.6 },
  addBadge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { color: colors.textWhite, fontFamily: fonts.extraBold, fontSize: 14, lineHeight: 16 },
  viewer: { flex: 1, backgroundColor: colors.midnight },
  viewerTop: { paddingHorizontal: 10, zIndex: 3 },
  progressRow: { flexDirection: 'row', gap: 4 },
  progressTrack: { flex: 1, height: 2.5, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' },
  progressFill: { height: 2.5, backgroundColor: colors.textWhite },
  viewerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  kicker: { fontFamily: fonts.bold, fontSize: 14, color: colors.textWhite, flex: 1, paddingLeft: 4 },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  tapZones: { position: 'absolute', top: 90, left: 0, right: 0, bottom: 90, flexDirection: 'row', zIndex: 1 },
  viewerBody: { flex: 1, justifyContent: 'center', paddingHorizontal: 28, zIndex: 2 },
  viewerIcon: { marginBottom: 18 },
  viewerTitle: { fontFamily: fonts.headingExtraBold, fontSize: 30, lineHeight: 38, color: colors.textWhite },
  viewerText: { fontFamily: fonts.semiBold, fontSize: 20, lineHeight: 30, color: colors.textWhite, marginTop: 14 },
  viewerMeta: { fontFamily: fonts.medium, fontSize: 13, color: 'rgba(255,255,255,0.8)', marginTop: 16 },
  viewerFooter: { paddingHorizontal: 24, zIndex: 3 },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 50,
    borderRadius: 25,
    backgroundColor: colors.textWhite,
  },
  ctaText: { fontFamily: fonts.extraBold, fontSize: 15, color: colors.midnight },
});
