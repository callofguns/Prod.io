import { expect, it } from 'vitest';
import { Simulation } from '../src/sim/Simulation';
import { createRng, nextFloat, pick } from '../src/sim/core/rng';
import { DM, type Tone } from '../src/content/relations';
import { DISTRO } from '../src/content/sessions';
import { newSim, now, skip, today } from './helpers/people';
import { EQUIPMENT_SLOTS, HOURS, RATES, SITE_IDS } from '../src/content/business';
import { CAMPAIGN, CHANNEL_IDS, ISSUES, LABEL_DEAL_IDS } from '../src/content/label';
import { PACKS } from '../src/content/packs';
import { CLUB, CLUB_IDS, COMPANY_IDS, DIRECTOR_IDS, DISTRO_CUTS, FESTIVAL, GROUP, MERCH, MERCH_IDS, MERCH_RULES, MGMT, RIG_SLOTS, TICKETS } from '../src/content/empire';
import { dollars } from '../src/sim/core/money';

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

it.each([1, 2])('200 days of running a studio badly and well hold together (seed %i)', { timeout: 60_000 }, (seed) => {
  let sim = newSim(seed, 6);
  const dice = createRng(70 + seed);
  const chance = (p: number) => nextFloat(dice) < p;
  sim.economy.record(dollars(90_000), 'Gift', 'income');
  sim.state.finance.credit = 720;
  let ran = 0;
  let own = 0;

  for (let d = 0; d < 200; d++) {
    const b = sim.state.business;
    if (!b.lease || chance(0.02)) {
      sim.city.moveTo('realty', 'door');
      sim.dispatch('takeSite', { site: pick(dice, SITE_IDS), how: pick(dice, ['rent', 'rent', 'buy', 'mortgage'] as const) });
    }
    if (chance(0.01)) sim.dispatch('leaveSite', {});
    if (chance(0.1)) sim.dispatch('buyEquipment', { slot: pick(dice, EQUIPMENT_SLOTS) });
    for (const slot of [...sim.state.business.broken]) if (chance(0.5)) sim.dispatch('repairEquipment', { slot });
    if (chance(0.2) && b.applicants.length > 0) sim.dispatch('hire', { workerId: pick(dice, b.applicants).id });
    if (chance(0.04) && b.staff.length > 0) sim.dispatch('fire', { workerId: pick(dice, b.staff).id });
    if (chance(0.1)) sim.dispatch('setStudioRate', { rate: pick(dice, RATES) });
    if (chance(0.1)) sim.dispatch('setStudioHours', { hours: pick(dice, HOURS).id });
    if (chance(0.1)) sim.dispatch('setSelfRun', { on: chance(0.7) });
    if (chance(0.1)) sim.dispatch('setAutoRate', { on: chance(0.7) });
    if (chance(0.03)) sim.state.player.cash = Math.min(sim.state.player.cash, 0); // a very bad day
    if (chance(0.05)) sim.economy.record(dollars(40_000), 'Gift', 'income');
    if (d % 3 === 0) sim.dispatch('debugAddBeats', { count: 1 });
    if (chance(0.1)) {
      sim.city.moveTo('apartment', 'door');
      sim.dispatch('makePack', { kind: chance(0.5) ? 'drums' : 'samples', beatIds: sim.packs.beats('drums').slice(0, PACKS.minBeats).map((x) => x.id), title: `Pack ${d}` });
    }
    const friend = pick(dice, sim.industry.artists());
    const slot = sim.sessions.slots(friend)[0];
    if (chance(0.2) && slot !== undefined) sim.sessions.book(friend, slot);

    const end = now(sim) + 1440;
    while (now(sim) < end) {
      const site = sim.property.site();
      if (site && !sim.activity.isBusy() && chance(0.8)) {
        const yours = sim.state.business.bookings.find((x) => x.status === 'waiting');
        const guest = sim.state.relations.bookings.find((x) => x.place === 'own' && now(sim) >= x.at - 30);
        if (yours || guest) sim.city.moveTo(site.id, 'door');
        if (yours && sim.dispatch('runBooking', { bookingId: yours.id }).ok) ran += 1;
        else if (guest && sim.sessions.beats().length > 0 && sim.dispatch('startSession', { beatId: sim.sessions.beats()[0]!.id, room: 'own' }).ok) {
          while (sim.sessions.moment()) sim.dispatch('playMoment', { optionId: sim.sessions.moment()!.options[0]!.id });
          sim.dispatch('settleSplit', { ask: 'accept' });
          own += 1;
        }
      }
      skip(sim, 30);
      const rooms = sim.state.business.bookings.filter((x) => x.status !== 'booked').map((x) => x.room);
      expect(new Set(rooms).size).toBe(rooms.length);
    }
    if (!sim.state.business.lease) expect(sim.state.business.bookings).toHaveLength(0);
    for (const x of sim.state.business.bookings) if (x.workerId !== null) expect(sim.bookings.worker(x.workerId)).toBeDefined();
    if (d % 25 === 24) {
      check(sim.state);
      sim = new Simulation(JSON.parse(JSON.stringify(sim.state)));
    }
  }
  expect(sim.state.business.done).toBeGreaterThan(100);
  expect(ran).toBeGreaterThan(5);
  expect(own).toBeGreaterThan(2);
  expect(sim.state.packs.packs.length).toBeGreaterThan(3);
  expect(Number.isInteger(sim.state.player.cash)).toBe(true);
  expect(sim.state.finance.debts.filter((x) => x.kind === 'mortgage').length).toBeLessThanOrEqual(1);
});

