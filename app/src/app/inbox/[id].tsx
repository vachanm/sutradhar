import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Celebration } from '@/components/motion';
import {
  BottomSheet,
  Button,
  Card,
  Chip,
  ConfirmActionCard,
  EmptyState,
  Icon,
  Skeleton,
  Text,
  TextField,
  useToast,
  type IconName,
} from '@/components/ui';
import { ArtistScreen } from '@/features/artist/ArtistScreen';
import { ContractCard } from '@/features/private/ContractCard';
import { formatEventWhen } from '@/features/private/format';
import { OtpSheet } from '@/features/private/OtpSheet';
import { PaymentTrail } from '@/features/private/PaymentTrail';
import { currentLanguage } from '@/i18n';
import { apiGet, apiPost } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { colors, spacing } from '@/lib/theme';
import type { PrivateRequest } from '@/lib/types';

type Sheet = 'accept' | 'counter' | 'decline' | 'cancel' | 'sign' | null;

/** One booking request for the artist: answer it, sign the contract, follow the money. */
export default function InboxRequest() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState('');
  const [pct, setPct] = useState(30);
  const [message, setMessage] = useState('');
  const [celebrate, setCelebrate] = useState(0);
  const q = useQuery({
    queryKey: ['inbox-request', id, currentLanguage()],
    queryFn: () => apiGet<PrivateRequest>(`/artist/requests/${id}?lang=${currentLanguage()}`),
  });
  const r = q.data;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['inbox-request', id] });
    qc.invalidateQueries({ queryKey: ['inbox'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    qc.invalidateQueries({ queryKey: ['agent-actions'] });
  };

  const run = async (path: string, body?: object, done?: string) => {
    setBusy(true);
    try {
      await apiPost(path, body);
      haptic.confirm();
      setSheet(null);
      refresh();
      if (done) toast.show({ message: done, icon: 'check-circle' });
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  if (!r) {
    return (
      <ArtistScreen title={t('inbox.request')}>
        {q.isError ? (
          <EmptyState title={friendlyError(q.error, t)} body=" " />
        ) : (
          <View style={{ padding: spacing.md, gap: spacing.md }}>
            <Skeleton height={220} />
            <Skeleton height={120} />
          </View>
        )}
      </ArtistScreen>
    );
  }

  const c = r.contract;
  const myQuote = [...r.quotes].reverse().find((x) => x.status === 'pending');
  const canAnswer =
    !c && ['open', 'quoted'].includes(r.status) && r.my_status !== 'declined' && !myQuote;
  const when = formatEventWhen(r.event_date, r.start_time, t);
  const who = r.organisation ?? r.details.contact_name ?? r.event_type;
  const due = (c?.payments ?? []).filter((p) => p.status === 'created' || p.status === 'pending');
  const readAloud = c
    ? c.summary_local || c.summary
    : t('read.request', {
        who,
        event: r.event_type,
        when,
        people: r.audience_size ?? '—',
        budget: formatINR(r.budget ?? 0),
      });

  const facts: [IconName, string, string][] = [
    ['party-popper', t('request.event'), r.event_type],
    ['drama-masks', t('request.artForm'), r.art_form_name ?? t('request.anyArtForm')],
    ['calendar-clock', t('detail.when'), when],
    [
      'timer-outline',
      t('host.duration'),
      t('show.minutes', { count: r.details.duration_min ?? 60 }),
    ],
    ['account-group-outline', t('request.audience'), String(r.audience_size ?? '—')],
    ['map-marker-outline', t('detail.venue'), r.location_text ?? '—'],
  ];

  return (
    <ArtistScreen title={t('inbox.request')} readAloud={readAloud}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card>
          <Text variant="eyebrow" color="vermilion">
            {t('inbox.from')}
          </Text>
          <Text variant="h1">{who}</Text>
          <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
            {facts.map(([icon, label, value]) => (
              <View key={label} style={styles.fact}>
                <Icon name={icon} size={20} color="brass" />
                <Text variant="caption" color="muted" style={{ width: 92 }}>
                  {label}
                </Text>
                <Text variant="bodyStrong" style={{ flex: 1 }}>
                  {value}
                </Text>
              </View>
            ))}
          </View>
          {r.details.notes ? (
            <Text variant="body" color="body" style={{ marginTop: spacing.md }}>
              {`“${r.details.notes}”`}
            </Text>
          ) : null}
          <View style={styles.budget}>
            <Text variant="caption" color="muted">
              {t('request.budget')}
            </Text>
            <Text variant="display">{formatINR(r.budget ?? 0)}</Text>
          </View>
        </Card>

        {canAnswer && (
          <View style={{ gap: spacing.sm }}>
            <Button
              label={t('inbox.accept', { amount: formatINR(r.budget ?? 0) })}
              icon="check-bold"
              size="lg"
              fullWidth
              onPress={() => setSheet('accept')}
            />
            <Button
              label={t('inbox.counter')}
              icon="swap-horizontal"
              variant="secondary"
              size="lg"
              fullWidth
              onPress={() => {
                setAmount(String(r.budget ?? ''));
                setSheet('counter');
              }}
            />
            <Button
              label={t('inbox.decline')}
              icon="close"
              variant="ghost"
              onPress={() => setSheet('decline')}
              style={{ alignSelf: 'center' }}
            />
          </View>
        )}

        {myQuote && !c && (
          <Card tone="sand" raised={false}>
            <View style={styles.fact}>
              <Icon name="timer-sand" size={24} color="brassDark" />
              <View style={{ flex: 1 }}>
                <Text variant="title">
                  {t('inbox.yourOffer', { amount: formatINR(myQuote.amount) })}
                </Text>
                <Text variant="caption" color="body">
                  {t('inbox.waitingOrganiser')}
                </Text>
              </View>
            </View>
            <Button
              label={t('inbox.changeOffer')}
              icon="pencil"
              variant="ghost"
              onPress={() => {
                setAmount(String(myQuote.amount));
                setPct(myQuote.advance_percent);
                setSheet('counter');
              }}
            />
          </Card>
        )}

        {c && (
          <ContractCard c={c}>
            {c.status === 'draft' && (
              <Button
                label={t('contract.yesSign')}
                icon="draw-pen"
                size="lg"
                fullWidth
                onPress={() => setSheet('sign')}
              />
            )}
            {c.status === 'artist_signed' && (
              <Text variant="body" color="body">
                {t('contract.waitingOrganiserSign')}
              </Text>
            )}
            {['signed', 'completed'].includes(c.status) && due.length > 0 && (
              <Button
                label={t('contract.remind')}
                icon="bell-ring-outline"
                variant="secondary"
                fullWidth
                loading={busy}
                onPress={() =>
                  run(`/artist/contracts/${c.id}/remind`, undefined, t('contract.reminded'))
                }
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

        {c && ['draft', 'artist_signed', 'signed'].includes(c.status) && (
          <Button
            label={t('contract.cancelBooking')}
            icon="close-circle-outline"
            variant="ghost"
            onPress={() => setSheet('cancel')}
            style={{ alignSelf: 'center' }}
          />
        )}
      </ScrollView>

      <BottomSheet
        visible={sheet === 'accept' || sheet === 'decline' || sheet === 'cancel'}
        onClose={() => setSheet(null)}>
        {sheet === 'accept' && (
          <ConfirmActionCard
            title={t('inbox.acceptTitle')}
            summary={t('inbox.acceptBody', { who, when, amount: formatINR(r.budget ?? 0) })}
            rows={[
              { label: t('contract.fee'), value: formatINR(r.budget ?? 0), icon: 'cash' },
              {
                label: t('contract.advance'),
                value: `${formatINR(Math.round(((r.budget ?? 0) * 30) / 100))} (30%)`,
                icon: 'cash-fast',
              },
            ]}
            amount={r.budget ?? undefined}
            busy={busy}
            onYes={() =>
              run(`/artist/requests/${r.id}/accept`, { advance_percent: 30 }).then(() =>
                setCelebrate((n) => n + 1),
              )
            }
            onNo={() => setSheet(null)}
          />
        )}
        {sheet === 'decline' && (
          <ConfirmActionCard
            title={t('inbox.declineTitle')}
            summary={t('inbox.declineBody', { who })}
            busy={busy}
            onYes={() => run(`/artist/requests/${r.id}/decline`, undefined, t('inbox.declined'))}
            onNo={() => setSheet(null)}
          />
        )}
        {sheet === 'cancel' && c && (
          <ConfirmActionCard
            title={t('contract.cancelTitle')}
            summary={t('contract.cancelBody', { who })}
            busy={busy}
            onYes={() =>
              run(`/artist/contracts/${c.id}/cancel`, undefined, t('contract.cancelled'))
            }
            onNo={() => setSheet(null)}
          />
        )}
      </BottomSheet>

      <BottomSheet visible={sheet === 'counter'} onClose={() => setSheet(null)}>
        <Text variant="h2">{t('inbox.counterTitle')}</Text>
        <Text variant="body" color="body">
          {t('inbox.counterBody', { budget: formatINR(r.budget ?? 0) })}
        </Text>
        <TextField
          label={t('contract.fee')}
          value={amount}
          onChangeText={(v) => setAmount(v.replace(/\D/g, '').slice(0, 7))}
          keyboardType="number-pad"
          prefix="₹"
        />
        <Text variant="label" weight="bold">
          {t('contract.advance')}
        </Text>
        <View style={styles.chips}>
          {[20, 30, 50].map((p) => (
            <Chip key={p} label={`${p}%`} selected={pct === p} onPress={() => setPct(p)} />
          ))}
        </View>
        <TextField
          label={t('inbox.message')}
          value={message}
          onChangeText={setMessage}
          placeholder={t('inbox.messageHint')}
          maxLength={300}
        />
        <Button
          label={t('inbox.sendOffer', { amount: formatINR(Number(amount) || 0) })}
          icon="send"
          size="lg"
          fullWidth
          loading={busy}
          disabled={!Number(amount)}
          onPress={() =>
            run(
              `/artist/requests/${r.id}/counter`,
              { amount: Number(amount), advance_percent: pct, message: message || undefined },
              t('inbox.offerSent'),
            )
          }
        />
      </BottomSheet>

      {c && (
        <OtpSheet
          visible={sheet === 'sign'}
          onClose={() => setSheet(null)}
          title={t('contract.signTitle')}
          send={() => apiPost(`/artist/contracts/${c.id}/otp`)}
          submit={async (code) => {
            await apiPost(`/artist/contracts/${c.id}/sign`, { otp: code });
            refresh();
            setCelebrate((n) => n + 1);
            toast.show({ message: t('contract.signedToast'), icon: 'check-decagram' });
          }}
        />
      )}
      <Celebration trigger={celebrate} />
    </ArtistScreen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
  fact: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  budget: {
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  chips: { flexDirection: 'row', gap: spacing.sm },
});
