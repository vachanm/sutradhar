import type { TFunction } from 'i18next';

import { formatTime } from '@/lib/datetime';

/** "Mon 26 Jan" (+ year when not this year) from a YYYY-MM-DD date, in the UI language. */
export function formatDay(isoDate: string, t: TFunction): string {
  const d = new Date(`${isoDate.slice(0, 10)}T12:00:00`);
  const days = t('time.days', { returnObjects: true }) as string[];
  const months = t('time.months', { returnObjects: true }) as string[];
  const year = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}${year}`;
}

/** Day + optional start time ("Mon 26 Jan · 10:00 am"). */
export function formatEventWhen(isoDate: string, time: string | null, t: TFunction): string {
  const day = formatDay(isoDate, t);
  if (!time) return day;
  return `${day} · ${formatTime(`2026-01-01T${time.slice(0, 5)}:00+05:30`)}`;
}
