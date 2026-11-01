import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { AnimatedEntrance } from './AnimatedEntrance';
import { EnterDirection, staggerDelay } from '../../lib/motion';

export interface StaggerProps {
  children: React.ReactNode;
  /** Délai entre chaque enfant (ms) */
  stagger?: number;
  /** Délai de base avant le premier enfant (ms) */
  baseDelay?: number;
  direction?: EnterDirection;
  distance?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
  /** Style appliqué à chaque enfant enveloppé */
  itemStyle?: StyleProp<ViewStyle>;
}

/**
 * Apparition échelonnée (stagger) de ses enfants.
 * Donne un rythme visuel fluide aux listes et aux grilles.
 */
export const Stagger: React.FC<StaggerProps> = ({
  children,
  stagger = staggerDelay,
  baseDelay = 0,
  direction = 'up',
  distance = 14,
  duration,
  style,
  itemStyle,
}) => {
  const items = React.Children.toArray(children);

  return (
    <>
      {items.map((child, index) => (
        <AnimatedEntrance
          key={index}
          delay={baseDelay + index * stagger}
          direction={direction}
          distance={distance}
          duration={duration}
          style={itemStyle}
        >
          {child}
        </AnimatedEntrance>
      ))}
    </>
  );
};
