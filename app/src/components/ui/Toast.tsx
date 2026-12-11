import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeOutDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/lib/haptics';
import { colors, radius, shadow, spacing } from '@/lib/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type ToastInput = {
  message: string;
  icon?: IconName;
  /** Shows an Undo button; the bar stays 10 seconds (CLAUDE.md §4.8). */
  onUndo?: () => void;
  durationMs?: number;
};
type ToastItem = ToastInput & { id: number; durationMs: number };

const ToastContext = createContext<{ show: (t: ToastInput) => void; hide: () => void } | null>(
  null,
);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);

  const show = useCallback((t: ToastInput) => {
    setToast({ ...t, id: nextId++, durationMs: t.durationMs ?? (t.onUndo ? 10_000 : 4_000) });
  }, []);
  const hide = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(
      () => setToast((cur) => (cur?.id === toast.id ? null : cur)),
      toast.durationMs,
    );
    return () => clearTimeout(timer);
  }, [toast]);

  const value = useMemo(() => ({ show, hide }), [show, hide]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && <ToastBar key={toast.id} toast={toast} onDone={hide} />}
    </ToastContext.Provider>
  );
}

function ToastBar({ toast, onDone }: { toast: ToastItem; onDone: () => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const progress = useSharedValue(1);

  useEffect(() => {
    progress.set(withTiming(0, { duration: toast.durationMs, easing: Easing.linear }));
  }, [progress, toast.durationMs]);

  const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.value }] }));

  return (
    <Animated.View
      entering={FadeInDown.duration(220)}
      exiting={FadeOutDown.duration(180)}
      style={[styles.wrap, { bottom: insets.bottom + spacing.md }]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert">
      <View style={[styles.toast, shadow.raised]}>
        <View style={styles.row}>
          {toast.icon && <Icon name={toast.icon} size={22} color="turmeric" />}
          <Text variant="body" color="paper" style={{ flex: 1 }}>
            {toast.message}
          </Text>
          {toast.onUndo && (
            <Pressable
              onPress={() => {
                haptic.press();
                toast.onUndo?.();
                onDone();
              }}
              accessibilityRole="button"
              hitSlop={10}
              style={styles.undo}>
              <Icon name="undo-variant" size={20} color="turmeric" />
              <Text variant="bodyStrong" color="turmeric">
                {t('common.undo')}
              </Text>
            </Pressable>
          )}
        </View>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, { transformOrigin: 'left' }, bar]} />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.md, right: spacing.md },
  toast: { backgroundColor: colors.ink, borderRadius: radius.md, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    paddingHorizontal: spacing.md,
    minHeight: 60,
    paddingVertical: spacing.sm,
  },
  undo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 48,
    paddingHorizontal: spacing.sm,
  },
  track: { height: 3, backgroundColor: colors.inkSoft },
  fill: { height: 3, backgroundColor: colors.turmeric },
});
