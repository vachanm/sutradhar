import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { ApiError, apiGet, apiPost } from './api';
import type { Booking } from './types';

export type PayResult = 'paid' | 'cancelled' | 'unavailable';

/**
 * Razorpay TEST MODE: open the payment link in an in-app browser, wait for the
 * redirect back to the app, then ask the backend (which verifies the signature
 * or checks with Razorpay directly) whether the booking is confirmed.
 */
export async function payWithRazorpay(bookingId: string): Promise<PayResult> {
  const cfg = await apiGet<{ razorpay_enabled: boolean }>('/payments/config').catch(() => null);
  if (!cfg?.razorpay_enabled) return 'unavailable';
  const returnUrl = Linking.createURL('payment-return');
  let url: string;
  try {
    const res = await apiPost<{ url?: string; already_paid?: boolean }>(
      `/bookings/${bookingId}/pay/razorpay`,
      { return_url: returnUrl },
    );
    if (res.already_paid) return 'paid';
    url = res.url!;
  } catch (e) {
    if (e instanceof ApiError && e.code === 'payments_unavailable') return 'unavailable';
    throw e;
  }
  await WebBrowser.openAuthSessionAsync(url, returnUrl, { showInRecents: false });
  const booking = await apiPost<Booking>(`/bookings/${bookingId}/pay/razorpay/check`).catch(() =>
    apiGet<Booking>(`/bookings/${bookingId}`),
  );
  return booking.status === 'confirmed' ? 'paid' : 'cancelled';
}

/** TEST MODE in-app payment (fallback). */
export function payWithMock(bookingId: string) {
  return apiPost<Booking>(`/bookings/${bookingId}/pay/mock`);
}
