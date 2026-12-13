import type { BottomTabBarProps } from 'expo-router/tabs';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Text, type IconName } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { colors, spacing } from '@/lib/theme';

export type TabSpec = Record<string, { icon: IconName; activeIcon: IconName; label: string }>;

export const CUSTOMER_TABS: TabSpec = {
  explore: { icon: 'compass-outline', activeIcon: 'compass', label: 'nav.explore' },
  tickets: { icon: 'ticket-outline', activeIcon: 'ticket', label: 'nav.tickets' },
  profile: { icon: 'account-circle-outline', activeIcon: 'account-circle', label: 'nav.profile' },
};

export const ARTIST_TABS: TabSpec = {
  home: { icon: 'home-outline', activeIcon: 'home', label: 'nav.home' },
  shows: { icon: 'drama-masks', activeIcon: 'drama-masks', label: 'nav.shows' },
  earnings: { icon: 'cash-multiple', activeIcon: 'cash-multiple', label: 'nav.earnings' },
  more: {
    icon: 'dots-horizontal-circle-outline',
    activeIcon: 'dots-horizontal-circle',
    label: 'nav.more',
  },
};

/** White tab bar: filled vermilion icon + bold label for the active tab, a short bar above it. */
export function TabBar({
  state,
  emitter,
  navigateToTab,
  tabs = CUSTOMER_TABS,
  large,
}: BottomTabBarProps & { tabs?: TabSpec; large?: boolean }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      {state.routes.map((route, index) => {
        const tab = tabs[route.name];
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
            style={[styles.tab, large && { minHeight: 68 }]}>
            <View style={[styles.dot, focused && styles.dotOn]} />
            <Icon
              name={focused ? tab.activeIcon : tab.icon}
              size={25}
              color={focused ? 'vermilion' : 'muted'}
            />
            <Text
              variant="caption"
              weight={focused ? 'bold' : 'medium'}
              color={focused ? 'ink' : 'muted'}
              numberOfLines={1}
              style={{ fontSize: 12, lineHeight: 16 }}>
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
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 60, gap: 2 },
  dot: {
    position: 'absolute',
    top: 0,
    width: 28,
    height: 3,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: 'transparent',
  },
  dotOn: { backgroundColor: colors.vermilion },
});