it.each([5, 6])('400 busy days running a label hold together (seed %i)', { timeout: 60_000 }, (seed) => {
  let sim = newSim(seed, 4);
  const dice = createRng(300 + seed);
  const chance = (p: number) => nextFloat(dice) < p;
  sim.dispatch('debugStudio', { site: 'brickhouse' });
  sim.economy.record(dollars(60_000), 'Gift', 'income');
  expect(sim.dispatch('foundLabel', { name: 'Soak Records', money: dollars(10_000) }).ok).toBe(true);
  let met = 0;
  let planned = 0;
  let answered = 0;

  for (let d = 0; d < 400; d++) {
    const l = sim.state.label;
    if (chance(0.05)) sim.economy.record(dollars(20_000), 'Gift', 'income');
    if (chance(0.05)) sim.dispatch('moveLabelMoney', { amount: Math.round((nextFloat(dice) - 0.4) * dollars(8000)) });
    if (chance(0.01)) sim.dispatch('moveLabelMoney', { amount: -l.cash }); // it runs dry
    if (chance(0.004)) sim.dispatch('leaveSite', {});
    if (!sim.state.business.lease) sim.dispatch('debugStudio', { site: pick(dice, SITE_IDS) });
    if (chance(0.3)) {
      const able = sim.scouting.prospects().filter((x) => x.chance !== 'no');
      if (able.length > 0) {
        const p = pick(dice, able).person;
        if (chance(0.3)) sim.dispatch('orderReport', { personId: p.id });
        const at = sim.scouting.slots(p)[0];
        if (at !== undefined) sim.dispatch('inviteArtist', { personId: p.id, at });
      }
    }
    for (const { contract, person } of sim.label.roster()) {
      if (contract.issue && chance(0.5)) {
        const { answers } = ISSUES[contract.issue.kind];
        if (sim.dispatch('answerIssue', { contractId: contract.id, answer: pick(dice, answers).id }).ok) answered += 1;
      }
      // Renewals, and now and then a session.
      const at = sim.scouting.slots(person)[0];
      if (contract.endNotice && at !== undefined) sim.dispatch('inviteArtist', { personId: person.id, at });
      const slot = sim.sessions.slots(person)[0];
      if (chance(0.03) && slot !== undefined) sim.sessions.book(person, slot);
    }
    for (const s of sim.label.vault()) {
      if (chance(0.02)) sim.dispatch('scrapLabelSong', { songId: s.id });
      else if (chance(0.1)) {
        const split = Object.fromEntries(CHANNEL_IDS.map((c) => [c, Math.floor(nextFloat(dice) * 4)])) as Record<(typeof CHANNEL_IDS)[number], number>;
        if (sim.dispatch('planLabelRelease', { songId: s.id, day: pick(dice, sim.label.fridays()), budget: pick(dice, CAMPAIGN.budgets.slice(0, 5)), split }).ok) planned += 1;
      }
    }
    if (chance(0.1) && l.applicants.length > 0) sim.dispatch('hireForLabel', { workerId: pick(dice, l.applicants).id });
    if (chance(0.01) && l.staff.length > 0) sim.dispatch('fireFromLabel', { workerId: pick(dice, l.staff).id });
    if (d % 10 === 0) sim.dispatch('debugAddBeats', { count: 1 });

    const end = now(sim) + 1440;
    while (now(sim) < end) {
      const guest = sim.state.relations.bookings.find((x) => x.place === 'own' && now(sim) >= x.at - 30);
      if (guest && !sim.activity.isBusy() && sim.state.business.lease) {
        sim.city.moveTo(sim.property.site()!.id, 'door');
        if (guest.meeting && sim.dispatch('startMeeting', {}).ok) {
          met += 1;
          for (let i = 0; i < 6 && sim.state.label.meeting; i++) {
            const m = sim.state.label.meeting;
            if (!m.offer) sim.dispatch('offerDeal', { kind: pick(dice, LABEL_DEAL_IDS.filter((k) => !m.refused.includes(k))) });
            else if (!m.pushed && chance(0.5)) sim.dispatch('pushDeal', { what: chance(0.5) ? 'advance' : 'share' });
            else if (!sim.dispatch('signDeal', {}).ok) break;
          }
          if (sim.state.label.meeting) sim.dispatch('leaveMeeting', {});
        } else if (!guest.meeting && sim.sessions.beats().length > 0 && sim.dispatch('startSession', { beatId: sim.sessions.beats()[0]!.id, room: 'own' }).ok) {
          while (sim.sessions.moment()) sim.dispatch('playMoment', { optionId: sim.sessions.moment()!.options[0]!.id });
          sim.dispatch('settleSplit', { ask: 'accept' });
        }
      }
      skip(sim, 60);
    }
    expect(Number.isInteger(sim.state.label.cash)).toBe(true);
    expect(sim.state.label.cash).toBeGreaterThanOrEqual(0);
    expect(sim.label.roster().length).toBeLessThanOrEqual(8);
    if (d % 25 === 24) {
      check(sim.state);
      sim = new Simulation(JSON.parse(JSON.stringify(sim.state)));
    }
  }
  expect(met).toBeGreaterThan(5);
  expect(planned).toBeGreaterThan(5);
  expect(answered).toBeGreaterThan(2);
  expect(sim.label.released().length).toBeGreaterThan(5);
  expect(Number.isInteger(sim.state.player.cash)).toBe(true);
});

