import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/sim/Simulation';
import { MINUTES_PER_DAY, MINUTES_PER_HOUR, toCalendar } from '../src/sim/core/time';
import { PLAYER_ID, type Person } from '../src/sim/industry';
import type { Collab } from '../src/sim/relations';
import { momentById } from '../src/sim/systems/SessionSystem';
import { BOND, TASTE } from '../src/content/relations';
import { DISTRO, ROOMS, SESSION, SIT_IN, SPLIT, STAGES, type RoomId } from '../src/content/sessions';
import { artist, friend, newSim, nextDay, now, rig, skip, today, unrig } from './helpers/people';

/** A planned session that starts in two and a half hours, at your place or Midtown Sound. */
function planned(sim: Simulation, over: Partial<Person> = {}) {
  const { p, c } = friend(sim, 50, over);
  const at = now(sim) + 150;
  rig(sim, 'bad'); // a "bad" roll here means they do show up
  expect(sim.sessions.book(p, at)).toBeNull();
  unrig(sim);
  return { p, c, at };
}

/** Plays the whole session, always picking what they like most (or least). */
function playAll(sim: Simulation, p: Person, well = true) {
  while (sim.sessions.moment()) {
    const options = [...sim.sessions.moment()!.options].sort((a, b) => TASTE[p.trait][b.tone] - TASTE[p.trait][a.tone]);
    expect(sim.dispatch('playMoment', { optionId: (well ? options[0]! : options.at(-1)!).id }).ok).toBe(true);
  }
}

/** A finished song with an artist. */
function song(sim: Simulation, over: Partial<Person> = {}): { p: Person; c: Collab } {
  const { p } = planned(sim, over);
  const place = sim.sessions.placeFor(p);
  skip(sim, 140);
  sim.city.moveTo(place === 'home' ? 'apartment' : 'studio', 'door');
  expect(sim.dispatch('startSession', { beatId: sim.sessions.beats()[0]!.id, room: place === 'home' ? 'home' : 'roomB' })).toEqual({ ok: true });
  playAll(sim, p);
  expect(sim.dispatch('settleSplit', { ask: 'accept' }).ok).toBe(true);
  return { p, c: sim.state.relations.collabs.at(-1)! };
}

const plan = (sim: Simulation, c: Collab, over: Partial<{ day: number; promo: number; featId: number | null }> = {}) =>
  sim.dispatch('scheduleRelease', { collabId: c.id, day: sim.releases.fridays()[1]!, promo: 0, featId: null, ...over });

