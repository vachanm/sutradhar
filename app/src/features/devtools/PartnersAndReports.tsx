import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { Badge, Button, Card, Text, useToast } from '@/components/ui';
import { apiGet, apiPost } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { referralLink } from '@/lib/referral';
import { colors, radius, spacing } from '@/lib/theme';
import type { ReferralPartner } from '@/lib/types';

type ReportRow = {
  show_id: string;
  title: string;
  status: string;
  hidden_for_review: boolean;
  troupe_name: string;
  open_reports: number;
  reasons: string[];
  latest_details: string | null;
};

/** Developer tools (English, TEST MODE): partners' QR codes + earnings, and the report queue. */
export function PartnersAndReports() {
  const qc = useQueryClient();
  const toast = useToast();
  const partners = useQuery({
    queryKey: ['dev-referrals'],
    queryFn: () => apiGet<ReferralPartner[]>('/dev/referrals'),
  });
  const reports = useQuery({
    queryKey: ['dev-reports'],
    queryFn: () => apiGet<ReportRow[]>('/dev/reports'),
  });

  const resolve = async (id: string, action: 'dismiss' | 'remove') => {
    try {
      await apiPost(`/dev/reports/${id}/resolve`, { action });
      toast.show({
        message:
          action === 'dismiss' ? 'Reports dismissed — show is back' : 'Show removed and refunded',
        icon: 'check-circle',
      });
      qc.invalidateQueries();
    } catch {
      toast.show({ message: 'Could not update the reports', icon: 'alert' });
    }
  };

  return (
    <>
      <Card>
        <Text variant="h2">Referral partners</Text>
        <Text variant="body" color="body" style={{ marginVertical: spacing.sm }}>
          Drivers, hotels and homestays show this QR to guests. Bookings made with it earn the
          partner their fee (TEST MODE).
        </Text>
        <View style={{ gap: spacing.md }}>
          {(partners.data ?? []).map((p) => (
            <View key={p.code} style={styles.partner}>
              <View style={styles.qr}>
                <QRCode
                  value={referralLink(p.code)}
                  size={84}
                  color={colors.ink}
                  backgroundColor={colors.white}
                />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="title">{p.name}</Text>
                <Text variant="caption" color="body">
                  {`${p.type} · ${p.code} · ${p.fee_percent}% fee`}
                </Text>
                <Text variant="bodyStrong">
                  {`${formatINR(p.earned ?? 0)} earned · ${p.bookings ?? 0} bookings`}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </Card>

      <Card>
        <Text variant="h2">Reported shows</Text>
        <Text variant="body" color="body" style={{ marginVertical: spacing.sm }}>
          Three different reports hide a show until it is checked here.
        </Text>
        {(reports.data ?? []).length === 0 ? (
          <Text variant="body" color="muted">
            No open reports.
          </Text>
        ) : (
          (reports.data ?? []).map((r) => (
            <View key={r.show_id} style={styles.report}>
              <View style={styles.row}>
                <Text variant="title" style={{ flex: 1 }} numberOfLines={1}>
                  {r.title}
                </Text>
                {r.hidden_for_review ? <Badge kind="warning" label="Hidden" /> : null}
              </View>
              <Text variant="caption" color="body">
                {`${r.troupe_name} · ${r.open_reports} reports · ${(r.reasons ?? []).join(', ')}`}
              </Text>
              {r.latest_details ? (
                <Text variant="caption" color="muted">{`“${r.latest_details}”`}</Text>
              ) : null}
              <View style={styles.row}>
                <Button
                  label="Dismiss"
                  size="sm"
                  variant="secondary"
                  onPress={() => resolve(r.show_id, 'dismiss')}
                />
                <Button
                  label="Remove show"
                  size="sm"
                  variant="ink"
                  onPress={() => resolve(r.show_id, 'remove')}
                />
              </View>
            </View>
          ))
        )}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  partner: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  qr: {
    padding: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  report: {
    gap: 4,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
