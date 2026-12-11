/** ₹ with Indian digit grouping: 125000 → "₹1,25,000". No Intl dependency. */
export function formatINR(amount: number, opts: { symbol?: boolean } = {}): string {
  const { symbol = true } = opts;
  const negative = amount < 0;
  const [whole, frac] = Math.abs(Math.round(amount * 100) / 100)
    .toFixed(2)
    .split('.');
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}` : last3;
  const body = frac === '00' ? grouped : `${grouped}.${frac}`;
  return `${negative ? '−' : ''}${symbol ? '₹' : ''}${body}`;
}

/** 75 → "1:15" */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