describe('planning a session', () => {
  it('small artists come to you, big or signed ones want Midtown Sound', () => {
    const sim = newSim();
    const p = artist(sim, { fame: SESSION.homeMaxFame });
    expect(sim.sessions.placeFor(p)).toBe('home');
    expect(sim.sessions.placeFor({ ...p, fame: SESSION.homeMaxFame + 1 })).toBe('studio');
    expect(sim.sessions.placeFor({ ...p, label: 'crownline' })).toBe('studio');
  });

  it('asking in a DM leads to times, and picking one books it', () => {
    const sim = newSim();
    const { p, c } = friend(sim, 60);
    rig(sim, 'good');
    expect(sim.dispatch('sendDm', { personId: p.id, topic: 'work', tone: sim.relations.lines(p.id, 'work')[0]!.choice as 'real' }).ok).toBe(true);
    for (let i = 0; i < 60 && !c.ask; i++) skip(sim, 1);
    unrig(sim);
    const answers = sim.relations.answers(p.id);
    expect(answers.filter((a) => a.choice.startsWith('slot:')).length).toBeGreaterThanOrEqual(2);
    expect(answers.at(-1)!.choice).toBe('later');
    expect(sim.dispatch('answerDm', { personId: p.id, choice: answers[0]!.choice }).ok).toBe(true);
    expect(sim.sessions.booking(p.id)?.at).toBe(Number(answers[0]!.choice.slice(5)));
    expect(sim.relations.topics(p.id).find((t) => t.id === 'work')?.blocked ?? 'waiting for an answer').toBeTruthy();
  });

  it('needs a bond, a free slot and some time since the last one', () => {
    const sim = newSim();
    const { p, c } = friend(sim, SESSION.minBond - 1);
    expect(sim.sessions.askBlocker(p)).toBeTruthy();
    c.bond = SESSION.minBond;
    expect(sim.sessions.askBlocker(p)).toBeNull();
    for (let i = 0; i < SESSION.maxBooked; i++) sim.sessions.book(friend(sim, 50).p, now(sim) + (i + 1) * MINUTES_PER_DAY);
    expect(sim.sessions.askBlocker(p)).toBeTruthy();
  });

  it('times never overlap, not even with a session you plan in the meantime', () => {
    const sim = newSim();
    const a = friend(sim, 50);
    const b = friend(sim, 50);
    const slots = sim.sessions.slots(b.p);
    expect(slots.length).toBeGreaterThanOrEqual(2);
    b.c.ask = { id: 'when', until: now(sim) + MINUTES_PER_DAY, slots };
    expect(sim.sessions.book(a.p, slots[0]!)).toBeNull();
    expect(sim.sessions.book(b.p, slots[0]! + 60)).toBeTruthy();
    expect(sim.sessions.slots(b.p)).not.toContain(slots[0]);
    expect(sim.relations.answers(b.p.id).map((x) => x.choice)).not.toContain(`slot:${slots[0]}`);
    // Trying it anyway doesn't use up the question.
    expect(sim.dispatch('answerDm', { personId: b.p.id, choice: `slot:${slots[0]}` }).ok).toBe(false);
    expect(b.c.ask?.id).toBe('when');
    expect(b.c.chat).toHaveLength(0);
    expect(sim.dispatch('answerDm', { personId: b.p.id, choice: sim.relations.answers(b.p.id)[0]!.choice }).ok).toBe(true);
    expect(sim.state.relations.bookings).toHaveLength(2);
  });

  it('they remind you, and mind a lot if you never show up', () => {
    const sim = newSim();
    const { c, p, at } = planned(sim, { trait: 'humble' });
    const said = c.chat.length;
    skip(sim, at - SESSION.remindBefore - now(sim));
    expect(c.chat.length).toBe(said + 1);
    sim.city.moveTo('eastside', 'home');
    const bond = c.bond;
    rig(sim, 'bad'); // no beef on top of it
    skip(sim, SESSION.remindBefore + SESSION.late);
    expect(sim.state.relations.bookings).toHaveLength(0);
    expect(c.bond).toBe(bond + BOND.youNoShow);
    expect(sim.dispatch('startSession', { beatId: 1, room: 'home' }).ok).toBe(false);
    expect(sim.relations.level(p.id)).not.toBe('beef');
  });

  it('cancelling early is better than cancelling late', () => {
    const drop = (hours: number) => {
      const sim = newSim();
      const { p, c } = friend(sim, 50);
      sim.sessions.book(p, now(sim) + hours * MINUTES_PER_HOUR);
      expect(sim.dispatch('cancelSession', { bookingId: sim.sessions.booking(p.id)!.id }).ok).toBe(true);
      return c.bond;
    };
    expect(drop(30)).toBe(50 + BOND.cancel);
    expect(drop(2)).toBe(50 + BOND.lateCancel);
  });

  it('some people never turn up, and you choose what to say', () => {
    for (const choice of ['flakedOk', 'flakedMad', 'flakedLeave']) {
      const sim = newSim();
      sim.state.relations.sessions = 1; // your first one always happens
      const { p, c } = friend(sim, 50, { trait: 'mysterious' });
      rig(sim, 'good');
      sim.sessions.book(p, now(sim) + 150);
      unrig(sim);
      skip(sim, 150 + 26);
      expect(sim.sessions.here()).toBeNull();
      expect(c.ask?.id).toBe('flaked');
      expect(sim.state.relations.bookings).toHaveLength(0);
      expect(sim.dispatch('answerDm', { personId: p.id, choice }).ok).toBe(true);
      skip(sim, 20);
      expect(c.ask?.id).toBe(choice === 'flakedOk' ? 'when' : undefined);
    }
    const sim = newSim();
    rig(sim, 'good');
    sim.sessions.book(friend(sim, 50, { trait: 'mysterious' }).p, now(sim) + 150);
    expect(sim.state.relations.bookings[0]!.flakes).toBe(false);
  });
});

