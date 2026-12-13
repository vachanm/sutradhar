import * as WebBrowser from 'expo-web-browser';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, StyleSheet, View } from 'react-native';

import {
  Badge,
  Button,
  Card,
  Icon,
  ReadAloudButton,
  Text,
  useToast,
  type BadgeKind,
  type IconName,
} from '@/components/ui';
import { apiGet } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { colors, radius, spacing } from '@/lib/theme';
import type { Contract } from '@/lib/types';
import { useSpeaker } from '@/lib/voice';

import { formatEventWhen } from './format';

const STATUS: Record<Contract['status'], BadgeKind> = {
  draft: 'warning',
  artist_signed: 'warning',
  signed: 'success',
  completed: 'success',
  cancelled: 'neutral',
};

/** The agreement in big, plain rows; read aloud; open or share the PDF. */
export function ContractCard({ c, children }: { c: Contract; children?: ReactNode }) {
  const { t } = useTranslation();
  const toast = useToast();
  const speaker = useSpeaker();
  const tm = c.terms;

  const pdf = async (share: boolean) => {
    try {
      const { url } = await apiGet<{ url: string }>(`/contracts/${c.id}/pdf-link`);
      if (share) await Share.share({ message: `${t('contract.title')}: ${url}`, url });
      else await WebBrowser.openBrowserAsync(url);
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    }
  };

  const rows: [IconName, string, string][] = [
    ['account-tie-outline', t('contract.organiser'), tm.organiser],
    ['drama-masks', t('contract.artists'), tm.troupe],
    ['calendar-clock', t('detail.when'), formatEventWhen(tm.event_date, tm.start_time, t)],
    ['map-marker-outline', t('detail.venue'), tm.venue],
    ['timer-outline', t('host.duration'), t('show.minutes', { count: tm.duration_min })],
    ['cash', t('contract.fee'), formatINR(tm.fee)],
    ['cash-fast', t('contract.advance'), `${formatINR(tm.advance)} (${tm.advance_percent}%)`],
    ['cash-clock', t('contract.balance'), formatINR(tm.balance)],
  ];

  return (
    <Card>
      <View style={styles.head}>
        <Icon name="file-sign" size={26} color="vermilion" />
        <Text variant="h2" style={{ flex: 1 }}>
          {t('contract.title')}
        </Text>
        <Badge kind={STATUS[c.status]} label={t(`contract.status.${c.status}`)} />
      </View>
      <View style={styles.listen}>
        <Text variant="body" color="body" style={{ flex: 1 }}>
          {c.summary_local || c.summary}
        </Text>
        <ReadAloudButton
          state={speaker.state}
          onPress={() => speaker.toggle(c.summary_local || c.summary)}
        />
      </View>
      <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
        {rows.map(([icon, label, value]) => (
          <View key={label} style={styles.row}>
            <Icon name={icon} size={20} color="brass" />
            <Text variant="caption" color="muted" style={{ width: 96 }}>
              {label}
            </Text>
            <Text variant="bodyStrong" style={{ flex: 1 }}>
              {value}
            </Text>
          </View>
        ))}
      </View>
      <Text variant="caption" color="muted" style={{ marginTop: spacing.sm }}>
        {tm.cancellation}
      </Text>
      <View style={styles.signs}>
        <SignLine
          done={!!c.artist_confirmed_at}
          label={t('contract.artistSigned')}
          otp={c.otp_verified}
        />
        <SignLine done={!!c.organiser_confirmed_at} label={t('contract.organiserSigned')} />
      </View>
      {children ? <View style={{ gap: spacing.sm, marginTop: spacing.md }}>{children}</View> : null}
      <View style={styles.pdf}>
        <Button
          label={t('contract.viewPdf')}
          icon="file-pdf-box"
          showIcon
          variant="secondary"
          size="sm"
          onPress={() => pdf(false)}
        />
        <Button
          label={t('contract.share')}
          icon="share-variant"
          showIcon
          variant="ghost"
          size="sm"
          onPress={() => pdf(true)}
        />
      </View>
    </Card>
  );
}

function SignLine({ done, label, otp }: { done: boolean; label: string; otp?: boolean }) {
  const { t } = useTranslation();
  return (
    <View style={styles.signLine}>
      <Icon
        name={done ? 'check-decagram' : 'clock-outline'}
        size={18}
        color={done ? 'success' : 'muted'}
      />
      <Text variant="label" color={done ? 'ink' : 'muted'}>
        {done ? label : t('contract.notSigned', { who: label })}
        {done && otp ? `  ·  ${t('contract.withCode')}` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  listen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.vermilionTint,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  signs: { gap: 6, marginTop: spacing.md },
  signLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pdf: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
});
