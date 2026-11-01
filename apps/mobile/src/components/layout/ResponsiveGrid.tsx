import React, { useState } from 'react';
import { LayoutChangeEvent, StyleProp, View, ViewStyle } from 'react-native';
import { useResponsive, computeColumns } from '../../lib/responsive';
import { AnimatedEntrance } from '../motion/AnimatedEntrance';
import { staggerDelay } from '../../lib/motion';

export interface ResponsiveGridProps {
  children: React.ReactNode;
  /** Nombre de colonnes forcé (sinon calculé automatiquement) */
  columns?: number;
  /** Largeur minimale d'un élément pour calculer le nombre de colonnes */
  minItemWidth?: number;
  gap?: number;
  /** Écart vertical entre les lignes */
  rowGap?: number;
  animate?: boolean;
  stagger?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Grille adaptative : le nombre de colonnes s'adapte automatiquement
 * à la largeur disponible (1 colonne sur téléphone, 2-4 sur tablette/web).
 */
export const ResponsiveGrid: React.FC<ResponsiveGridProps> = ({
  children,
  columns,
  minItemWidth,
  gap = 12,
  rowGap,
  animate = true,
  stagger = staggerDelay,
  style,
  testID,
}) => {
  const responsive = useResponsive();
  const [containerWidth, setContainerWidth] = useState(0);

  const handleLayout = (event: LayoutChangeEvent) => {
    setContainerWidth(event.nativeEvent.layout.width);
  };

  const resolvedColumns =
    columns ??
    (containerWidth > 0
      ? computeColumns(containerWidth, minItemWidth ?? responsive.cardMinWidth, gap)
      : 1);

  const itemWidth =
    resolvedColumns > 1
      ? (containerWidth - gap * (resolvedColumns - 1)) / resolvedColumns
      : undefined;

  const items = React.Children.toArray(children);

  return (
    <View
      testID={testID}
      onLayout={handleLayout}
      style={[{ flexDirection: 'row', flexWrap: 'wrap', gap, rowGap: rowGap ?? gap }, style]}
    >
      {items.map((child, index) => {
        const wrapper = (
          <View
            key={index}
            style={
              itemWidth
                ? { width: itemWidth }
                : { width: '100%', marginBottom: gap }
            }
          >
            {child}
          </View>
        );

        if (!animate) return wrapper;

        return (
          <AnimatedEntrance
            key={`animated-${index}`}
            delay={index * stagger}
            direction="up"
            distance={14}
            style={itemWidth ? { width: itemWidth } : undefined}
          >
            {child}
          </AnimatedEntrance>
        );
      })}
    </View>
  );
};
