import { BOOKINGS, HOURS, RATES } from '../../../content/business';
import { PriceStepper } from '../beathub/PriceStepper';
import { Switch, count, type TabProps } from './parts';

/** What an hour costs, when you're open, and who decides. */
export function PricesTab({ sim, run }: TabProps) {
  const { bookings } = sim;
  const b = sim.state.business;
  const manager = bookings.manager();
  const word = bookings.priceWord();
  const day = bookings.interest();
  return (
    <>
      <section>
        <h3 class="app-heading">Price per hour</h3>
        <div class="rb-price">
          <PriceStepper label="hourly" value={b.rate} steps={RATES} onChange={(rate) => run(sim.dispatch('setStudioRate', { rate }))} />
          <span class={`rb-word ${word === 'Fair' ? 'rb-good' : word.includes('xpensive') ? 'rb-bad' : ''}`}>{word}</span>
        </div>
        <p class="app-empty">About {count(Math.round(day * 10) / 10, 'artist')} a day look for a room here at this price. A better studio and better reviews let you ask for more.</p>
      </section>

      <section>
        <h3 class="app-heading">Opening hours</h3>
        <div class="deal-options" role="radiogroup" aria-label="Opening hours">
          {HOURS.map((h) => (
            <button key={h.id} role="radio" aria-checked={b.hours === h.id} class="deal-option" onClick={() => run(sim.dispatch('setStudioHours', { hours: h.id }))}>
              <span class="deal-cash">{h.name}</span>
              <span class="deal-share">{h.open}:00 to {h.close % 24 === 0 ? '0:00' : `${h.close}:00`}</span>
            </button>
          ))}
        </div>
        <p class="app-empty">One engineer works up to {BOOKINGS.engineerHours} hours a day. Longer days need two.</p>
      </section>

      <section>
        <h3 class="app-heading">Who does what</h3>
        <div class="rows">
          <Switch on={b.selfRun} title="Book me too" onChange={(on) => run(sim.dispatch('setSelfRun', { on }))}>
            One session a day when no engineer is free. You have to be there.
          </Switch>
          <Switch on={b.autoRate} title="Manager sets the price" disabled={!manager} onChange={(on) => run(sim.dispatch('setAutoRate', { on }))}>
            {manager ? `${manager.name} checks it every evening.` : 'You need to hire a manager first.'}
          </Switch>
        </div>
      </section>
    </>
  );
}
