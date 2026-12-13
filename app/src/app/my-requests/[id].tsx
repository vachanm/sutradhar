import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrassShield } from '@/components/motifs';
import { Celebration } from '@/components/motion';
import {
  Badge,
  BottomSheet,
  Button,
  Card,
  ConfirmActionCard,
  EmptyState,
  Icon,
  IconButton,
  Skeleton,
  Text,
  useToast,
  type IconName,
} from '@/components/ui';
import { ContractCard } from '@/features/private/ContractCard';
import { formatEventWhen } from '@/features/private/format';
import { payContractMock, payContractRazorpay } from '@/features/private/payContract';
import { PaymentTrail } from '@/features/private/PaymentTrail';
import { currentLanguage } from '@/i18n';
import { apiGet, apiPost } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { colors, spacing } from '@/lib/theme';
import type { PrivateRequest, Quote } from '@/lib/types';

type Sheet =
  | { kind: 'accept'; quote: Quote }
  | { kind: 'sign' }
  | { kind: 'pay'; what: 'advance' | 'balance' }
  | { kind: 'cancel' }
  | null;

/** One private booking request for the organiser: quotes → contract → advance → balance. */
export default function MyRequest() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  const [celebrate, setCelebrate] = useState(0);
  const q = useQuery({
    queryKey: ['my-request', id, currentLanguage()],
    queryFn: () => apiGet<PrivateRequest>(`/requests/${id}?lang=${currentLanguage()}`),
    refetchInterval: 15_000,
  });
  const r = q.data;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['my-request', id] });
    qc.invalidateQueries({ queryKey: ['my-requests'] });
  };
  const run = async (fn: () => Promise<unknown>, done?: string, party = false) => {
    setBusy(true);
    try {
      await fn();
      haptic.confirm();
      setSheet(null);
      refresh();
      if (party) setCelebrate((n) => n + 1);
      if (done) toast.show({ message: done, icon: 'check-circle' });
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  if (!r) {
    return (
      <SafeAreaView style={styles.safe}>
        {q.isError ? (
          <EmptyState title={friendlyError(q.error, t)} body=" " />
        ) : (
          <View style={{ padding: spacing.md, gap: spacing.md }}>
            <Skeleton height={200} />
            <Skeleton height={140} />
          </View>
        )}
      </SafeAreaView>
    );
  }

  const c = r.contract;
  const pending = r.quotes.filter((x) => x.status === 'pending');
  const pays = Object.fromEntries((c?.payments ?? []).map((p) => [p.type, p]));
  const advanceDue = c?.status === 'signed' && pays.advance && pays.advance.status !== 'paid';
  const balanceDue =
    !!c &&
    ['signed', 'completed'].includes(c.status) &&
    pays.advance?.status === 'paid' &&
    pays.balance &&
    pays.balance.status !== 'paid';
  const subs = r.status === 'open' ? (r.details.substitutes ?? []) : [];
  const steps: [IconName, string, boolean][] = [
    ['send-check', t('request.step.sent', { count: r.sent_to }), true],
    ['tag-outline', t('request.step.quote'), r.quotes.length > 0],
    ['file-sign', t('request.step.signed'), !!c && ['signed', 'completed'].includes(c.status)],
    ['cash-check', t('request.step.advance'), pays.advance?.status === 'paid'],
  ];

  const pay = async (what: 'advance' | 'balance') => {
    if (!c) return;
    setBusy(true);
    try {
      const res = await payContractRazorpay(c.id, r.id, what);
      if (res === 'unavailable') setSheet({ kind: 'pay', what });
      else if (res === 'paid') {
        haptic.confirm();
        setCelebrate((n) => n + 1);
        refresh();
      }
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <IconButton
          icon="arrow-left"
          variant="plain"
          size={44}
          accessibilityLabel={t('common.back')}
          onPress={() => router.back()}
        />
        <Text variant="h2" style={{ flex: 1 }} numberOfLines={1}>
          {r.organisation ?? r.event_type}
        </Text>
        <Badge kind="testMode" style={{ alignSelf: 'center' }} />
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card>
          <Text variant="eyebrow" color="vermilion">
            {r.event_type}
          </Text>
          <Text variant="h1">{formatEventWhen(r.event_date, r.start_time, t)}</Text>
          <Text variant="body" color="body">
            {[
              r.art_form_name ?? t('request.anyArtForm'),
              r.audience_size ? t('request.people', { count: r.audience_size }) : null,
              r.location_text,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <Text variant="title" style={{ marginTop: spacing.sm }}>
            {`${t('request.budget')}: ${formatINR(r.budget ?? 0)}`}
          </Text>
          <View style={styles.steps}>
            {steps.map(([icon, label, done]) => (
              <View key={label} style={styles.step}>
                <View style={[styles.stepDot, done && styles.stepDone]}>
                  <Icon name={done ? 'check' : icon} size={16} color={done ? 'white' : 'muted'} />
                </View>
                <Text variant="label" color={done ? 'ink' : 'muted'} style={{ flex: 1 }}>
                  {label}
                </Text>
              </View>
            ))}
          </View>
        </Card>

        {pending.length > 0 && (
          <View style={{ gap: spacing.sm }}>
            <Text variant="h2">{t('request.quotes')}</Text>
            {pending.map((qt) => (
              <Card key={qt.id}>
                <View style={styles.quoteHead}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.inline}>
                      <Text variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>
                        {qt.troupe_name}
                      </Text>
                      {qt.verified && <BrassShield size={16} />}
                    </View>
                    {qt.rating != null && (
                      <Text
                        variant="caption"
                        color="muted">{`★ ${qt.rating.toFixed(1)} · ${t('detail.reviews', { count: qt.reviews ?? 0 })}`}</Text>
                    )}
                  </View>
                  <Text variant="h1">{formatINR(qt.amount)}</Text>
                </View>
                {qt.message ? (
                  <Text
                    variant="body"
                    color="body"
                    style={{ marginTop: spacing.sm }}>{`“${qt.message}”`}</Text>
                ) : null}
                <Text variant="caption" color="muted" style={{ marginTop: 4 }}>
                  {t('request.advanceOf', { percent: qt.advance_percent })}
                </Text>
                <View style={styles.actions}>
                  <Button
                    label={t('request.acceptQuote')}
                    onPress={() => setSheet({ kind: 'accept', quote: qt })}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label={t('common.no')}
                    variant="secondary"
                    onPress={() => run(() => apiPost(`/quotes/${qt.id}/decline`))}
                  />
                </View>
              </Card>
            ))}
          </View>
        )}

        {c && (
          <ContractCard c={c}>
            {c.status === 'draft' && (
              <Text variant="body" color="body">
                {t('request.artistSigning')}
              </Text>
            )}
            {c.status === 'artist_signed' && (
              <Button
                label={t('request.signContract')}
                icon="draw-pen"
                showIcon
                size="lg"
                fullWidth
                onPress={() => setSheet({ kind: 'sign' })}
              />
            )}
            {advanceDue && (
              <Button
                label={t('request.payAdvance', { amount: formatINR(pays.advance.amount) })}
                icon="lock-outline"
                showIcon
                size="lg"
                fullWidth
                loading={busy}
                onPress={() => pay('advance')}
              />
            )}
            {balanceDue && (
              <Button
                label={t('request.payBalance', { amount: formatINR(pays.balance.amount) })}
                icon="lock-outline"
                showIcon
                size="lg"
                fullWidth
                loading={busy}
                onPress={() => pay('balance')}
              />
            )}
          </ContractCard>
        )}

        {c && (c.payments.length > 0 || c.reminders.length > 0) && (
          <Card>
            <Text variant="h2" style={{ marginBottom: spacing.sm }}>
              {t('contract.money')}
            </Text>
            <PaymentTrail payments={c.payments} reminders={c.reminders} />
          </Card>
        )}

        {subs.length > 0 && (
          <View style={{ gap: spacing.sm }}>
            <Text variant="h2">{t('request.substitutes')}</Text>
            <Text variant="body" color="body">
              {t('request.substitutesBody')}
            </Text>
            {subs.map((s) => (
              <Card key={s.artist_id}>
                <View style={styles.quoteHead}>
                  <View style={{ flex: 1 }}>
                    <Text variant="title">{s.troupe_name}</Text>
                    {s.km != null && (
                      <Text variant="caption" color="muted">
                        {t('show.km', { km: s.km })}
                      </Text>
                    )}
                  </View>
                  <Button
                    label={t('request.invite')}
                    size="sm"
                    onPress={() =>
                      run(
                        () => apiPost(`/requests/${r.id}/invite`, { artist_id: s.artist_id }),
                        t('request.invited'),
                      )
                    }
                  />
                </View>
              </Card>
            ))}
          </View>
        )}

        {['open', 'quoted'].includes(r.status) && (
          <Button
            label={t('request.cancel')}
            variant="ghost"
            onPress={() => setSheet({ kind: 'cancel' })}
            style={{ alignSelf: 'center' }}
          />
        )}
      </ScrollView>

      <BottomSheet visible={!!sheet} onClose={() => setSheet(null)}>
        {sheet?.kind === 'accept' && (
          <ConfirmActionCard
            title={t('request.acceptTitle')}
            summary={t('request.acceptBody', {
              troupe: sheet.quote.troupe_name,
              amount: formatINR(sheet.quote.amount),
            })}
            amount={sheet.quote.amount}
            busy={busy}
            onYes={() =>
              run(() => apiPost(`/quotes/${sheet.quote.id}/accept`), t('request.accepted'), true)
            }
            onNo={() => setSheet(null)}
          />
        )}
        {sheet?.kind === 'sign' && c && (
          <ConfirmActionCard
            title={t('request.signTitle')}
            summary={c.summary_local || c.summary}
            amount={c.fee}
            busy={busy}
            onYes={() => run(() => apiPost(`/contracts/${c.id}/sign`), t('request.signed'), true)}
            onNo={() => setSheet(null)}
          />
        )}
        {sheet?.kind === 'pay' && c && (
          <>
            <View style={styles.mockHead}>
              <Text variant="h2">{t('payment.testTitle')}</Text>
              <Badge kind="testMode" />
            </View>
            <Text variant="body" color="body">
              {t('payment.testBody')}
            </Text>
            <Text variant="number" align="center">
              {formatINR(pays[sheet.what]?.amount ?? 0)}
            </Text>
            <Button
              label={t('payment.payNow', { amount: formatINR(pays[sheet.what]?.amount ?? 0) })}
              icon="check-bold"
              size="lg"
              fullWidth
              haptics="confirm"
              loading={busy}
              onPress={() => run(() => payContractMock(c.id, sheet.what), t('request.paid'), true)}
            />
          </>
        )}
        {sheet?.kind === 'cancel' && (
          <ConfirmActionCard
            title={t('request.cancelTitle')}
            summary={t('request.cancelBody')}
            busy={busy}
            onYes={() => run(() => apiPost(`/requests/${r.id}/cancel`))}
            onNo={() => setSheet(null)}
          />
        )}
      </BottomSheet>
      <Celebration trigger={celebrate} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  scroll: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
  steps: {
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDone: { backgroundColor: colors.success },
  quoteHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  mockHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
