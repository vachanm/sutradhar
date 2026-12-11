import type { TFunction } from 'i18next';

import { ApiError } from './api';

const CODE_TO_KEY: Record<string, string> = {
  network: 'errors.network',
  invalid_phone: 'auth.invalidPhone',
  wrong_code: 'auth.wrongCode',
  code_expired: 'auth.codeExpired',
  too_many_requests: 'auth.tooMany',
  too_many_attempts: 'auth.tooMany',
};

/** One friendly, translated sentence for any error. Never show codes or stack traces. */
export function friendlyError(e: unknown, t: TFunction): string {
  const code = e instanceof ApiError ? e.code : 'generic';
  return t(CODE_TO_KEY[code] ?? 'errors.generic');
}
