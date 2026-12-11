import type { BottomTabBarProps } from 'expo-router/tabs';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Text, type IconName } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { colors, spacing } from '@/lib/theme';

const TABS: Record<string, { icon: IconName; activeIcon: IconName; label: string }> = {
  explore: { icon: 'compass-outline', activeIcon: 'compass', label: 'nav.explore' },
  tickets: { icon: 'ticket-outline', activeIcon: 'ticket', label: 'nav.tickets' },
  profile: { icon: 'account-circle-outline', activeIcon: 'account-circle', label: 'nav.profile' },
};

/** Paper tab bar; the active tab is marked by a small vermilion lamp dot (CLAUDE.md §7.5). */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      {state.routes.map((route, index) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = state.index === index;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={t(tab.label)}
            onPress={() => {
              const e = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !e.defaultPrevented) {
                haptic.tap();
                navigateToTab(route.key);
              }
            }}
            style={styles.tab}>
            <View style={[styles.dot, focused && styles.dotOn]} />
            <Icon
              name={focused ? tab.activeIcon : tab.icon}
              size={26}
              color={focused ? 'ink' : 'muted'}
            />
            <Text variant="label" color={focused ? 'ink' : 'muted'} numberOfLines={1}>
              {t(tab.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    paddingTop: 4,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 60, gap: 1 },
  dot: { width: 6, height: 6, borderRadius: 3, marginBottom: 3, backgroundColor: 'transparent' },
  dotOn: { backgroundColor: colors.vermilion },
});
