import type { TFunction } from 'i18next';

/** Shows happen in India: format in IST (UTC+5:30) whatever the phone's zone is. */
const IST_OFFSET_MS = 330 * 60 * 1000;

function istParts(d: Date) {
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  return {
    y: ist.getUTCFullYear(),
    m: ist.getUTCMonth(),
    day: ist.getUTCDate(),
    dow: ist.getUTCDay(),
    h: ist.getUTCHours(),
    min: ist.getUTCMinutes(),
  };
}

const dayNumber = (p: { y: number; m: number; day: number }) =>
  Math.floor(Date.UTC(p.y, p.m, p.day) / 86_400_000);

export function formatTime(iso: string): string {
  const { h, min } = istParts(new Date(iso));
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(min).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** "Tonight · 6:00 pm", "Tomorrow · 6:00 pm", "Sat 13 Dec · 6:00 pm". */
export function formatShowTime(iso: string, t: TFunction, now: Date = new Date()): string {
  const show = istParts(new Date(iso));
  const diff = dayNumber(show) - dayNumber(istParts(now));
  const time = formatTime(iso);
  if (diff === 0) return `${t('show.tonight')} · ${time}`;
  if (diff === 1) return `${t('show.tomorrow')} · ${time}`;
  const days = t('time.days', { returnObjects: true }) as string[];
  const months = t('time.months', { returnObjects: true }) as string[];
  return `${days[show.dow]} ${show.day} ${months[show.m]} · ${time}`;
}

/** Short stamp for paper tickets: "27 SEP". */
export function stampDate(iso: string): string {
  const { day, m } = istParts(new Date(iso));
  const months = [
    'JAN',
    'FEB',
    'MAR',
    'APR',
    'MAY',
    'JUN',
    'JUL',
    'AUG',
    'SEP',
    'OCT',
    'NOV',
    'DEC',
  ];
  return `${day} ${months[m]}`;
}

/** "2 d 3 h", "3 h 20 min", "12 min". */
export function formatCountdown(ms: number, t: TFunction): string {
  const mins = Math.max(0, Math.round(ms / 60_000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return `${t('time.d', { count: d })} ${t('time.h', { count: h })}`;
  if (h > 0) return `${t('time.h', { count: h })} ${t('time.m', { count: m })}`;
  return t('time.m', { count: m });
}
