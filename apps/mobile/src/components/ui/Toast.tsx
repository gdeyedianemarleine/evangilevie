import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View, Vibration } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, AlertTriangle, Info, X } from '../icons';
import { colors, fonts, borderRadius, shadows, spacing } from '../../lib/theme';
import { PressableScale } from '../motion/PressableScale';

export type ToastType = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  type: ToastType;
  title: string;
  message?: string;
}

interface ToastContextType {
  show: (toast: Omit<ToastItem, 'id'>) => void;
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
}

const noop = () => {};
const ToastContext = createContext<ToastContextType>({ show: noop, success: noop, error: noop, info: noop });

export const useToast = () => useContext(ToastContext);

const PALETTE: Record<ToastType, { bg: string; border: string; fg: string }> = {
  success: { bg: colors.successLight, border: '#86EFAC', fg: colors.success },
  error: { bg: colors.errorLight, border: '#FCA5A5', fg: colors.error },
  info: { bg: colors.primaryLight, border: '#93C5FD', fg: colors.primaryDark },
};

const ToastView: React.FC<{ item: ToastItem; onClose: () => void }> = ({ item, onClose }) => {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(anim, { toValue: 1, useNativeDriver: Platform.OS !== 'web', damping: 16, stiffness: 180 }).start();
    const t = setTimeout(onClose, item.type === 'error' ? 5200 : 3400);
    return () => clearTimeout(t);
  }, [anim, item.type, onClose]);

  const palette = PALETTE[item.type];
  const Icon = item.type === 'success' ? CheckCircle2 : item.type === 'error' ? AlertTriangle : Info;

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={[
        styles.toast,
        { backgroundColor: palette.bg, borderColor: palette.border },
        {
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }],
        },
      ]}
    >
      <Icon size={20} color={palette.fg} />
      <View style={styles.textBox}>
        <Text style={[styles.title, { color: palette.fg }]}>{item.title}</Text>
        {item.message ? <Text style={styles.message}>{item.message}</Text> : null}
      </View>
      <PressableScale onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Fermer la notification">
        <X size={16} color={colors.textSecondary} />
      </PressableScale>
    </Animated.View>
  );
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);
  const insets = useSafeAreaInsets();

  const remove = useCallback((id: number) => setItems((prev) => prev.filter((t) => t.id !== id)), []);

  const show = useCallback((toast: Omit<ToastItem, 'id'>) => {
    counter.current += 1;
    const id = counter.current;
    setItems((prev) => [...prev.slice(-2), { ...toast, id }]);
    if (Platform.OS !== 'web') {
      try {
        Vibration.vibrate(toast.type === 'error' ? [0, 30, 60, 30] : 15);
      } catch {}
    }
  }, []);

  const value = React.useMemo<ToastContextType>(
    () => ({
      show,
      success: (title, message) => show({ type: 'success', title, message }),
      error: (title, message) => show({ type: 'error', title, message }),
      info: (title, message) => show({ type: 'info', title, message }),
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <View pointerEvents="box-none" style={[styles.host, { top: insets.top + 8 }]}>
        {items.map((item) => (
          <ToastView key={item.id} item={item} onClose={() => remove(item.id)} />
        ))}
      </View>
    </ToastContext.Provider>
  );
};

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    zIndex: 9999,
    elevation: 20,
  },
  toast: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: borderRadius.lg,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
    ...shadows.floating,
  },
  textBox: { flex: 1 },
  title: { fontFamily: fonts.bold, fontSize: 14 },
  message: { fontFamily: fonts.regular, fontSize: 13, color: colors.textPrimary, marginTop: 2, lineHeight: 18 },
  close: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
});
