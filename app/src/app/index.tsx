import { useQuery } from '@tanstack/react-query';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { apiGet, type Health } from '@/lib/api';
import { config } from '@/lib/config';
import { isSupabaseConfigured } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

/** Phase 0 placeholder home: brand + a live connection check to the backend. */
export default function Home() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: () => apiGet<Health>('/health'),
    retry: 0,
  });
  const check = health.isFetching
    ? ({ state: 'checking' } as const)
    : health.data
      ? ({ state: 'ok', health: health.data } as const)
      : ({ state: 'error' } as const);

  const supabaseLabel =
    check.state === 'ok'
      ? {
          ok: 'Connected',
          not_configured: 'Keys missing',
          unreachable: 'Unreachable',
          invalid_key: 'Wrong key',
        }[check.health.supabase]
      : '—';

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>FOLK SHOWS · LOCAL GUIDES</Text>
          <Text style={styles.title}>Sutradhar</Text>
          <View style={styles.rule} />
          <Text style={styles.lede}>
            The one who runs the show. Find tonight&apos;s folk performances near you.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Connection check</Text>
          <Row
            label="Backend"
            value={
              check.state === 'checking'
                ? 'Checking…'
                : check.state === 'ok'
                  ? `OK · v${check.health.version}`
                  : 'Not reachable'
            }
            tone={check.state === 'ok' ? 'good' : check.state === 'error' ? 'bad' : 'neutral'}
          />
          <Row
            label="Supabase (server)"
            value={supabaseLabel}
            tone={
              check.state === 'ok' && check.health.supabase === 'ok'
                ? 'good'
                : check.state === 'ok'
                  ? 'bad'
                  : 'neutral'
            }
          />
          <Row
            label="Supabase (app)"
            value={isSupabaseConfigured ? 'Keys set' : 'Keys missing'}
            tone={isSupabaseConfigured ? 'good' : 'bad'}
          />
          <Text style={styles.caption}>{config.apiUrl}</Text>

          <Pressable
            onPress={() => health.refetch()}
            style={({ pressed }) => [styles.button, pressed && { opacity: 0.85 }]}
            accessibilityRole="button">
            <Text style={styles.buttonText}>↻ Check again</Text>
          </Pressable>
        </View>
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
  const color = tone === 'good' ? colors.success : tone === 'bad' ? colors.error : colors.muted;
  const mark = tone === 'good' ? '✓ ' : tone === 'bad' ? '✕ ' : '';
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, { color }]}>
        {mark}
        {value}
      </Text>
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
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  eyebrow: { color: colors.turmeric, fontSize: 13, fontWeight: '700', letterSpacing: 1.5 },
  title: { color: colors.paper, fontSize: 40, fontWeight: '700', fontFamily: 'serif' },
  rule: { height: 2, width: 56, backgroundColor: colors.brass, marginVertical: spacing.xs },
  lede: { color: colors.onDark, fontSize: 17, lineHeight: 24 },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardTitle: { color: colors.ink, fontSize: 20, fontWeight: '700', marginBottom: spacing.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.xs },
  rowLabel: { color: colors.body, fontSize: 17 },
  rowValue: { fontSize: 17, fontWeight: '700' },
  caption: { color: colors.muted, fontSize: 15 },
  button: {
    marginTop: spacing.sm,
    minHeight: 56,
    borderRadius: radius.md,
    backgroundColor: colors.vermilion,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: colors.paper, fontSize: 17, fontWeight: '700' },
});
