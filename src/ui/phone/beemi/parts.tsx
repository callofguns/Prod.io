import { MINUTES_PER_DAY, toCalendar } from '../../../sim/core/time';

export const dayLabel = (day: number) => {
  const t = toCalendar((day - 1) * MINUTES_PER_DAY);
  return `${t.month} ${t.date}`;
};

export function Tile({ label, value }: { label: string; value: string }) {
  return <div class="tile"><span class="tile-label">{label}</span><span class="tile-value">{value}</span></div>;
}
