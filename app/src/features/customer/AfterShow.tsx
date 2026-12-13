import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View } from 'react-native';

import { Celebration, PressableScale } from '@/components/motion';
import {
  Badge,
  BottomSheet,
  Button,
  Card,
  Chip,
  Icon,
  Text,
  TextField,
  useToast,
} from '@/components/ui';
import { currentLanguage } from '@/i18n';
import { ApiError, apiGet, apiPost } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { sendOrQueue } from '@/lib/outbox';
import { colors, radius, spacing } from '@/lib/theme';

const TIPS = [50, 100, 200, 500];

/** After the show (CLAUDE.md §5.1): rate, review, tip the artists (UPI, TEST MODE), follow. */
export function AfterShow({
  showId,
  artistId,
  troupe,
}: {
  showId: string;
  artistId: string;
  troupe: string;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const toast = useToast();
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [tip, setTip] = useState(200);
  const [custom, setCustom] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [paySheet, setPaySheet] = useState<{ tipId: string; amount: number } | null>(null);
  const [party, setParty] = useState(0);
  const follows = useQuery({
    queryKey: ['follows'],
    queryFn: () => apiGet<string[]>('/me/follows'),
  });
  const following = (follows.data ?? []).includes(artistId);
  const amount = Number(custom) || tip;

  const review = async () => {
    setBusy(true);
    try {
      await apiPost(`/shows/${showId}/review`, {
        rating: stars,
        text: text.trim() || undefined,
        language: currentLanguage(),
      });
      haptic.confirm();
      setReviewed(true);
      toast.show({ message: t('after.thanksReview'), icon: 'star' });
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  const startTip = async () => {
    setBusy(true);
    try {
      const r = await apiPost<{ tip_id: string; amount: number }>('/tips', {
        show_id: showId,
        amount,
        message: note.trim() || undefined,
      });
      // Razorpay TEST link (UPI) when available, else the in-app test payment.
      const cfg = await apiGet<{ razorpay_enabled: boolean }>('/payments/config').catch(() => null);
      if (cfg?.razorpay_enabled) {
        try {
          const returnUrl = Linking.createURL('payment-return');
          const { url } = await apiPost<{ url: string }>(`/tips/${r.tip_id}/pay/razorpay`, {
            return_url: returnUrl,
          });
          await WebBrowser.openAuthSessionAsync(url, returnUrl, { showInRecents: false });
          const st = await apiGet<{ paid: boolean }>(`/tips/${r.tip_id}`);
          if (st.paid) return done(r.amount);
        } catch (e) {
          if (!(e instanceof ApiError && e.code === 'payments_unavailable')) throw e;
        }
      }
      setPaySheet({ tipId: r.tip_id, amount: r.amount });
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  const done = (amt: number) => {
    haptic.confirm();
    setParty((n) => n + 1);
    setPaySheet(null);
    setCustom('');
    setNote('');
    toast.show({
      message: t('after.thanksTip', { amount: formatINR(amt), troupe }),
      icon: 'heart',
    });
  };

  const toggleFollow = async () => {
    try {
      const r = await sendOrQueue(`/artists/${artistId}/follow`, following ? 'DELETE' : 'POST');
      if (r === 'queued')
        toast.show({ message: t('offline.willSend'), icon: 'cloud-upload-outline' });
      haptic.tap();
      qc.invalidateQueries({ queryKey: ['follows'] });
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <Card>
        <Text variant="h2">{t('after.title')}</Text>
        <Text variant="body" color="body">
          {t('after.body', { troupe })}
        </Text>
        {reviewed ? (
          <View style={styles.done}>
            <Icon name="check-circle" size={22} color="success" />
            <Text variant="bodyStrong">{t('after.thanksReview')}</Text>
          </View>
        ) : (
          <>
            <View
              style={styles.stars}
              accessibilityRole="adjustable"
              accessibilityLabel={t('after.rate')}>
              {[1, 2, 3, 4, 5].map((n) => (
                <PressableScale
                  key={n}
                  onPress={() => {
                    haptic.tap();
                    setStars(n);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t('a11y.stars', { count: n })}
                  accessibilityState={{ selected: n <= stars }}
                  hitSlop={6}>
                  <Icon
                    name={n <= stars ? 'star' : 'star-outline'}
                    size={40}
                    color={n <= stars ? 'turmeric' : 'hairline'}
                  />
                </PressableScale>
              ))}
            </View>
            {stars > 0 && (
              <>
                <TextField
                  label={t('after.review')}
                  value={text}
                  onChangeText={setText}
                  multiline
                  placeholder={t('after.reviewHint')}
                  maxLength={1000}
                />
                <Button label={t('after.submitReview')} fullWidth loading={busy} onPress={review} />
              </>
            )}
          </>
        )}
      </Card>

      <Card>
        <View style={styles.head}>
          <Icon name="hand-heart" size={24} color="vermilion" />
          <Text variant="h2" style={{ flex: 1 }}>
            {t('after.tipTitle')}
          </Text>
          <Badge kind="testMode" />
        </View>
        <Text variant="body" color="body">
          {t('after.tipBody', { troupe })}
        </Text>
        <View style={styles.chips}>
          {TIPS.map((a) => (
            <Chip
              key={a}
              label={formatINR(a)}
              selected={!custom && tip === a}
              onPress={() => {
                setCustom('');
                setTip(a);
              }}
            />
          ))}
        </View>
        <View style={styles.row}>
          <Text variant="bodyStrong">₹</Text>
          <TextInput
            value={custom}
            onChangeText={(v) => setCustom(v.replace(/\D/g, '').slice(0, 5))}
            keyboardType="number-pad"
            placeholder={t('after.other')}
            placeholderTextColor={colors.muted}
            style={styles.input}
            accessibilityLabel={t('after.other')}
          />
        </View>
        <TextField
          label={t('after.note')}
          value={note}
          onChangeText={setNote}
          placeholder={t('after.noteHint')}
          maxLength={200}
        />
        <Button
          label={t('after.tipNow', { amount: formatINR(amount) })}
          icon="heart"
          showIcon
          fullWidth
          loading={busy}
          disabled={amount < 10}
          onPress={startTip}
        />
      </Card>

      <Button
        label={following ? t('after.following', { troupe }) : t('after.follow', { troupe })}
        icon={following ? 'check' : 'account-plus-outline'}
        showIcon
        variant={following ? 'secondary' : 'outline'}
        fullWidth
        onPress={toggleFollow}
      />

      <BottomSheet visible={!!paySheet} onClose={() => setPaySheet(null)}>
        <View style={styles.head}>
          <Text variant="h2" style={{ flex: 1 }}>
            {t('payment.testTitle')}
          </Text>
          <Badge kind="testMode" />
        </View>
        <View style={styles.upi}>
          <Icon name="cellphone-check" size={24} color="success" />
          <Text variant="bodyStrong">UPI · success@sutradhar</Text>
        </View>
        <Text variant="number" align="center">
          {formatINR(paySheet?.amount ?? 0)}
        </Text>
        <Button
          label={t('payment.payNow', { amount: formatINR(paySheet?.amount ?? 0) })}
          icon="check-bold"
          size="lg"
          fullWidth
          haptics="confirm"
          loading={busy}
          onPress={async () => {
            if (!paySheet) return;
            setBusy(true);
            try {
              await apiPost(`/tips/${paySheet.tipId}/pay/mock`);
              done(paySheet.amount);
            } catch (e) {
              toast.show({ message: friendlyError(e, t), icon: 'alert' });
            } finally {
              setBusy(false);
            }
          }}
        />
      </BottomSheet>
      <Celebration trigger={party} />
    </View>
  );
}

const styles = StyleSheet.create({
  stars: {
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'center',
    marginVertical: spacing.md,
  },
  done: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.sand,
  },
  input: { flex: 1, minHeight: 50, fontSize: 18, color: colors.ink, fontFamily: 'DMSans_700Bold' },
  upi: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.successTint,
  },
});
