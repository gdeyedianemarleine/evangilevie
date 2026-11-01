import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { onlineManager, useIsFetching, useIsMutating } from '@tanstack/react-query';
import { WifiOff, RefreshCw } from '../icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, spacing } from '../../lib/theme';
import { recheckNetwork } from '../../lib/network';
import { PressableScale } from '../motion/PressableScale';
import { AnimatedEntrance } from '../motion/AnimatedEntrance';

/** Vrai si l'application considère le réseau disponible. */
export function useIsOnline(): boolean {
  const [online, setOnline] = useState(onlineManager.isOnline());
  useEffect(() => onlineManager.subscribe((value) => setOnline(value)), []);
  return online;
}

/**
 * Bandeau discret de connexion : signale le mode hors ligne (les
 * données en cache restent consultables) et propose une vérification.
 */
export const OfflineBanner: React.FC = () => {
  const online = useIsOnline();
  const fetching = useIsFetching();
  const mutating = useIsMutating();
  const [checking, setChecking] = useState(false);
  const insets = useSafeAreaInsets();

  if (online) return null;

  return (
    <View pointerEvents="box-none" style={[styles.host, { bottom: insets.bottom + 72 }]}>
    <AnimatedEntrance direction="up" distance={8} duration={220} style={{ width: '100%', maxWidth: 560 }}>
      <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <WifiOff size={16} color={colors.textWhite} />
        <Text style={styles.text} numberOfLines={2}>
          Hors ligne — affichage des données en cache{fetching || mutating ? ' · en attente' : ''}.
        </Text>
        <PressableScale
          onPress={async () => {
            setChecking(true);
            await recheckNetwork();
            setChecking(false);
          }}
          style={styles.retry}
          accessibilityRole="button"
          accessibilityLabel="Vérifier la connexion"
          disabled={checking}
        >
          <RefreshCw size={14} color={colors.midnight} />
          <Text style={styles.retryText}>{checking ? '…' : 'Réessayer'}</Text>
        </PressableScale>
      </View>
    </AnimatedEntrance>
    </View>
  );
};

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: spacing.lg, zIndex: 999 },
  banner: {
    width: '100%',
    maxWidth: 560,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.midnight,
    paddingHorizontal: spacing.lg,
    paddingVertical: 8,
  },
  text: { flex: 1, color: colors.textWhite, fontFamily: fonts.semiBold, fontSize: 12 },
  retry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.gold,
    borderRadius: 999,
    paddingHorizontal: 12,
    minHeight: 32,
  },
  retryText: { fontFamily: fonts.bold, fontSize: 12, color: colors.midnight },
});