it.each([7, 8])('300 days of running a whole group badly and well hold together (seed %i)', { timeout: 60_000 }, (seed) => {
  let sim = newSim(seed, 8);
  const dice = createRng(500 + seed);
  const chance = (p: number) => nextFloat(dice) < p;
  sim.dispatch('debugLabel', {});
  const seen = { shows: 0, festivals: 0, won: 0, clients: 0, jobs: 0, directors: 0, office: 0 };

  for (let d = 0; d < 300; d++) {
    const e = () => sim.state.empire;
    if (chance(0.1)) sim.economy.record(dollars(60_000), 'Gift', 'income');
    if (!sim.empire.hasOffice()) {
      sim.city.moveTo('downtown', 'busStop');
      if (sim.dispatch('openGroup', { name: `Group ${d}`, money: sim.empire.active() ? 0 : GROUP.startMoney[1]! }).ok) seen.office += 1;
    }
    if (chance(0.01)) sim.dispatch('closeOffice', {});
    if (sim.empire.active() && chance(0.15)) sim.dispatch('moveGroupMoney', { amount: chance(0.75) ? dollars(20_000) : -Math.floor(e().cash / 200) * 100 });
    if (chance(0.02)) e().cash = Math.min(e().cash, 0); // a very bad day
    if (chance(0.2)) sim.dispatch('startCompany', { company: pick(dice, COMPANY_IDS) });
    if (chance(0.15) && e().applicants.length > 0 && sim.dispatch('hireDirector', { directorId: pick(dice, e().applicants).id }).ok) seen.directors += 1;
    if (chance(0.03) && e().directors.length > 0) sim.dispatch('fireDirector', { directorId: pick(dice, e().directors).id });
    if (chance(0.1)) sim.dispatch('setDirectorRule', { role: pick(dice, DIRECTOR_IDS), rule: pick(dice, ['safe', 'normal', 'bold'] as const) });

    for (const a of [...e().applications]) if (chance(0.4)) sim.dispatch('offerDistro', { applicationId: a.id, cut: pick(dice, DISTRO_CUTS), advance: pick(dice, ['none', 'small', 'big'] as const) });
    if (chance(0.02) && e().clients.length > 0) sim.dispatch('dropClient', { clientId: pick(dice, e().clients).id });
    if (chance(0.05)) sim.dispatch('upgradePipes', {});
    seen.clients = Math.max(seen.clients, e().clients.length);
    for (const b of [...e().briefs]) {
      const options = sim.publishing.options(b);
      if (options.length > 0 && chance(0.5)) sim.dispatch('pitchBrief', { briefId: b.id, ref: pick(dice, options.slice(0, 4)).work.ref });
    }
    if (chance(0.3)) {
      const p = pick(dice, sim.industry.artists());
      Object.assign(sim.relations.contact(p.id), { known: true, bond: 70 });
      sim.dispatch('askToManage', { personId: p.id, cut: pick(dice, MGMT.cuts) });
    }
    if (chance(0.01) && e().managed.length > 0) sim.dispatch('dropManaged', { managedId: pick(dice, e().managed).id });
    for (const m of [...e().managed]) for (const j of [...m.jobs]) if (chance(0.5) && sim.dispatch('answerJob', { managedId: m.id, jobId: j.id, answer: pick(dice, ['yes', 'yes', 'no', 'push'] as const) }).ok) seen.jobs += 1;
    const star = sim.mgmt.merchFor()[0];
    const item = pick(dice, MERCH_IDS);
    if (star && chance(0.1)) sim.dispatch('orderMerch', { personId: star.id, item, size: pick(dice, MERCH_RULES.sizes), price: pick(dice, MERCH[item].prices) });

    sim.city.moveTo('strip', 'busStop');
    if (!sim.club.site() || chance(0.02)) sim.dispatch('takeClub', { site: pick(dice, CLUB_IDS), how: pick(dice, ['rent', 'rent', 'buy'] as const) });
    if (chance(0.01)) sim.dispatch('leaveClub', {});
    if (chance(0.05)) sim.dispatch('buyRig', { slot: pick(dice, RIG_SLOTS) });
    for (const festival of [false, true]) {
      const dates = sim.club.dates(festival);
      if (!sim.club.site() || dates.length === 0 || chance(0.7) || (festival && sim.club.festivalBlocker())) continue;
      const day = pick(dice, dates);
      const able = sim.club.acts(festival, day).filter((a) => !a.no).slice(festival ? -30 : 0);
      if (festival) sim.empire.book(dollars(150_000), 'Sponsor', 'club');
      const from = Math.floor(nextFloat(dice) * Math.max(1, able.length - FESTIVAL.acts));
      const acts = able.slice(from, from + (festival ? FESTIVAL.acts : 1)).map((a) => a.person.id);
      sim.dispatch(festival ? 'planFestival' : 'planShow', { day, acts, ticket: pick(dice, TICKETS.slice(0, 6)), promo: pick(dice, festival ? FESTIVAL.promos.slice(0, 1) : CLUB.promos.slice(0, 4)), stage: 0 });
    }
    if (chance(0.02) && e().club.shows.length > 0) sim.dispatch('cancelShow', { showId: pick(dice, e().club.shows).id });
    if (chance(0.12)) e().club.soldOut += 1;

    const show = sim.club.tonight();
    if (show && (show.festival || chance(0.7))) {
      skip(sim, 20 * 60);
      if (sim.club.site()) sim.city.moveTo(show.festival ? 'strip' : sim.club.site()!.id, show.festival ? 'busStop' : 'door');
      if (sim.dispatch('startNight', {}).ok) {
        for (let i = 0; sim.club.moment() && i < 40; i++) {
          sim.dispatch('playNight', { optionId: pick(dice, sim.club.moment()!.options).id });
          if (i === 1) sim = new Simulation(JSON.parse(JSON.stringify(sim.state))); // leave in the middle of the show
        }
        expect(sim.dispatch('endNight', {}).ok).toBe(true);
        seen.shows += 1;
        if (show.festival) seen.festivals += 1;
      }
    }
    skip(sim, (1440 - (now(sim) % 1440)) % 1440 || (show ? 0 : 1440));

    expect(Number.isInteger(e().cash)).toBe(true);
    const reports = e().club.reports.map((r) => r.guests <= r.capacity && r.guests >= 0);
    expect(reports.every(Boolean)).toBe(true);
    if (d % 25 === 24) {
      check(sim.state);
      sim = new Simulation(JSON.parse(JSON.stringify(sim.state)));
    }
  }
  const e = sim.state.empire;
  seen.won = e.placements.filter((p) => p.won).length;
  for (const [what, n] of Object.entries(seen)) expect(n, what).toBeGreaterThan(what === 'festivals' ? 0 : 1);
  for (const v of [...e.clients.map((c) => c.mood), ...e.managed.map((m) => m.tired), e.club.buzz]) {
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(100);
  }
  expect(e.clients.every((c) => c.owed >= 0)).toBe(true);
  expect(JSON.stringify(sim.state).length).toBeLessThan(1_500_000);
});