describe('in the room', () => {
  it('runs from the beat to the split at home, for free', () => {
    const sim = newSim();
    const { p, c } = planned(sim);
    expect(sim.sessions.guest()).toBeNull();
    skip(sim, 125);
    expect(sim.sessions.guest()?.id).toBe(p.id);
    expect(sim.actions.list('guest').map((a) => a.id)).toEqual(['start', 'cancel']);
    const beat = sim.sessions.beats()[0]!;
    const cash = sim.state.player.cash;
    const bond = c.bond;
    expect(sim.dispatch('startSession', { beatId: beat.id, room: 'roomA' }).ok).toBe(false);
    expect(sim.dispatch('startSession', { beatId: 999, room: 'home' }).ok).toBe(false);
    expect(sim.dispatch('startSession', { beatId: beat.id, room: 'home' })).toEqual({ ok: true });
    expect(sim.state.player.cash).toBe(cash);
    expect(sim.state.activity?.kind).toBe('session');
    expect(sim.dispatch('startSleep', { plan: { kind: 'for', minutes: 60 } }).ok).toBe(false);
    const start = now(sim);
    const vocal = sim.state.player.skills.vocalEngineering;
    playAll(sim, p);
    const live = sim.state.relations.live!;
    expect(now(sim) - start).toBe(SESSION.hours * 60);
    expect(live.results).toHaveLength(3);
    expect(live.song!.quality).toBeGreaterThanOrEqual(10);
    expect(live.song!.quality).toBeLessThanOrEqual(99);
    expect(live.song!.title).not.toBe('');
    expect(live.song!.offer).toEqual({ share: SPLIT.share(20), advance: 0 });
    expect(sim.state.player.skills.vocalEngineering).toBeGreaterThan(vocal);
    expect(sim.dispatch('settleSplit', { ask: 'accept' }).ok).toBe(true);
    expect([sim.state.activity, sim.state.relations.live, sim.state.relations.sessions]).toEqual([null, null, 1]);
    expect(c.bond).toBeGreaterThan(bond);
    // The beat is spoken for.
    expect(sim.beathub.listing(beat.id)?.status).toBe('unlisted');
    expect(sim.dispatch('listBeat', { beatId: beat.id }).ok).toBe(false);
    expect(sim.sessions.beats().some((b) => b.id === beat.id)).toBe(false);
    expect(sim.sessions.askBlocker(p)).toBeTruthy(); // not again next week
  });

  it('costs money at Midtown Sound, and the room is worth it', () => {
    const quality = (room: RoomId) => {
      const sim = newSim(4);
      const { p } = planned(sim, { fame: 45 });
      skip(sim, 140);
      sim.city.moveTo('studio', 'door');
      const cash = sim.state.player.cash;
      sim.state.relations.rng = { seed: 1, state: 77 };
      expect(sim.dispatch('startSession', { beatId: sim.sessions.beats()[0]!.id, room })).toEqual({ ok: true });
      expect(cash - sim.state.player.cash).toBe(ROOMS[room].hourly * SESSION.hours);
      expect(sim.state.relations.live!.moments).toHaveLength(4);
      playAll(sim, p);
      return sim.state.relations.live!.song!.quality;
    };
    expect(quality('roomA')).toBe(quality('roomB') + ROOMS.roomA.quality - ROOMS.roomB.quality);
    const broke = newSim();
    planned(broke, { fame: 45 });
    skip(broke, 140);
    broke.city.moveTo('studio', 'door');
    broke.economy.record(-broke.state.player.cash, 'Gone', 'other');
    expect(broke.dispatch('startSession', { beatId: 1, room: 'roomB' }).ok).toBe(false);
  });

  it('needs energy, a free beat and the right place', () => {
    const sim = newSim(1, 1);
    planned(sim);
    skip(sim, 140);
    sim.state.needs.energy = SESSION.minEnergy - 1;
    expect(sim.sessions.startBlocker()).toMatch(/tired/);
    sim.state.needs.energy = 80;
    expect(sim.sessions.startBlocker()).toBeNull();
    sim.city.moveTo('studio', 'door');
    expect(sim.sessions.startBlocker()).toMatch(/waiting/);
    sim.city.moveTo('apartment', 'door');
    sim.beathub.listing(1)!.status = 'soldExclusive';
    expect(sim.sessions.startBlocker()).toMatch(/beat/);
  });

  it('what you say decides how it goes', () => {
    const points = (well: boolean) => {
      const sim = newSim();
      const { p } = planned(sim, { trait: 'hothead' });
      skip(sim, 140);
      sim.dispatch('startSession', { beatId: 1, room: 'home' });
      playAll(sim, p, well);
      return sim.state.relations.live!.points;
    };
    expect(points(true)).toBeGreaterThan(points(false));
  });

  it('every moment reads well for everyone who can get it', () => {
    for (const s of STAGES) {
      for (const m of s.moments) {
        expect(momentById(m.id)).toBe(m);
        expect(m.options.length).toBeGreaterThanOrEqual(3);
        expect(m.options.length).toBeLessThanOrEqual(4);
        for (const text of [m.text, ...m.options.flatMap((o) => [o.text, o.good, o.bad])]) {
          expect(text.length).toBeGreaterThan(0);
          expect(text.replaceAll('{artist}', 'Nova')).not.toMatch(/[{}]/);
        }
        // Someone in the room likes at least one way of handling it.
        for (const t of m.traits ?? (['humble', 'flashy', 'hothead', 'joker', 'workaholic', 'mysterious'] as const)) expect(m.options.some((o) => TASTE[t][o.tone] >= 1), `${m.id} ${t}`).toBe(true);
      }
      expect(s.moments.some((m) => !m.traits)).toBe(true);
    }
  });

  it('survives saving in the middle', () => {
    const sim = newSim();
    const { p } = planned(sim);
    skip(sim, 140);
    sim.dispatch('startSession', { beatId: 1, room: 'home' });
    sim.dispatch('playMoment', { optionId: sim.sessions.moment()!.options[0]!.id });
    const copy = new Simulation(JSON.parse(JSON.stringify(sim.state)));
    playAll(sim, p);
    playAll(copy, copy.industry.person(p.id)!);
    expect(copy.state.relations.live).toEqual(sim.state.relations.live);
  });
});

