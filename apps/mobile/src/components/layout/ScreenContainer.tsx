import React, { useCallback, useRef } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  ViewStyle,
  StyleProp,
  StatusBar,
  RefreshControl,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from '../../lib/theme';
import { useResponsive } from '../../lib/responsive';

interface ScreenContainerProps {
  children: React.ReactNode;
  scrollable?: boolean;
  scrollRef?: React.Ref<ScrollView>;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  withPadding?: boolean;
  /** Désactive la largeur maximale (utile pour les grilles plein écran) */
  fullWidth?: boolean;
  /** Tirer pour actualiser (écrans défilants) */
  refreshing?: boolean;
  onRefresh?: () => void;
  /**
   * Défilement infini (comme Facebook) : appelé quand on approche du bas
   * (à moins de `endReachedThreshold` pixels). Ignoré tant que le précédent
   * appel n'a pas fait grandir le contenu.
   */
  onEndReached?: () => void;
  endReachedThreshold?: number;
}

/**
 * Conteneur d'écran responsive :
 * - marges externes adaptatives selon la taille de l'écran
 * - largeur de lecture maximale sur tablette / web (confort visuel)
 * - centrage horizontal du contenu
 */
export const ScreenContainer: React.FC<ScreenContainerProps> = ({
  children,
  scrollable = false,
  scrollRef,
  style,
  contentContainerStyle,
  withPadding = true,
  fullWidth = false,
  refreshing = false,
  onRefresh,
  onEndReached,
  endReachedThreshold = 900,
}) => {
  const { gutter, contentMaxWidth, isDesktop } = useResponsive();

  const horizontalPadding = withPadding ? gutter : 0;
  const lastTriggerHeight = useRef(0);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!onEndReached) return;
      const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
      const nearBottom = layoutMeasurement.height + contentOffset.y >= contentSize.height - endReachedThreshold;
      // Un seul déclenchement par hauteur de contenu (évite les appels en rafale)
      if (nearBottom && contentSize.height !== lastTriggerHeight.current) {
        lastTriggerHeight.current = contentSize.height;
        onEndReached();
      }
    },
    [onEndReached, endReachedThreshold],
  );

  const innerStyle: StyleProp<ViewStyle> = fullWidth
    ? undefined
    : {
        width: '100%',
        maxWidth: contentMaxWidth,
        alignSelf: 'center',
      };

  const scrollContentStyle: StyleProp<ViewStyle> = [
    styles.scrollContent,
    innerStyle,
    withPadding ? { paddingHorizontal: horizontalPadding } : null,
    contentContainerStyle,
  ];

  const staticContentStyle: StyleProp<ViewStyle> = [
    innerStyle,
    withPadding ? { paddingHorizontal: horizontalPadding } : null,
    contentContainerStyle,
  ];

  return (
    <SafeAreaView style={[styles.safeArea, style]} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.canvas} />
      {scrollable ? (
        <ScrollView
          ref={scrollRef}
          style={styles.scrollView}
          contentContainerStyle={scrollContentStyle}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onScroll={onEndReached ? handleScroll : undefined}
          scrollEventThrottle={onEndReached ? 120 : undefined}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            ) : undefined
          }
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, staticContentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
};

/** Espacement vertical entre deux sections, adapté à l'écran. */
export const SectionSpacer: React.FC<{ size?: 'sm' | 'md' | 'lg' }> = ({ size = 'md' }) => {
  const { isPhone } = useResponsive();
  const map = { sm: spacing.sm, md: spacing.lg, lg: spacing.xl };
  return <View style={{ height: isPhone ? map[size] : map[size] * 1.25 }} />;
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: spacing.xxl * 2,
    flexGrow: 1,
  },
  content: {
    flex: 1,
  },
});
