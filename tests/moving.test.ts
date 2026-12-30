import { expect, it } from 'vitest';
import { newSim, nextDay, skip, today } from './helpers/people';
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

it('pays the team and lets them go when you give the studio up', () => {
  const sim = newSim(3);
  sim.economy.record(dollars(20_000), 'Gift', 'income');
  sim.city.moveTo('realty', 'door');
  sim.dispatch('takeSite', { site: 'dock', how: 'rent' });
  for (const w of [...sim.state.business.applicants]) sim.dispatch('hire', { workerId: w.id });
  nextDay(sim, 2);
  skip(sim, 13 * 60);
  sim.state.business.bookings = [];
  sim.city.moveTo('realty', 'door');
  const expected = sim.state.player.cash + sim.property.payout() - sim.bookings.lastPay(sim.state.business.staff);
  expect(sim.dispatch('leaveSite', {})).toEqual({ ok: true });
  expect(sim.state.player.cash).toBe(expected);
  expect(sim.state.business.staff).toHaveLength(0);
  expect(sim.bookings.weeklyCosts()).toBe(0);
});

it('never lets a move leave you below zero', () => {
  const sim = newSim(3);
  sim.economy.record(dollars(60_000), 'Gift', 'income');
  sim.city.moveTo('realty', 'door');
  sim.dispatch('takeSite', { site: 'brickhouse', how: 'rent' });
  for (const w of [...sim.state.business.applicants]) sim.dispatch('hire', { workerId: w.id });
  nextDay(sim, 5);
  sim.state.business.bookings = [];
  sim.city.moveTo('realty', 'door');
  const need = sim.property.terms('dock', 'rent').now - sim.property.payout() + sim.bookings.lastPay(sim.bookings.tooMany(1));
  sim.state.player.cash = Math.max(0, need) - 1;
  if (need > 0) expect(sim.dispatch('takeSite', { site: 'dock', how: 'rent' }).ok).toBe(false);
  sim.state.player.cash = Math.max(0, need);
  expect(sim.dispatch('takeSite', { site: 'dock', how: 'rent' }).ok).toBe(true);
  expect(sim.state.player.cash).toBeGreaterThanOrEqual(0);
});
