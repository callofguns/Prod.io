import { expect, it } from 'vitest';
import { Simulation } from '../src/sim/Simulation';
import { createRng, nextFloat, pick } from '../src/sim/core/rng';
import { DM, type Tone } from '../src/content/relations';
import { DISTRO } from '../src/content/sessions';
import { newSim, now, skip, today } from './helpers/people';

/** Walks the whole save looking for numbers that went wrong and text that was never filled in. */
function check(value: unknown, path = 'state'): void {
  if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`${path} is ${value}`);
  if (value === undefined) throw new Error(`${path} is undefined`);
  if (typeof value === 'string' && /\{\w+\}|undefined|NaN/.test(value)) throw new Error(`${path}: "${value}"`);
  if (typeof value === 'object' && value !== null) for (const [k, v] of Object.entries(value)) check(v, `${path}.${k}`);
}

it.each([1, 2])('200 busy days with people, sessions, releases and beef hold together (seed %i)', { timeout: 60_000 }, (seed) => {
  let sim = newSim(seed, 6);
  const dice = createRng(900 + seed);
  const chance = (p: number) => nextFloat(dice) < p;
  sim.dispatch('upgradePlan', {});
  let sessions = 0;
  let answered = 0;

  for (let d = 0; d < 200; d++) {
    const { relations, beathub } = sim.state;
    if (d % 3 === 0) {
      sim.dispatch('debugAddBeats', { count: 1 });
      sim.dispatch('listBeat', { beatId: sim.state.studio.beats.at(-1)!.id });
    }
    for (const o of beathub.offers) if (o.status === 'open') sim.dispatch(chance(0.5) ? 'acceptOffer' : 'declineOffer', { offerId: o.id });
    for (const p of sim.catalog.overLimit()) sim.dispatch(chance(0.7) ? 'sellLicense' : 'pullSong', { placementId: p.id });

    // Write to people, and answer most of them.
    for (const c of [...relations.contacts]) {
      const answers = sim.relations.answers(c.id);
      if (answers.length > 0 && chance(0.8)) {
        sim.dispatch('answerDm', { personId: c.id, choice: pick(dice, answers).choice });
        answered += 1;
      }
      const topics = sim.relations.topics(c.id).filter((t) => !t.blocked);
      if (topics.length === 0 || chance(0.6)) continue;
      const topic = (topics.find((t) => t.id === 'work') ?? pick(dice, topics)).id;
      expect(sim.dispatch('sendDm', { personId: c.id, topic, tone: pick(dice, sim.relations.lines(c.id, topic)).choice as Tone }).ok).toBe(true);
      if (chance(0.05)) sim.dispatch('sendGift', { personId: c.id });
      if (chance(0.05)) sim.dispatch('shoutOut', { personId: c.id });
    }
    const someone = pick(dice, sim.industry.artists());
    if (sim.relations.topics(someone.id).some((t) => t.id === 'hello' && !t.blocked)) sim.dispatch('sendDm', { personId: someone.id, topic: 'hello', tone: sim.relations.lines(someone.id, 'hello')[0]!.choice as Tone });
    if (chance(0.03)) sim.dispatch('callOut', { personId: someone.id, tone: 'direct' });
    for (const p of sim.catalog.uncredited()) if (chance(0.1)) sim.dispatch(chance(0.5) ? 'fileClaim' : 'callOut', { placementId: p.id, personId: p.artistId, tone: 'direct' });
    if (sim.beef.yourTurn()) sim.dispatch('answerBeef', { move: pick(dice, ['clapBack', 'joke', 'settle', 'quiet'] as const) });
    if (!sim.releases.active()) sim.dispatch('joinDistro', {});
    for (const c of sim.releases.ready()) {
      if (chance(0.7)) sim.dispatch('scheduleRelease', { collabId: c.id, day: pick(dice, sim.releases.fridays()), promo: Math.floor(nextFloat(dice) * DISTRO.promos.length), featId: pick(dice, [null, ...sim.releases.features(c).map((p) => p.id)]) });
    }

    // The day itself: show up to most sessions.
    const end = now(sim) + 1440;
    while (now(sim) < end) {
      const next = relations.bookings.find((b) => now(sim) >= b.at - 30 && now(sim) <= b.at + 30);
      if (next && chance(0.9)) {
        sim.city.moveTo(next.place === 'home' ? 'apartment' : 'studio', 'door');
        const beat = sim.sessions.beats().at(-1);
        if (beat && sim.dispatch('startSession', { beatId: beat.id, room: next.place === 'home' ? 'home' : 'roomB' }).ok) {
          while (sim.sessions.moment()) sim.dispatch('playMoment', { optionId: pick(dice, sim.sessions.moment()!.options).id });
          sim.dispatch('settleSplit', { ask: pick(dice, ['accept', 'more', 'less'] as const) });
          sim.dispatch('settleSplit', { ask: 'accept' });
          expect(sim.state.activity).toBeNull();
          sessions += 1;
        }
      }
      skip(sim, 30);
    }

    if (d % 25 === 24) {
      check(sim.state);
      sim = new Simulation(JSON.parse(JSON.stringify(sim.state))); // save and load
    }
  }

  const { relations, catalog } = sim.state;
  expect(sessions).toBeGreaterThan(10);
  expect(answered).toBeGreaterThan(20);
  expect(today(sim)).toBeGreaterThan(200);
  expect(Number.isInteger(sim.state.player.cash)).toBe(true);
  expect(relations.collabs.filter((c) => c.status === 'out').length).toBe(catalog.placements.filter((p) => p.tier === 'collab').length);
  for (const c of relations.contacts) {
    expect(c.bond).toBeGreaterThanOrEqual(0);
    expect(c.bond).toBeLessThanOrEqual(100);
    expect(c.chat.length).toBeLessThanOrEqual(DM.keepLines);
  }
  expect(Math.abs(relations.opinion)).toBeLessThanOrEqual(50);
  expect(JSON.stringify(sim.state).length).toBeLessThan(1_500_000);
});
