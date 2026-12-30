import type { ClientBooking } from '../../../sim/business';
import { MINUTES_PER_HOUR, formatClock, toCalendar } from '../../../sim/core/time';
import { BOOKINGS, EQUIPMENT } from '../../../content/business';
import { useSimEvents } from '../../hooks/useSim';
import { Facts } from '../../components/Facts';
import { Face } from '../industry/bits';
import { Tile } from '../beemi/parts';
import { count, money, type TabProps } from './parts';

/** Who is in, who is coming, and how the week is going. */
export function TodayTab({ sim, run, onStarted }: TabProps & { onStarted: () => void }) {
  useSimEvents(sim, ['minute']);
  const { bookings, state } = sim;
  const { business: b, activity } = state;
  const week = bookings.week();
  const now = state.clock.totalMinutes;
  const today = toCalendar(now).day;
  const list = bookings.upcoming();
  const inNow = list.filter((x) => x.status !== 'booked');
  const later = list.filter((x) => x.status === 'booked');
  const yours = (x: ClientBooking) => x.workerId === null;
  const running = activity?.kind === 'engineering' ? activity.bookingId : null;
  const who = (x: ClientBooking) => (x.id === running ? 'You are running it' : bookings.worker(x.workerId)?.name ?? 'You');
  const day = (x: ClientBooking) => (toCalendar(x.start).day === today ? 'Today' : toCalendar(x.start).weekday);
  const hours = (x: ClientBooking) => `${formatClock(toCalendar(x.start))} to ${formatClock(toCalendar(x.start + x.hours * MINUTES_PER_HOUR))}`;

  return (
    <>
      <section>
        <div class="tiles rb-tiles" role="group" aria-label="Last 7 days">
          <Tile label="Earned" value={money(Math.round(week.income / 100) * 100)} />
          <Tile label="Costs" value={money(Math.round(week.costs / 100) * 100)} />
          <Tile label="Rating" value={b.reviews.length ? bookings.stars().toFixed(1) : 'New'} />
        </div>
        <p class="app-empty tiles-note">
          <Facts items={[`${count(week.bookings, 'session')} in the last 7 days`, week.turnedAway > 0 && `${week.turnedAway} couldn't get a room`]} />
        </p>
      </section>

      {b.broken.length > 0 && (
        <p class="rb-alert">{b.broken.map((s) => EQUIPMENT[s].name).join(' and ')} {b.broken.length > 1 || b.broken[0] === 'mics' || b.broken[0] === 'acoustics' ? 'need' : 'needs'} a repair. Order it under Studio.</p>
      )}

      <section>
        <h3 class="app-heading">In the studio now</h3>
        {inNow.length === 0 ? <p class="app-empty">Nobody. {later.length ? '' : `Tomorrow fills up every evening at ${BOOKINGS.planHour}:00.`}</p> : (
          <ul class="rows">
            {inNow.map((x) => {
              const p = sim.industry.person(x.artistId);
              const blocked = bookings.runBlocker(x);
              return (
                <li key={x.id} class={x.status === 'waiting' ? 'rb-waiting' : ''}>
                  <div class="row">
                    {p && <Face person={p} />}
                    <span class="row-main">
                      <span class="row-title">{p?.name ?? 'Someone'}</span>
                      <Facts class="row-sub" items={[hours(x), `Room ${x.room + 1}`, x.status === 'waiting' ? 'Waiting for you' : who(x)]} />
                    </span>
                    <span class="row-amount">{money(x.rate * x.hours)}</span>
                  </div>
                  {x.id !== running && (x.status === 'waiting' || !blocked) && (
                    <div class="rb-run">
                      <button class={`order ${x.status === 'waiting' ? '' : 'quiet'}`} disabled={!!blocked}
                        onClick={() => { if (run(sim.dispatch('runBooking', { bookingId: x.id }))) onStarted(); }}>
                        {yours(x) ? 'Run it' : 'Take over'}
                      </button>
                      {blocked && <span class="row-sub">{blocked}</span>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {later.length > 0 && (
        <section>
          <h3 class="app-heading">Coming up</h3>
          <ul class="rows">
            {later.map((x) => (
              <li key={x.id} class="row">
                <span class="row-main">
                  <span class="row-title">{sim.industry.person(x.artistId)?.name ?? 'Someone'}</span>
                  <Facts class="row-sub" items={[`${day(x)} ${hours(x)}`, `Room ${x.room + 1}`]} />
                </span>
                <span class={`rb-who ${yours(x) ? 'rb-you' : ''}`}>{who(x)}</span>
              </li>
            ))}
          </ul>
          {later.some(yours) && <p class="app-empty">Be at your studio for the ones that say You. They wait {BOOKINGS.patience} minutes, then leave a bad review.</p>}
        </section>
      )}
    </>
  );
}
