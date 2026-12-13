import type { TFunction } from 'i18next';

import { currentLanguage } from '@/i18n';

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
  voice_no_credits: 'errors.voiceUnavailable',
  agent_unavailable: 'errors.agentUnavailable',
  no_speech: 'errors.noSpeech',
  bad_audio: 'errors.noSpeech',
  audio_too_long: 'errors.noSpeech',
  approval_expired: 'errors.approvalExpired',
  mic_denied: 'agent.micDenied',
  too_soon: 'errors.tooSoon',
  time_in_past: 'errors.tooSoon',
  date_in_past: 'errors.dateInPast',
  not_a_draft: 'errors.alreadyDone',
  not_published: 'errors.alreadyDone',
  show_closed: 'errors.alreadyDone',
  quote_closed: 'errors.alreadyDone',
  contract_closed: 'errors.alreadyDone',
  request_closed: 'errors.alreadyDone',
  has_bookings: 'errors.hasBookings',
  amount_needed: 'errors.amountNeeded',
  artist_not_signed: 'errors.artistNotSigned',
  advance_first: 'errors.advanceFirst',
  otp_required: 'errors.otpRequired',
  link_expired: 'errors.linkExpired',
  unknown_art_form: 'errors.unknownArtForm',
  deal_not_possible: 'errors.dealNotPossible',
  under_review: 'errors.underReview',
  not_attended: 'errors.notAttended',
  own_show: 'errors.ownShow',
  not_yet: 'errors.notYet',
  slot_overlap: 'errors.slotOverlap',
};

/** One friendly, translated sentence for any error. Never show codes or stack traces. */
export function friendlyError(e: unknown, t: TFunction): string {
  if (!(e instanceof ApiError)) return t('errors.generic');
  const key = CODE_TO_KEY[e.code];
  if (!key) {
    // An unmapped rule from the server: its own sentence is clearer than "something went wrong"
    // (server messages are English, so only when the app is in English).
    const ok = e.status !== undefined && e.status < 500 && !!e.message && e.code !== 'generic';
    return ok && currentLanguage() === 'en' ? e.message : t('errors.generic');
  }
  const count = typeof e.extra.seats_left === 'number' ? e.extra.seats_left : undefined;
  return count !== undefined ? t(key, { count }) : t(key);
}
