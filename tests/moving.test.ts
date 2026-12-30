import { expect, it } from 'vitest';
import { newSim, nextDay, today } from './helpers/people';
import { dollars } from '../src/sim/core/money';

it('names the engineers who do not fit in a smaller studio, and pays only them', () => {
  const sim = newSim(3);
  sim.economy.record(dollars(60_000), 'Gift', 'income');
  sim.city.moveTo('realty', 'door');
  expect(sim.dispatch('takeSite', { site: 'brickhouse', how: 'rent' }).ok).toBe(true);
  for (const w of [...sim.state.business.applicants]) sim.dispatch('hire', { workerId: w.id });
  expect(sim.bookings.engineers()).toHaveLength(3);
  nextDay(sim);
  sim.state.business.bookings = [];

  const extra = sim.bookings.tooMany(1);
  expect(extra).toHaveLength(1);
  expect(Math.min(...sim.bookings.engineers().map((w) => w.skill))).toBe(extra[0]!.skill);
  const pay = sim.bookings.owed(extra[0]!, today(sim));
  const expected = sim.state.player.cash + sim.property.payout() - sim.property.terms('dock', 'rent').now - pay;
  sim.city.moveTo('realty', 'door');
  expect(sim.dispatch('takeSite', { site: 'dock', how: 'rent' }).ok).toBe(true);
  expect(sim.state.player.cash).toBe(expected);
  expect(sim.bookings.engineers().some((w) => w.id === extra[0]!.id)).toBe(false);
});
