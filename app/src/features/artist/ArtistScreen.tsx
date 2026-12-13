import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton, Text } from '@/components/ui';
import { AgentHeaderButtons } from '@/features/agent/AgentHeaderButtons';
import { colors, spacing } from '@/lib/theme';
import { UIModeProvider } from '@/lib/ui-mode';

type Props = {
  title?: string;
  back?: boolean;
  right?: ReactNode;
  /** Text spoken by the header speaker button (CLAUDE.md §4.2). */
  readAloud?: string;
  /** Show the Talk-to-Sutradhar mic (default true). */
  mic?: boolean;
  /** Mic opens the agent in place on this screen instead of the Talk screen. */
  onMic?: () => void;
  children: ReactNode;
};

/**
 * Shell for every artist screen: artist-size type and touch targets, a header
 * with back + title, a read-aloud speaker and the Talk-to-Sutradhar mic.
 */
export function ArtistScreen({
  title,
  back = true,
  right,
  readAloud,
  mic = true,
  onMic,
  children,
}: Props) {
  return (
    <UIModeProvider mode="artist">
      <SafeAreaView style={styles.safe} edges={['top']}>
        {(title || back || right || readAloud || mic) && (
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
            {right ?? <AgentHeaderButtons readAloud={readAloud} mic={mic} onMic={onMic} />}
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
