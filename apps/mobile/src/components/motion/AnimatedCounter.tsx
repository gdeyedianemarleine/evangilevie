import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleProp, TextStyle } from 'react-native';

export interface AnimatedCounterProps {
  value: number;
  /** Texte affiché pendant l'animation (avant la valeur finale) */
  placeholder?: string;
  duration?: number;
  style?: StyleProp<TextStyle>;
}

/**
 * Compteur animé : la valeur s'incrémente en douceur à l'affichage.
 * Met en valeur les indicateurs clés du tableau de bord.
 */
export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  placeholder = '—',
  duration = 900,
  style,
}) => {
  const animation = useRef(new Animated.Value(0)).current;
  const [display, setDisplay] = useState(0);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!Number.isFinite(value)) return;

    if (!started) {
      setStarted(true);
      setDisplay(value);
      animation.setValue(value);
      return;
    }

    const listenerId = animation.addListener(({ value: current }) => {
      setDisplay(Math.round(current));
    });

    Animated.timing(animation, {
      toValue: value,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();

    return () => animation.removeListener(listenerId);
  }, [value, duration, animation, started]);

  if (!started) {
    return <Animated.Text style={style}>{placeholder}</Animated.Text>;
  }

  return <Animated.Text style={style}>{display}</Animated.Text>;
};
