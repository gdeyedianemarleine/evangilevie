// ====================================================================
// ÉVANGILE CONNECT — MODALE AFFICHÉE PAR PORTAIL (remplace <Modal>)
// Même interface que le <Modal> de React Native (visible, transparent,
// animationType, onRequestClose…) mais rendue dans l'arbre React via le
// portail racine : sur Android (RN 0.76, nouvelle architecture), le
// conteneur natif d'une Modal peut rester à 0 × 0, rendant son contenu
// invisible tout en bloquant les touches (« rond ✕ » sur l'écran).
// - Retour Android → onRequestClose ;
// - masquée quand son écran n'est plus affiché (changement d'onglet).
// ====================================================================

import React, { useContext, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Platform, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { colors } from '../../lib/theme';
import { Portal } from './Portal';

export interface AppModalProps {
  visible?: boolean;
  transparent?: boolean;
  animationType?: 'none' | 'slide' | 'fade';
  onRequestClose?: () => void;
  children?: React.ReactNode;
  /** Acceptés pour compatibilité avec <Modal> (sans effet ici). */
  statusBarTranslucent?: boolean;
  presentationStyle?: string;
  style?: StyleProp<ViewStyle>;
}

/** Vrai tant que l'écran qui contient la modale est affiché. */
export function useScreenFocused(): boolean {
  const navigation = useContext(NavigationContext);
  const [focused, setFocused] = useState(() => navigation?.isFocused() ?? true);
  useEffect(() => {
    if (!navigation) return;
    setFocused(navigation.isFocused());
    const offFocus = navigation.addListener('focus', () => setFocused(true));
    const offBlur = navigation.addListener('blur', () => setFocused(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);
  return focused;
}

export const AppModal: React.FC<AppModalProps> = ({ visible = true, transparent, animationType = 'none', onRequestClose, children }) => {
  const focused = useScreenFocused();
  const shown = visible && focused;
  const progress = useRef(new Animated.Value(animationType === 'none' ? 1 : 0)).current;
  const closeRef = useRef(onRequestClose);
  closeRef.current = onRequestClose;

  useEffect(() => {
    if (!shown) {
      progress.setValue(animationType === 'none' ? 1 : 0);
      return;
    }
    if (animationType !== 'none') {
      Animated.timing(progress, { toValue: 1, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start();
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeRef.current?.();
      return true;
    });
    return () => sub.remove();
  }, [shown, progress, animationType]);

  if (!shown) return null;

  const animatedStyle =
    animationType === 'slide'
      ? { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [80, 0] }) }] }
      : { opacity: progress };

  return (
    <Portal>
      <Animated.View style={[StyleSheet.absoluteFill, !transparent && styles.opaque, animatedStyle]}>{children}</Animated.View>
    </Portal>
  );
};

const styles = StyleSheet.create({
  opaque: { backgroundColor: colors.canvas },
});
