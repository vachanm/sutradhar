import { Linking } from 'react-native';

/** Turn-by-turn directions in Google Maps (app if installed, else browser). */
export function openDirections(lat: number, lng: number) {
  Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
}

const gcal = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

/** Add to calendar via Google Calendar's event template (no permissions needed). */
export function addToCalendar(opts: {
  title: string;
  startsAt: string;
  durationMin: number;
  location: string;
  details?: string;
}) {
  const start = new Date(opts.startsAt);
  const end = new Date(start.getTime() + opts.durationMin * 60_000);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: opts.title,
    dates: `${gcal(start)}/${gcal(end)}`,
    location: opts.location,
    details: opts.details ?? '',
  });
  Linking.openURL(`https://calendar.google.com/calendar/render?${params.toString()}`);
}
