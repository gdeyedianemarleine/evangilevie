declare module 'react-native-reanimated' {
  export type SharedValue<T> = { value: T };
  export type Animation = any;

  export const Easing: {
    linear: any;
    ease: any;
    inOut: (easing: any) => any;
    out: (easing: any) => any;
    bezier: (x1: number, y1: number, x2: number, y2: number) => any;
  };

  export function useSharedValue<T>(initialValue: T): SharedValue<T>;
  export function useAnimatedStyle<T>(cb: () => T): T;
  export function withTiming(toValue: number, config?: any): Animation;
  export function withRepeat(animation: Animation, reps: number, reverse?: boolean): Animation;
  export function withSequence(...animations: Animation[]): Animation;
  export function withDelay(delay: number, animation: Animation): Animation;
  export function withSpring(toValue: number, config?: any): Animation;
  export function interpolate(value: number, inputRange: number[], outputRange: number[] | string[]): number | string;
  export function interpolateColor(value: number, inputRange: number[], outputRange: string[]): string;

  const Animated: {
    View: any;
    Text: any;
    Image: any;
    createAnimatedComponent: (component: any) => any;
  };

  export default Animated;
}
