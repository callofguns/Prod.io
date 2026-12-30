import { BOOKINGS } from '../../../content/business';
import type { Simulation } from '../../../sim/Simulation';
import { toCalendar } from '../../../sim/core/time';
import { Face } from '../industry/bits';
import { Stars } from './Stars';
import { count } from './parts';

/** What artists wrote after their session. */
export function ReviewsTab({ sim }: { sim: Simulation }) {
  const b = sim.state.business;
  const today = toCalendar(sim.state.clock.totalMinutes).day;
  const ago = (day: number) => (day >= today ? 'Today' : day === today - 1 ? 'Yesterday' : `${today - day} days ago`);
  if (b.reviews.length === 0) return <p class="app-empty">No reviews yet. Every artist who books you leaves one.</p>;
  return (
    <>
      <section class="rb-rating">
        <span class="rb-score">{sim.bookings.stars().toFixed(1)}</span>
        <span class="row-main"><Stars n={Math.round(sim.bookings.stars())} /><span class="row-sub">{count(b.done, 'session')} so far. Your rating comes from the last {BOOKINGS.reviewsKept} reviews.</span></span>
      </section>
      <ul class="rows rb-reviews">
        {[...b.reviews].reverse().map((r, i) => {
          const p = sim.industry.person(r.artistId);
          return (
            <li key={b.reviews.length - i} class="row">
              {p && <Face person={p} />}
              <span class="row-main">
                <span class="rb-gear-head"><span class="row-title">{r.artist}</span><span class="row-time">{ago(r.day)}</span></span>
                <Stars n={r.stars} />
                <span class="rb-review">{r.text}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
