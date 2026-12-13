import type { TFunction } from 'i18next';

import { ApiError } from './api';

const CODE_TO_KEY: Record<string, string> = {
  network: 'errors.network',
  invalid_phone: 'auth.invalidPhone',
  wrong_code: 'auth.wrongCode',
  code_expired: 'auth.codeExpired',
  too_many_requests: 'auth.tooMany',
  too_many_attempts: 'auth.tooMany',
  not_enough_seats: 'errors.notEnoughSeats',
  sold_out: 'errors.soldOut',
  slot_taken: 'errors.slotTaken',
  invalid_referral: 'errors.invalidReferral',
  payments_unavailable: 'errors.paymentsUnavailable',
  show_started: 'errors.showStarted',
  not_on_sale: 'errors.notOnSale',
  too_late_to_cancel: 'tickets.cancelClosed',
  voice_unavailable: 'errors.voiceUnavailable',
  agent_unavailable: 'errors.agentUnavailable',
  no_speech: 'errors.noSpeech',
  bad_audio: 'errors.noSpeech',
  audio_too_long: 'errors.noSpeech',
  approval_expired: 'errors.approvalExpired',
  mic_denied: 'agent.micDenied',
};

/** One friendly, translated sentence for any error. Never show codes or stack traces. */
export function friendlyError(e: unknown, t: TFunction): string {
  if (!(e instanceof ApiError)) return t('errors.generic');
  const key = CODE_TO_KEY[e.code] ?? 'errors.generic';
  const count = typeof e.extra.seats_left === 'number' ? e.extra.seats_left : undefined;
  return count !== undefined ? t(key, { count }) : t(key);
}
