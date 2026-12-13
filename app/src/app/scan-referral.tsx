import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { QRScannerView, Text, useToast } from '@/components/ui';
import { apiGet } from '@/lib/api';
import { haptic } from '@/lib/haptics';
import { parseReferral, useReferral, type ReferralInfo } from '@/lib/referral';
import { colors, spacing } from '@/lib/theme';

/** Scan a driver's / hotel's / homestay's QR: their code is applied to the next booking. */
export default function ScanReferral() {
  const { t } = useTranslation();
  const toast = useToast();
  const set = useReferral((s) => s.set);
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.head}>
        <Text variant="h2" color="white">
          {t('referral.scanTitle')}
        </Text>
        <Text variant="body" color="onDark">
          {t('referral.scanBody')}
        </Text>
      </View>
      <QRScannerView
        onClose={() => router.back()}
        onScan={async (data) => {
          const code = parseReferral(data);
          if (!code) return 'invalid';
          try {
            const p = await apiGet<ReferralInfo>(`/referrals/${encodeURIComponent(code)}`);
            set({ code: p.code, name: p.name, type: p.type });
            haptic.confirm();
            toast.show({ message: t('referral.applied', { name: p.name }), icon: 'check-circle' });
            setTimeout(() => router.back(), 700);
            return 'valid';
          } catch {
            return 'invalid';
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ink },
  head: { padding: spacing.md, gap: 4 },
});