describe('the split', () => {
  const atSplit = (over: Partial<Person> = {}) => {
    const sim = newSim();
    const { p, c } = planned(sim, over);
    skip(sim, 140);
    sim.city.moveTo(sim.sessions.placeFor(p) === 'home' ? 'apartment' : 'studio', 'door');
    sim.dispatch('startSession', { beatId: 1, room: sim.sessions.placeFor(p) === 'home' ? 'home' : 'roomB' });
    playAll(sim, p);
    return { sim, p, c, song: sim.state.relations.live!.song! };
  };

  it('smaller artists give you more', () => {
    expect(SPLIT.share(5)).toBe(0.5);
    expect(SPLIT.share(40)).toBe(0.3);
    expect(SPLIT.share(90)).toBe(0.03);
    for (let f = 0; f < 95; f++) expect(SPLIT.share(f + 1)).toBeLessThanOrEqual(SPLIT.share(f));
    // Asking for less never leaves you with nothing.
    for (let f = 0; f < 95; f++) expect(SPLIT.share(f) - SPLIT.step(SPLIT.share(f))).toBeGreaterThan(0.005);
  });

  it('you can push for more once: it works or it stings', () => {
    const { sim, song: s } = atSplit();
    const first = s.offer.share;
    rig(sim, 'good');
    sim.dispatch('settleSplit', { ask: 'more' });
    expect([s.answered, s.offer.share]).toEqual(['more', Math.round((first + SPLIT.step(first)) * 100) / 100]);
    expect(sim.dispatch('settleSplit', { ask: 'more' }).ok).toBe(false);

    const no = atSplit();
    const { bond } = no.c;
    rig(no.sim, 'bad');
    no.sim.dispatch('settleSplit', { ask: 'more' });
    expect([no.song.answered, no.song.offer.share, no.c.bond]).toEqual(['refused', first, bond + SPLIT.more.badBond]);
    expect(no.sim.dispatch('settleSplit', { ask: 'accept' }).ok).toBe(true);
    expect(no.sim.state.relations.collabs[0]!.share).toBe(first);
  });

  it('giving some away is good for the friendship', () => {
    const { sim, c, song: s } = atSplit();
    const { bond } = c;
    const first = s.offer.share;
    sim.dispatch('settleSplit', { ask: 'less' });
    expect(s.offer.share).toBeCloseTo(first - SPLIT.step(first));
    expect(c.bond).toBe(bond + SPLIT.less.bond);
  });

  it('signed artists: the label pays up front, keeps the rest and picks the date', () => {
    const { sim, song: s } = atSplit({ fame: 60, label: 'crownline' });
    expect(s.offer).toEqual({ share: SPLIT.signedShare(60), advance: SPLIT.advance(60) });
    const cash = sim.state.player.cash;
    rig(sim, 'good');
    sim.dispatch('settleSplit', { ask: 'more' });
    expect(s.offer.advance).toBeGreaterThan(SPLIT.advance(60));
    expect(Number.isInteger(s.offer.advance)).toBe(true);
    unrig(sim);
    sim.dispatch('settleSplit', { ask: 'accept' });
    expect(sim.state.player.cash - cash).toBe(s.offer.advance);
    const c = sim.state.relations.collabs[0]!;
    expect(c).toMatchObject({ label: 'crownline', status: 'scheduled' });
    expect(toCalendar((c.day! - 1) * MINUTES_PER_DAY).weekday).toBe('Fri');
    expect(sim.releases.ready()).toHaveLength(0);
    expect(plan(sim, c).ok).toBe(false);
    nextDay(sim, c.day! - today(sim));
    expect(c.status).toBe('out');
    expect(sim.catalog.songs()[0]).toMatchObject({ tier: 'collab', royalty: s.offer.share });
  });
});

