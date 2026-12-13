import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Logo, Text } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { colors, spacing } from '@/lib/theme';

/**
 * Deep-link target after Razorpay (normally the in-app browser catches it first).
 * Confirms with the backend, then shows the ticket.
 */
export default function PaymentReturn() {
  const { t } = useTranslation();
  const { booking_id, contract_id } = useLocalSearchParams<{
    booking_id?: string;
    contract_id?: string;
    status?: string;
  }>();
  useEffect(() => {
    // Opened on top of the booking screen: that screen finishes the flow itself.
    if (router.canGoBack()) {
      router.back();
      return;
    }
    if (!booking_id && contract_id) {
      router.replace('/my-requests');
      return;
    }
    if (!booking_id) {
      router.replace('/');
      return;
    }
    apiPost(`/bookings/${booking_id}/pay/razorpay/check`)
      .catch(() => null)
      .finally(() => router.replace(`/ticket/${booking_id}`));
  }, [booking_id, contract_id]);
  return (
    <View style={styles.wrap}>
      <Logo kind="mark" height={88} />
      <ActivityIndicator color={colors.vermilion} />
      <Text variant="title">{t('booking.paying')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    backgroundColor: colors.paper,
  },
});
