import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge, Button, Card, Icon, IconButton, Text, useToast } from '@/components/ui';
import { apiGet, apiPost, type Health } from '@/lib/api';
import { config } from '@/lib/config';
import { haptic } from '@/lib/haptics';
import { useAuth } from '@/lib/auth';
import { useOnboarding } from '@/lib/onboarding';
import { isSupabaseConfigured } from '@/lib/supabase';
import { colors, spacing, type ColorToken } from '@/lib/theme';

/** Developer tools (English only, TEST MODE): connection check and demo reset. */
export default function DevStatus() {
  const toast = useToast();
  const qc = useQueryClient();
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const health = useQuery({
    queryKey: ['health'],
    queryFn: () => apiGet<Health>('/health'),
    retry: 0,
  });
  const h = health.data;
  const checking = health.isFetching;

  const reset = async () => {
    setResetting(true);
    try {
      await apiPost('/dev/reset');
      await qc.invalidateQueries();
      haptic.confirm();
      toast.show({ message: 'Demo data restored', icon: 'restore' });
    } catch {
      toast.show({ message: 'Reset failed — is the backend running?', icon: 'alert' });
    } finally {
      setResetting(false);
      setConfirmReset(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <IconButton
          icon="arrow-left"
          variant="plain"
          accessibilityLabel="Back"
          onPress={() => router.back()}
        />
        <Text variant="h2" style={{ flex: 1 }}>
          Developer tools
        </Text>
        <Badge kind="testMode" />
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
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
            value={
              h
                ? {
                    ok: 'Connected',
                    not_configured: 'Keys missing',
                    unreachable: 'Unreachable',
                    invalid_key: 'Wrong key',
                  }[h.supabase]
                : '—'
            }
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
            variant="secondary"
            fullWidth
            loading={checking}
            onPress={() => health.refetch()}
            style={{ marginTop: spacing.md }}
          />
        </Card>

        <Card>
          <Text variant="h2">Demo reset</Text>
          <Text variant="body" color="body" style={{ marginVertical: spacing.sm }}>
            Restores every show, booking, request and ticket to the seed state. Tonight&apos;s
            Kalaripayattu goes back to 30 of 50 sold.
          </Text>
          {confirmReset ? (
            <View style={{ gap: spacing.sm }}>
              <Button
                label="Yes, reset everything"
                icon="restore"
                fullWidth
                loading={resetting}
                onPress={reset}
              />
              <Button
                label="Cancel"
                variant="secondary"
                fullWidth
                onPress={() => setConfirmReset(false)}
              />
            </View>
          ) : (
            <Button
              label="Reset demo data"
              icon="restore"
              variant="ink"
              fullWidth
              onPress={() => setConfirmReset(true)}
            />
          )}
        </Card>

        <Card>
          <Text variant="h2">Start over</Text>
          <Text variant="body" color="body" style={{ marginVertical: spacing.sm }}>
            Signs out and replays onboarding from &quot;Choose your language&quot;, like a fresh
            install.
          </Text>
          <Button
            label="Start over"
            icon="restart"
            variant="secondary"
            fullWidth
            onPress={async () => {
              await useAuth.getState().signOut();
              useOnboarding.getState().reset();
              router.replace('/');
            }}
          />
        </Card>

        <Button
          label="Design gallery"
          icon="palette-outline"
          variant="ghost"
          onPress={() => router.push('/dev/gallery')}
        />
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  scroll: { padding: spacing.md, gap: spacing.md },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  value: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
