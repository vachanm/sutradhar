import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Celebration } from '@/components/motion';
import {
  Badge,
  BottomSheet,
  Button,
  Card,
  ConfirmActionCard,
  Icon,
  Segmented,
  Skeleton,
  Text,
  useToast,
} from '@/components/ui';
import { AgentHeaderButtons } from '@/features/agent/AgentHeaderButtons';
import { apiPost } from '@/lib/api';
import { formatShowTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { useEarnings, useMyArtist } from '@/lib/queries';
import { colors, spacing } from '@/lib/theme';
import type { Earnings } from '@/lib/types';

export default function ArtistEarnings() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const toast = useToast();
  const [period, setPeriod] = useState<Earnings['period']>('week');
  const earnings = useEarnings(period);
  const artist = useMyArtist();
  const e = earnings.data;
  const members = artist.data?.members ?? [];
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [celebrate, setCelebrate] = useState(0);

  const preview = (amount: number) =>
    members.map((m) => ({
      label: m.name,
      value: formatINR(Math.round((amount * m.share_percent) / 100)),
      icon: 'account' as const,
    }));

  const payout = async () => {
    setBusy(true);
    try {
      await apiPost('/me/payouts');
      setConfirm(false);
      setCelebrate((n) => n + 1);
      toast.show({ message: t('earnings.paid'), icon: 'cash-check' });
      qc.invalidateQueries({ queryKey: ['earnings'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      toast.show({ message: friendlyError(err, t), icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={earnings.isRefetching}
            onRefresh={() => {
              earnings.refetch();
            }}
            colors={[colors.vermilion]}
          />
        }>
        <View style={styles.inline}>
          <Text variant="h1" style={{ flex: 1 }}>
            {t('nav.earnings')}
          </Text>
          <AgentHeaderButtons
            readAloud={
              e
                ? t('read.earnings', {
                    earned: formatINR(e.totals.earned),
                    balance: formatINR(e.balance),
                  })
                : undefined
            }
          />
        </View>
        <Segmented
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'week', label: t('earnings.week') },
            { value: 'month', label: t('earnings.month') },
            { value: 'all', label: t('earnings.all') },
          ]}
        />

        {!e ? (
          <Skeleton height={160} />
        ) : (
          <>
            <Card>
              <Text variant="eyebrow" color="vermilion">
                {t('earnings.yourShare')}
              </Text>
              <Text variant="number">{formatINR(e.totals.earned)}</Text>
              <Text variant="caption" color="body">
                {t('earnings.fromTickets', {
                  gross: formatINR(e.totals.gross),
                  village: formatINR(e.totals.village_fund),
                })}
              </Text>
            </Card>

            <Card tone="ink">
              <Text variant="eyebrow" color="turmeric">
                {t('earnings.balance')}
              </Text>
              <Text variant="number" color="paper">
                {formatINR(e.balance)}
              </Text>
              <Button
                label={t('earnings.payout')}
                icon="bank-transfer"
                size="lg"
                fullWidth
                disabled={e.balance <= 0}
                onPress={() => setConfirm(true)}
                style={{ marginTop: spacing.md }}
              />
              <Badge kind="testMode" style={{ marginTop: spacing.sm, alignSelf: 'center' }} />
            </Card>

            <Card>
              <View style={styles.inline}>
                <Icon name="account-group" size={24} color="brass" />
                <Text variant="title" style={{ flex: 1 }}>
                  {t('earnings.split')}
                </Text>
                <Button
                  label={t('earnings.editSplit')}
                  variant="ghost"
                  icon="pencil"
                  onPress={() => router.push('/troupe')}
                />
              </View>
              {members.map((m) => (
                <View key={m.id} style={styles.memberRow}>
                  <Text variant="body" style={{ flex: 1 }}>
                    {m.name}
                  </Text>
                  <Text variant="bodyStrong">{`${m.share_percent}%`}</Text>
                </View>
              ))}
            </Card>

            <Text variant="eyebrow" color="vermilion">
              {t('earnings.byShow')}
            </Text>
            {e.shows.length === 0 && e.private.length === 0 && (
              <Text variant="body" color="body">
                {t('earnings.none')}
              </Text>
            )}
            {e.shows.map((s) => (
              <Card
                key={s.show_id}
                onPress={() => router.push(`/manage/${s.show_id}`)}
                accessibilityLabel={s.title}>
                <View style={styles.inline}>
                  <View style={{ flex: 1 }}>
                    <Text variant="title" numberOfLines={1}>
                      {s.title}
                    </Text>
                    <Text variant="caption" color="body">
                      {`${formatShowTime(s.starts_at, t)} · ${t('artist.ticketsSold', { count: s.tickets })}`}
                    </Text>
                  </View>
                  <Text variant="h2">{formatINR(s.artist_share)}</Text>
                </View>
              </Card>
            ))}
            {e.private.map((p) => (
              <Card key={p.id}>
                <View style={styles.inline}>
                  <Icon name="handshake-outline" size={24} color="brass" />
                  <View style={{ flex: 1 }}>
                    <Text variant="title">{p.organisation ?? t('earnings.private')}</Text>
                    <Text variant="caption" color="body">
                      {t(`earnings.type.${p.type}`)}
                    </Text>
                  </View>
                  <Text variant="h2">{formatINR(p.amount)}</Text>
                </View>
              </Card>
            ))}

            {e.payouts.length > 0 && (
              <>
                <Text variant="eyebrow" color="vermilion">
                  {t('earnings.payouts')}
                </Text>
                {e.payouts.map((p) => (
                  <Card key={p.id} tone="sand" raised={false}>
                    <View style={styles.inline}>
                      <Icon name="cash-check" size={24} color="success" />
                      <Text variant="title" style={{ flex: 1 }}>
                        {formatShowTime(p.created_at, t)}
                      </Text>
                      <Text variant="h2">{formatINR(p.amount)}</Text>
                    </View>
                    <Text variant="caption" color="body">
                      {p.split.map((x) => `${x.name} ${formatINR(x.amount)}`).join(' · ')}
                    </Text>
                  </Card>
                ))}
              </>
            )}
          </>
        )}
      </ScrollView>

      <BottomSheet visible={confirm} onClose={() => setConfirm(false)}>
        {e && (
          <ConfirmActionCard
            title={t('earnings.confirmTitle', { amount: formatINR(e.balance) })}
            summary={t('earnings.confirmBody')}
            rows={preview(e.balance)}
            busy={busy}
            onYes={payout}
            onNo={() => setConfirm(false)}
          />
        )}
      </BottomSheet>
      <Celebration trigger={celebrate} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  scroll: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  memberRow: {
    flexDirection: 'row',
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
});
