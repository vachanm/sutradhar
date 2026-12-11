import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton, Text } from '@/components/ui';
import { colors, spacing } from '@/lib/theme';
import { UIModeProvider } from '@/lib/ui-mode';

type Props = {
  title?: string;
  back?: boolean;
  right?: ReactNode;
  children: ReactNode;
};

/**
 * Shell for every artist screen: artist-size type and touch targets, a header
 * with back + title. (Phase 5 adds the read-aloud button and the mic here.)
 */
export function ArtistScreen({ title, back = true, right, children }: Props) {
  return (
    <UIModeProvider mode="artist">
      <SafeAreaView style={styles.safe} edges={['top']}>
        {(title || back || right) && (
          <View style={styles.header}>
            {back && (
              <IconButton
                icon="arrow-left"
                variant="plain"
                accessibilityLabel="Back"
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
              />
            )}
            <Text variant="h2" numberOfLines={1} style={{ flex: 1 }}>
              {title ?? ''}
            </Text>
            {right}
          </View>
        )}
        {children}
      </SafeAreaView>
    </UIModeProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    minHeight: 64,
  },
});
