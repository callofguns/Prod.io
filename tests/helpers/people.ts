import { createNewGameState, DEFAULT_SETUP } from '../../src/sim/core/state';
import { Simulation } from '../../src/sim/Simulation';
import { MINUTES_PER_DAY, toCalendar } from '../../src/sim/core/time';
import { dollars } from '../../src/sim/core/money';
import { createRng, nextFloat } from '../../src/sim/core/rng';
import type { Person } from '../../src/sim/industry';
import type { Contact } from '../../src/sim/relations';

/** A producer with money, a few beats on the store and BeeMI. */
export function newSim(seed = 1, beats = 4): Simulation {
  const sim = new Simulation(createNewGameState(seed, DEFAULT_SETUP));
  sim.economy.record(dollars(5000), 'Gift', 'income');
  sim.dispatch('joinSociety', {});
  sim.dispatch('debugAddBeats', { count: beats });
  for (const b of sim.state.studio.beats) sim.dispatch('listBeat', { beatId: b.id });
  return sim;
}

export const now = (sim: Simulation) => sim.state.clock.totalMinutes;
export const today = (sim: Simulation) => toCalendar(now(sim)).day;
export const skip = (sim: Simulation, minutes: number) => {
  for (let left = minutes; left > 0; left -= 60) {
    sim.state.needs = { energy: 90, food: 90, mood: 70 };
    sim.dispatch('debugSkipMinutes', { minutes: Math.min(60, left) });
  }
};
export const nextDay = (sim: Simulation, days = 1) => skip(sim, days * MINUTES_PER_DAY);

/** An unsigned artist you could have over, with the personality you need. */
export function artist(sim: Simulation, over: Partial<Person> = {}): Person {
  const p = sim.industry.artists().find((x) => !x.landmark && !x.label && !sim.relations.find(x.id))!;
  return Object.assign(p, { fame: 20, trait: 'humble' }, over);
}

/** Someone you already know this well. */
export function friend(sim: Simulation, bond: number, over: Partial<Person> = {}): { p: Person; c: Contact } {
  const p = artist(sim, over);
  const c = sim.relations.contact(p.id);
  Object.assign(c, { bond, known: true });
  return { p, c };
}

/** Rigs the dice of the relationship systems: every roll is almost 0 (chances succeed) or almost 1 (they fail). */
export function rig(sim: Simulation, luck: 'good' | 'bad'): void {
  const stuck = luck === 'good' ? LOW : HIGH;
  sim.state.relations.rng = { seed: 1, get state() { return stuck; }, set state(_) { /* always the same roll */ } };
}
export function unrig(sim: Simulation): void {
  sim.state.relations.rng = createRng(1234);
}

/** A stream state that rolls the value you want. `nextFloat` adds its step first, so this is the state after the step. */
const stateFor = (want: (v: number) => boolean): number => {
  for (let i = 1; ; i++) if (want(nextFloat({ seed: 1, state: (i - 0x6d2b79f5) >>> 0 }))) return i;
};
const LOW = stateFor((v) => v < 0.001);
const HIGH = stateFor((v) => v > 0.999);