describe('releasing it yourself', () => {
  it('needs distribution, comes out that Friday and pays your share', () => {
    const sim = newSim();
    const { p, c } = song(sim);
    expect(sim.releases.ready()).toEqual([c]);
    expect(plan(sim, c).ok).toBe(false);
    const cash = sim.state.player.cash;
    expect(sim.dispatch('joinDistro', {}).ok).toBe(true);
    expect(sim.dispatch('joinDistro', {}).ok).toBe(false);
    expect(cash - sim.state.player.cash).toBe(DISTRO.yearly);
    for (const d of sim.releases.fridays()) {
      expect(toCalendar((d - 1) * MINUTES_PER_DAY).weekday).toBe('Fri');
      expect(d - today(sim)).toBeGreaterThanOrEqual(DISTRO.minDays);
    }
    expect(plan(sim, c, { day: sim.releases.fridays()[0]! + 1 }).ok).toBe(false);
    expect(plan(sim, c, { promo: 1 }).ok).toBe(true);
    expect(cash - sim.state.player.cash).toBe(DISTRO.yearly + DISTRO.promos[1].price);
    expect(plan(sim, c).ok).toBe(false);
    nextDay(sim, c.day! - today(sim) - 1);
    expect(c.status).toBe('scheduled');
    nextDay(sim);
    expect(c.status).toBe('out');
    const placement = sim.catalog.songs()[0]!;
    const out = sim.industry.song(placement.songId!)!;
    expect(out).toMatchObject({ title: c.title, quality: c.quality, artistId: p.id, producerId: PLAYER_ID, day: c.day });
    expect(placement).toMatchObject({ tier: 'collab', royalty: c.share, credit: 'ok', title: c.title });
    nextDay(sim, 5);
    expect(placement.streams).toBeGreaterThan(0);
    expect(placement.earned).toBeCloseTo(placement.made * c.share, 5);
    expect(sim.releases.waiting()).toHaveLength(0);
  });

  it('time, promo and a bigger friend all help the first week', () => {
    const sim = newSim();
    const { c } = song(sim);
    const [soon, , later] = sim.releases.fridays();
    const guess = (o: object) => sim.releases.forecast(c, { day: soon!, promo: 0, featId: null, ...o })[1];
    const feat = friend(sim, BOND.friend, { fame: 34 }).p;
    if (soon! - today(sim) < DISTRO.pitchDays) expect(guess({ day: later })).toBeGreaterThan(guess({}));
    expect(guess({ promo: 3 })).toBeGreaterThan(guess({ promo: 1 }));
    expect(sim.releases.features(c).map((x) => x.id)).toContain(feat.id);
    expect(guess({ featId: feat.id })).toBeGreaterThan(guess({}));
  });

  it('a feature takes a cut, and their name is on it', () => {
    const sim = newSim();
    const { c } = song(sim);
    const { p: feat } = friend(sim, BOND.friend, { fame: 30 });
    const stranger = artist(sim);
    sim.dispatch('joinDistro', {});
    expect(plan(sim, c, { featId: stranger.id }).ok).toBe(false);
    const share = c.share;
    expect(plan(sim, c, { featId: feat.id }).ok).toBe(true);
    expect(c.share).toBeCloseTo(share * (1 - DISTRO.featShare), 2);
    nextDay(sim, c.day! - today(sim));
    expect(sim.industry.song(sim.catalog.songs()[0]!.songId!)!.featId).toBe(feat.id);
  });

  it('wait too long and they ask, then put it out themselves for half your share', () => {
    const sim = newSim();
    const { p, c } = song(sim);
    const share = c.share;
    nextDay(sim, DISTRO.impatientDays);
    expect(c.reminded).toBe(true);
    expect(sim.relations.find(p.id)!.chat.some((l) => l.text.includes(c.title))).toBe(true);
    while (c.status === 'ready') nextDay(sim);
    expect(c.day!).toBeGreaterThan(today(sim)); // never earlier than the songs that came out this morning
    expect(toCalendar((c.day! - 1) * MINUTES_PER_DAY).weekday).toBe('Fri');
    nextDay(sim, c.day! - today(sim));
    expect(c.status).toBe('out');
    expect(c.share).toBeCloseTo(share / 2, 3);
    expect(sim.catalog.songs().find((x) => x.tier === 'collab')!.royalty).toBe(c.share);
  });

  it('renews every year, and stops when you can\'t pay', () => {
    const sim = newSim();
    sim.dispatch('joinDistro', {});
    const { relations } = sim.state;
    relations.distroUntil = now(sim) + 60;
    nextDay(sim);
    expect(relations.distroUntil).toBeGreaterThan(now(sim) + 360 * MINUTES_PER_DAY);
    relations.distroUntil = now(sim) + 60;
    sim.economy.record(-sim.state.player.cash, 'Gone', 'other');
    nextDay(sim);
    expect(sim.releases.active()).toBe(false);
    expect(sim.state.inbox.messages.some((m) => m.subject === 'Your distribution has ended')).toBe(true);
  });
});

