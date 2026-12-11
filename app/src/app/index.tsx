import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { KolamPattern, Lamp, TempleBorder } from '@/components/motifs';
import { Button, Card, Icon, Text } from '@/components/ui';
import { apiGet, type Health } from '@/lib/api';
import { config } from '@/lib/config';
import { haptic } from '@/lib/haptics';
import { isSupabaseConfigured } from '@/lib/supabase';
import { colors, radius, spacing, type ColorToken } from '@/lib/theme';

/** Placeholder home (real Home arrives in Phase 3). Long-press the title for the Design Gallery. */
export default function Home() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: () => apiGet<Health>('/health'),
    retry: 0,
  });
  const checking = health.isFetching;
  const h = health.data;

  const supabase = h
    ? {
        ok: 'Connected',
        not_configured: 'Keys missing',
        unreachable: 'Unreachable',
        invalid_key: 'Wrong key',
      }[h.supabase]
    : '—';

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.hero}>
          <KolamPattern color={colors.turmeric} opacity={0.12} size={30} />
          <View style={styles.heroRow}>
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text variant="eyebrow" color="turmeric">
                Folk shows · Local guides
              </Text>
              <Pressable
                onLongPress={() => {
                  haptic.confirm();
                  router.push('/dev/gallery');
                }}
                delayLongPress={600}
                accessibilityHint="Long-press to open the design gallery">
                <Text variant="display" color="paper">
                  Sutradhar
                </Text>
              </Pressable>
            </View>
            <Lamp size={76} />
          </View>
          <TempleBorder color={colors.brass} height={12} />
          <Text variant="body" color="onDark">
            The one who runs the show. Find tonight&apos;s folk performances near you.
          </Text>
        </View>

        <Card>
          <Text variant="h2" style={{ marginBottom: spacing.xs }}>
            Connection check
          </Text>
          <Row
            label="Backend"
            value={checking ? 'Checking…' : h ? `OK · v${h.version}` : 'Not reachable'}
            tone={checking ? 'neutral' : h ? 'good' : 'bad'}
          />
          <Row
            label="Supabase (server)"
            value={supabase}
            tone={checking || !h ? 'neutral' : h.supabase === 'ok' ? 'good' : 'bad'}
          />
          <Row
            label="Supabase (app)"
            value={isSupabaseConfigured ? 'Keys set' : 'Keys missing'}
            tone={isSupabaseConfigured ? 'good' : 'bad'}
          />
          <Text variant="caption" color="muted" style={{ marginTop: spacing.xs }}>
            {config.apiUrl}
          </Text>
          <Button
            label="Check again"
            icon="refresh"
            fullWidth
            loading={checking}
            onPress={() => health.refetch()}
            style={{ marginTop: spacing.md }}
          />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: 'good' | 'bad' | 'neutral';
}) {
  const color: ColorToken = tone === 'good' ? 'success' : tone === 'bad' ? 'error' : 'muted';
  return (
    <View style={styles.row}>
      <Text variant="body" color="body">
        {label}
      </Text>
      <View style={styles.value}>
        {tone !== 'neutral' && (
          <Icon name={tone === 'good' ? 'check-circle' : 'close-circle'} size={18} color={color} />
        )}
        <Text variant="bodyStrong" color={color}>
          {value}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  scroll: { padding: spacing.lg, gap: spacing.lg },
  hero: {
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    overflow: 'hidden',
  },
  heroRow: { flexDirection: 'row', alignItems: 'center' },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  value: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
