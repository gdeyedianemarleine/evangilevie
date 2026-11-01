// ====================================================================
// ÉVANGILE CONNECT — RACCOURCIS DE L'ESPACE PERSONNEL
// Messages, Prédications, Croissance spirituelle, Cours bibliques,
// Versets favoris : tuiles à fond dégradé, défilement horizontal.
// ====================================================================

import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MessageCircle, Headphones, Sprout, GraduationCap, Bookmark } from '../icons';
import { colors, fonts, spacing } from '../../lib/theme';
import { PressableScale } from '../motion/PressableScale';
import { GradientFill } from '../visuals/Gradient';

export const SPACE_SHORTCUTS = [
  { key: 'messages', label: 'Messages', href: '/(space)/church', Icon: MessageCircle, palette: ['#2563EB', '#14213D'] },
  { key: 'sermons', label: 'Prédications', href: '/(space)/sermons', Icon: Headphones, palette: ['#8B3FD1', '#E1306C'] },
  { key: 'growth', label: 'Croissance', href: '/(space)/growth', Icon: Sprout, palette: ['#15803D', '#0EA5E9'] },
  { key: 'courses', label: 'Cours bibliques', href: '/(space)/courses', Icon: GraduationCap, palette: ['#D4A84F', '#B45309'] },
  { key: 'favorites', label: 'Versets favoris', href: '/(space)/bible?tab=favorites', Icon: Bookmark, palette: ['#E1306C', '#F08A3C'] },
] as const;

export const SpaceShortcuts: React.FC<{ unread?: number }> = ({ unread = 0 }) => {
  const router = useRouter();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.row}>
      {SPACE_SHORTCUTS.map(({ key, label, href, Icon, palette }) => (
        <PressableScale
          key={key}
          onPress={() => router.push(href as any)}
          scaleTo={0.94}
          style={styles.item}
          accessibilityRole="button"
          accessibilityLabel={key === 'messages' && unread ? `${label}, ${unread} non lu(s)` : label}
        >
          <View style={styles.tile}>
            <GradientFill colors={palette} radius={18} />
            {/* View : garde l'icône au-dessus du dégradé (ordre de peinture web) */}
            <View>
              <Icon size={24} color={colors.textWhite} strokeWidth={1.9} />
            </View>
            {key === 'messages' && unread > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text>
              </View>
            ) : null}
          </View>
          {/* Un mot par ligne, réduit si besoin : jamais de coupure au milieu
              d'un mot, même avec un grand texte système. */}
          <Text
            style={styles.label}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            maxFontSizeMultiplier={1.3}
          >
            {label.replace(' ', '\n')}
          </Text>
        </PressableScale>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, marginVertical: spacing.sm },
  row: { gap: spacing.md, paddingRight: spacing.lg, alignItems: 'flex-start' },
  item: { width: 76, alignItems: 'center' },
  tile: { width: 60, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  label: { fontFamily: fonts.semiBold, fontSize: 11.5, color: colors.textPrimary, textAlign: 'center', marginTop: 6 },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.like,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.bold, fontSize: 10, color: colors.textWhite },
});