it('sitting in at the studio teaches vocal engineering', () => {
  const sim = newSim();
  sim.city.moveTo('studio', 'door');
  const { cash } = sim.state.player;
  const before = sim.state.player.skills.vocalEngineering;
  expect(sim.dispatch('performAction', { objectId: 'studioDesk', actionId: 'watch' }).ok).toBe(true);
  expect(cash - sim.state.player.cash).toBe(SIT_IN.price);
  expect(sim.state.player.skills.vocalEngineering).toBeGreaterThan(before);
});

it('names far above yours only work with you once you are close', () => {
  const sim = newSim();
  const { p, c } = friend(sim, 50, { fame: 80, label: 'crownline' });
  const yes = (bond: number) => {
    let n = 0;
    for (let i = 0; i < 60; i++) {
      Object.assign(c, { bond, ask: null, coming: null, wait: {}, turnedDown: 0 });
      sim.dispatch('sendDm', { personId: p.id, topic: 'work', tone: sim.relations.lines(p.id, 'work')[0]!.choice as 'real' });
      if (c.coming!.ask) n += 1;
    }
    return n;
  };
  expect(yes(50)).toBeLessThan(8);
  expect(yes(90)).toBeGreaterThan(8);
});

it('someone who keeps saying "not now" comes around', () => {
  const sim = newSim();
  const { p, c } = friend(sim, SESSION.minBond, { trait: 'joker', fame: 25 });
  let tries = 0;
  for (; tries < 20 && !c.coming?.ask; tries++) {
    Object.assign(c, { bond: SESSION.minBond, coming: null, wait: {} });
    sim.dispatch('sendDm', { personId: p.id, topic: 'work', tone: sim.relations.lines(p.id, 'work')[0]!.choice as 'real' });
  }
  expect(tries).toBeLessThanOrEqual(6);
  sim.sessions.book(p, now(sim) + MINUTES_PER_DAY);
  expect(c.turnedDown).toBe(0);
});

describe('haggling over any share', () => {
  it('always changes the deal by the step it promises, even for the smallest shares', () => {
    const sim = newSim();
    for (const share of [0.5, 0.3, 0.17, 0.06, 0.03, 0.02, 0.01]) {
      const offer = { share, advance: 0 };
      expect(sim.sessions.askFor(offer, 'more').share).toBeCloseTo(share + SPLIT.step(share), 6);
      expect(sim.sessions.askFor(offer, 'less').share).toBeCloseTo(share - SPLIT.step(share), 6);
      expect(sim.sessions.askFor(offer, 'less').share).toBeGreaterThan(0);
    }
  });
});
