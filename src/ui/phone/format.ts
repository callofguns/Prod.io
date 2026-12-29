import { formatMoney, type Cents } from '../../sim/core/money';
import { formatClock, MINUTES_PER_DAY, MINUTES_PER_HOUR, toCalendar } from '../../sim/core/time';

export const signedMoney = (c: Cents) => (c > 0 ? `+${formatMoney(c)}` : formatMoney(c).replace('-', '−'));

/** "Today 14:20", "Yesterday 09:05" or "Mon Jan 4, 08:00", relative to the current game minute. */
export function when(minute: number, now: number): string {
  const t = toCalendar(minute);
  const today = toCalendar(now);
  const dayDiff = today.day - t.day;
  if (dayDiff === 0) return `Today ${formatClock(t)}`;
  if (dayDiff === 1) return `Yesterday ${formatClock(t)}`;
  return `${t.weekday} ${t.month} ${t.date}, ${formatClock(t)}`;
}

/** "5 min ago", "3 h ago", "2 d ago". */
export const ago = (minute: number, now: number) => {
  const m = now - minute;
  if (m < MINUTES_PER_HOUR) return `${Math.max(1, m)} min ago`;
  if (m < MINUTES_PER_DAY) return `${Math.floor(m / MINUTES_PER_HOUR)} h ago`;
  return `${Math.floor(m / MINUTES_PER_DAY)} d ago`;
};
