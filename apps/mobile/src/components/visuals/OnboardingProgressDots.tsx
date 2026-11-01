import React from 'react';
import { View, StyleSheet } from 'react-native';
import { colors, borderRadius } from '../../lib/theme';

interface OnboardingProgressDotsProps {
  totalSteps?: number;
  currentStep: number; // 1-indexed
}

export const OnboardingProgressDots: React.FC<OnboardingProgressDotsProps> = ({
  totalSteps = 5,
  currentStep,
}) => {
  return (
    <View style={styles.container}>
      {Array.from({ length: totalSteps }).map((_, index) => {
        const step = index + 1;
        const isActive = step === currentStep;
        const isPast = step < currentStep;

        return (
          <View
            key={index}
            style={[
              styles.dot,
              isActive && styles.activeDot,
              isPast && styles.pastDot,
            ]}
          />
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: borderRadius.full,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 5,
  },
  activeDot: {
    width: 24,
    height: 8,
    backgroundColor: colors.primary,
  },
  pastDot: {
    backgroundColor: colors.gold,
  },
});
