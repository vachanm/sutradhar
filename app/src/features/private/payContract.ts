import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { ApiError, apiGet, apiPost } from '@/lib/api';
import type { PrivateRequest } from '@/lib/types';

/**
 * Pay a contract's advance or balance with a Razorpay TEST link in an in-app browser.
 * Returns 'unavailable' when Razorpay isn't configured (use the in-app test payment instead).
 */
export async function payContractRazorpay(
  contractId: string,
  requestId: string,
  kind: 'advance' | 'balance',
): Promise<'paid' | 'cancelled' | 'unavailable'> {
  const cfg = await apiGet<{ razorpay_enabled: boolean }>('/payments/config').catch(() => null);
  if (!cfg?.razorpay_enabled) return 'unavailable';
  const returnUrl = Linking.createURL('payment-return');
  try {
    const res = await apiPost<{ url?: string; already_paid?: boolean }>(
      `/contracts/${contractId}/pay/razorpay`,
      { kind, return_url: returnUrl },
    );
    if (res.already_paid) return 'paid';
    await WebBrowser.openAuthSessionAsync(res.url!, returnUrl, { showInRecents: false });
  } catch (e) {
    if (e instanceof ApiError && e.code === 'payments_unavailable') return 'unavailable';
    throw e;
  }
  const r = await apiGet<PrivateRequest>(`/requests/${requestId}`);
  const p = r.contract?.payments.find((x) => x.type === kind);
  return p?.status === 'paid' ? 'paid' : 'cancelled';
}

export function payContractMock(contractId: string, kind: 'advance' | 'balance') {
  return apiPost<PrivateRequest>(`/contracts/${contractId}/pay/mock`, { kind });
}
