import * as Haptics from 'expo-haptics';

const safe = (p: () => Promise<void>) => () => {
  p().catch(() => {});
};

/** Haptic vocabulary (CLAUDE.md §7.5). Fails silently where unsupported. */
export const haptic = {
  tap: safe(() => Haptics.selectionAsync()),
  press: safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  confirm: safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warn: safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
