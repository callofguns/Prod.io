import { useState } from 'preact/hooks';
import type { Worker } from '../../../sim/business';
import { toCalendar } from '../../../sim/core/time';
import { ROLES, STAFF } from '../../../content/business';
import { Facts } from '../../components/Facts';
import { Level, count, money, type TabProps } from './parts';

/** The people who work for you, and the ones who want to. */
export function StaffTab({ sim, run }: TabProps) {
  const { bookings } = sim;
  const { staff, applicants } = sim.state.business;
  const [asking, setAsking] = useState<number | null>(null);
  const seats = (sim.property.site()?.rooms ?? 1) * STAFF.engineersPerRoom;
  const today = toCalendar(sim.state.clock.totalMinutes).day;

  const about = (w: Worker) => (
    <span class="row-main">
      <span class="row-title">{w.name}</span>
      <Facts class="row-sub" items={[ROLES[w.role].name, `Skill ${w.skill}`, `${money(w.wage)} a week`]} />
      <Level label={`${w.name}'s skill`} value={w.skill} />
    </span>
  );

  return (
    <>
      <section>
        <h3 class="app-heading">Your team <span class="count">{bookings.engineers().length} of {count(seats, 'engineer')}</span></h3>
        {staff.length === 0 ? <p class="app-empty">Nobody yet. Without an engineer you run every session yourself.</p> : (
          <ul class="rows">
            {staff.map((w) => {
              const owed = bookings.owed(w, today);
              return (
                <li key={w.id} class="rb-person">
                  <div class="row">
                    {about(w)}
                    {asking !== w.id && <button class="order quiet" onClick={() => setAsking(w.id)}>Let go</button>}
                  </div>
                  {asking === w.id && (
                    <div class="rb-ask">
                      <p class="app-empty">{owed > 0 ? `You owe ${w.name} ${money(owed)} for the days since payday.` : `You don't owe ${w.name} anything.`} Their sessions go to someone else, or get cancelled.</p>
                      <div class="offer-actions">
                        <button class="ghost-button danger-link" onClick={() => { if (run(sim.dispatch('fire', { workerId: w.id }))) setAsking(null); }}>
                          {owed > 0 ? `Pay ${money(owed)} and let go` : 'Let go'}
                        </button>
                        <button class="ghost-button" onClick={() => setAsking(null)}>Keep</button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {staff.length > 0 && <p class="app-empty">Pay goes out on Mondays. If you can't pay someone, they quit.</p>}
      </section>

      <section>
        <h3 class="app-heading">Looking for work</h3>
        {applicants.length === 0 ? <p class="app-empty">Nobody right now. New people apply every Monday.</p> : (
          <>
            <ul class="rows">
              {applicants.map((w) => {
                const blocked = bookings.hireBlocker(w);
                return (
                  <li key={w.id} class="row">
                    {about(w)}
                    <button class="order quiet" disabled={!!blocked} title={blocked ?? undefined} onClick={() => run(sim.dispatch('hire', { workerId: w.id }))}>Hire</button>
                  </li>
                );
              })}
            </ul>
            {[...new Set(applicants.map((w) => bookings.hireBlocker(w)))].map((why) => why && <p key={why} class="app-empty">{why}</p>)}
            <p class="app-empty">Engineers run sessions. A manager brings in more bookings, orders repairs and can set the price. New people apply every Monday; better studios get better ones.</p>
          </>
        )}
      </section>
    </>
  );
}
