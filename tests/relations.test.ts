import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/sim/Simulation';
import { STATE_VERSION } from '../src/sim/core/state';
import { MINUTES_PER_DAY, MINUTES_PER_HOUR } from '../src/sim/core/time';
import { levelOf, talkEffect, type Ask } from '../src/sim/relations';
import { BOND, DM, TASTE, TONES, standing } from '../src/content/relations';
import { ANSWERS, ASKS, TOPICS, VOICES, type AskId, type TopicId } from '../src/content/dms';
import { TRAITS } from '../src/content/industry';
import { migrate } from '../src/save/migrations';
import { artist, friend, newSim, nextDay, now, rig, skip, unrig } from './helpers/people';

const TOPIC_IDS = Object.keys(TOPICS) as TopicId[];
const ask = (sim: Simulation, id: AskId, extra: Partial<Ask> = {}): Ask => ({ id, until: now(sim) + 3 * MINUTES_PER_DAY, ...extra });
const clean = (text: string) => {
  expect(text.trim()).not.toBe('');
  expect(text).not.toMatch(/[{}]|undefined|null|""/);
};
/** Steps until their answer is in. */
const wait = (sim: Simulation, id: number) => {
  for (let i = 0; i < 300 && sim.relations.find(id)!.coming; i++) skip(sim, 1);
};

describe('what you can say', () => {
  it('fills every line for everyone, and always offers one that suits them', () => {
    const sim = newSim();
    for (const p of sim.state.industry.people) {
      for (const topic of TOPIC_IDS) {
        if (topic === 'credit') continue; // needs a song without your name: see below
        const lines = sim.relations.lines(p.id, topic);
        expect(lines.length).toBeGreaterThanOrEqual(2);
        expect(new Set(lines.map((l) => l.choice)).size).toBe(lines.length);
        expect(lines.some((l) => TASTE[p.trait][l.choice as 'real'] >= 1)).toBe(true);
        for (const l of lines) clean(l.text);
      }
    }
  });

  it('sends exactly the line you picked', () => {
    const sim = newSim();
    const p = artist(sim);
    const line = sim.relations.lines(p.id, 'hello')[1]!;
    expect(sim.dispatch('sendDm', { personId: p.id, topic: 'hello', tone: line.choice as 'real' }).ok).toBe(true);
    expect(sim.relations.find(p.id)!.chat.at(-1)).toMatchObject({ you: true, text: line.text });
  });

  it('has a filled line for every message people send, in every voice', () => {
    const sim = newSim();
    const beat = sim.state.studio.beats[0]!;
    for (const trait of TRAITS) {
      const { p, c } = friend(sim, 50, { trait });
      const count = c.chat.length;
      for (const id of Object.keys(ANSWERS) as (keyof typeof ANSWERS)[]) {
        for (let i = 0; i < 6; i++) sim.relations.tell(p, id, { other: 'Mo Lavelle', time: '15:00', place: 'your place', hit: 'Low Tide' });
      }
      expect(c.chat.length).toBeGreaterThan(count);
      for (const l of c.chat) clean(l.text);
      for (const id of Object.keys(ASKS) as AskId[]) {
        c.ask = ask(sim, id, { beatId: beat.id, slots: sim.sessions.slots(p) });
        const answers = sim.relations.answers(p.id);
        expect(answers.length, id).toBeGreaterThanOrEqual(2);
        for (const a of answers) clean(a.text);
      }
      for (const kind of Object.values(VOICES[trait])) for (const l of kind) expect(l.length).toBeGreaterThan(0);
      Object.assign(p, { label: 'crownline' }); // so the next round picks someone new
    }
  });

  it('keeps every written line inside the placeholders that exist', () => {
    const known = ['label', 'you', 'song', 'genre', 'beat', 'other', 'time', 'place', 'hit'];
    const texts: string[] = [];
    const walk = (v: unknown): void => {
      if (typeof v === 'string') texts.push(v);
      else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') Object.values(v).forEach(walk);
    };
    [TOPICS, VOICES, ANSWERS, ASKS].forEach(walk);
    expect(texts.length).toBeGreaterThan(200);
    for (const t of texts) for (const m of t.matchAll(/\{(\w+)\}/g)) expect(known).toContain(m[1]);
  });
});

describe('strangers', () => {
  it('answer less the bigger they are, more if they bought from you or met you', () => {
    const sim = newSim();
    const p = artist(sim, { fame: sim.relations.standing() });
    const small = sim.relations.replyChance(p, 'real');
    p.fame += 20;
    const bigger = sim.relations.replyChance(p, 'real');
    p.fame = 90;
    expect(small).toBeGreaterThan(0.6);
    expect(bigger).toBeLessThan(small);
    expect(sim.relations.replyChance(p, 'real')).toBeLessThan(0.1);
    p.fame = 40;
    const cold = sim.relations.replyChance(p, 'real');
    sim.relations.contact(p.id).met = true;
    expect(sim.relations.replyChance(p, 'real')).toBeGreaterThan(cold + 0.2);
  });

  it('can leave you on read, and then you have to wait', () => {
    const sim = newSim();
    const p = artist(sim, { fame: 85 });
    rig(sim, 'bad');
    expect(sim.dispatch('sendDm', { personId: p.id, topic: 'hello', tone: sim.relations.lines(p.id, 'hello')[0]!.choice as 'real' }).ok).toBe(true);
    expect(sim.relations.topics(p.id)).toEqual([]); // still waiting for an answer
    wait(sim, p.id);
    const c = sim.relations.find(p.id)!;
    expect([c.seen, c.known, c.unread, c.chat.length]).toEqual([true, false, 0, 1]);
    expect(sim.relations.topics(p.id)).toMatchObject([{ id: 'hello', blocked: expect.any(String) }]);
    nextDay(sim, DM.coolDown);
    expect(sim.relations.topics(p.id)[0]!.blocked).toBeUndefined();
  });

  it('who answer become contacts, with a mood on what you said', () => {
    const sim = newSim();
    const p = artist(sim, { trait: 'humble' });
    rig(sim, 'good');
    const loved = sim.relations.lines(p.id, 'hello').find((l) => TASTE.humble[l.choice as 'real'] >= 1)!;
    const seen: string[] = [];
    sim.events.on('dmReceived', ({ name }) => seen.push(name));
    sim.dispatch('sendDm', { personId: p.id, topic: 'hello', tone: loved.choice as 'real' });
    wait(sim, p.id);
    unrig(sim);
    const c = sim.relations.find(p.id)!;
    expect(c.known).toBe(true);
    expect(c.bond).toBeGreaterThan(BOND.start);
    expect(c.chat.at(-1)).toMatchObject({ you: false, mood: 'up' });
    expect(seen).toContain(p.name);
    expect(sim.relations.unread()).toBe(1);
    sim.dispatch('readDm', { personId: p.id });
    expect(sim.relations.unread()).toBe(0);
  });
});

describe('getting closer', () => {
  it('moves by what suits the personality, and slows down', () => {
    expect(talkEffect('humble', 'real', 20)).toBeGreaterThan(talkEffect('humble', 'chill', 20));
    expect(talkEffect('humble', 'real', 20)).toBeGreaterThan(talkEffect('humble', 'real', 70));
    expect(talkEffect('humble', 'real', 99)).toBe(1);
    expect(talkEffect('hothead', 'funny', 60)).toBe(BOND.talk[0]);
    for (const t of TRAITS) expect(TONES.filter((x) => TASTE[t][x] > 0).length).toBeGreaterThanOrEqual(2);
  });

  it('takes days to Warm and weeks to Friend with daily talk', () => {
    for (const trait of TRAITS) {
      const best = TONES.reduce((a, b) => (TASTE[trait][b] > TASTE[trait][a] ? b : a));
      let bond: number = BOND.start;
      const days = { warm: 0, friend: 0 };
      for (let d = 1; d < 90 && !days.friend; d++) {
        bond += talkEffect(trait, best, bond) + (d === 1 ? 3 : 0);
        if (bond >= BOND.warm) days.warm ||= d;
        if (bond >= BOND.friend) days.friend = d;
      }
      expect(days.warm).toBeGreaterThanOrEqual(3);
      expect(days.warm).toBeLessThanOrEqual(6);
      expect(days.friend).toBeGreaterThanOrEqual(14);
      expect(days.friend).toBeLessThanOrEqual(28);
    }
  });

  it('small talk works once a day, and a bad line costs you', () => {
    const sim = newSim();
    const { p, c } = friend(sim, 50, { trait: 'joker' });
    const bad = () => sim.relations.lines(p.id, 'chat').find((l) => l.choice === 'direct');
    for (let i = 0; i < 40 && !bad(); i++) c.lastAt += 1;
    expect(sim.dispatch('sendDm', { personId: p.id, topic: 'chat', tone: 'direct' }).ok).toBe(true);
    wait(sim, p.id);
    expect(c.bond).toBe(50 + BOND.talk[0]);
    expect(c.chat.at(-1)!.mood).toBe('down');
    expect(sim.dispatch('sendDm', { personId: p.id, topic: 'chat', tone: 'direct' }).ok).toBe(false);
  });

  it('long chats are cut short, and still bring up new lines', () => {
    const sim = newSim();
    const { p, c } = friend(sim, 50);
    const seen = new Set<string>();
    for (let d = 0; d < 60; d++) {
      c.ask = null;
      c.coming = null;
      c.wait = {};
      const lines = sim.relations.lines(p.id, 'chat');
      expect(sim.dispatch('sendDm', { personId: p.id, topic: 'chat', tone: lines[0]!.choice as 'real' }).ok).toBe(true);
      wait(sim, p.id);
      if (d >= 30) seen.add(lines.map((l) => l.text).join('|'));
    }
    expect(c.chat.length).toBeLessThanOrEqual(DM.keepLines);
    expect(seen.size).toBeGreaterThan(10);
  });

  it('has a word for every bond', () => {
    expect([5, 20, 40, 65, 90].map((b) => levelOf(b))).toEqual(['cold', 'stranger', 'warm', 'friend', 'close']);
    expect(levelOf(90, true)).toBe('beef');
  });

  it('starts with two producers you know, and advice from friends teaches you something', () => {
    const sim = newSim();
    const mo = sim.industry.byName('Mo Lavelle')!;
    expect(sim.relations.chats().map((c) => sim.industry.person(c.id)!.name).sort()).toEqual(['Mo Lavelle', 'Rui Midnight']);
    expect(sim.relations.level(mo.id)).toBe('friend');
    rig(sim, 'good');
    const before = { ...sim.state.player.skills };
    sim.dispatch('sendDm', { personId: mo.id, topic: 'advice', tone: sim.relations.lines(mo.id, 'advice')[0]!.choice as 'real' });
    wait(sim, mo.id);
    unrig(sim);
    const gained = Object.entries(sim.state.player.skills).filter(([k, v]) => v > before[k as keyof typeof before]);
    expect(gained).toHaveLength(1);
  });

  it('friends introduce you to someone new', () => {
    const sim = newSim();
    const { p } = friend(sim, 75, { fame: 30 });
    rig(sim, 'good');
    const known = sim.state.relations.contacts.length;
    sim.dispatch('sendDm', { personId: p.id, topic: 'intro', tone: sim.relations.lines(p.id, 'intro')[0]!.choice as 'real' });
    wait(sim, p.id);
    expect(sim.state.relations.contacts.length).toBe(known + 1);
    const other = sim.state.relations.contacts.at(-1)!;
    expect(other).toMatchObject({ known: true, bond: BOND.introTo });
    wait(sim, other.id);
    expect(other.chat.at(-1)!.text).toContain(p.name);
  });

  it('gifts and shout-outs help, but not every day', () => {
    const sim = newSim();
    const { p, c } = friend(sim, 40);
    const cash = sim.state.player.cash;
    expect(sim.dispatch('sendGift', { personId: p.id }).ok).toBe(true);
    expect([c.bond, sim.state.player.cash]).toEqual([40 + BOND.gift, cash - DM.gift]);
    expect(sim.dispatch('sendGift', { personId: p.id }).ok).toBe(false);
    expect(sim.dispatch('shoutOut', { personId: p.id }).ok).toBe(true);
    expect(c.bond).toBe(40 + BOND.gift + BOND.shoutOut);
    expect(sim.dispatch('shoutOut', { personId: p.id }).ok).toBe(false);
    const post = sim.industry.feed().find((x) => x.by === 0)!;
    expect(post.text).toContain(p.name);
    clean(post.text);
    expect(sim.dispatch('sendGift', { personId: artist(sim).id }).ok).toBe(false); // strangers don't get dinner
  });

  it('friendships cool off when you go quiet for weeks', () => {
    const sim = newSim();
    const { c } = friend(sim, 60);
    c.known = false; // keeps them from writing first in this test
    nextDay(sim, 20);
    expect(c.bond).toBe(60);
    nextDay(sim, 22);
    expect(c.bond).toBeLessThan(60);
  });

  it('you meet people in the lounge at Midtown Sound', () => {
    const sim = newSim();
    skip(sim, 7 * MINUTES_PER_HOUR);
    const p = sim.relations.lounge()!;
    expect(p.fame).toBeGreaterThanOrEqual(32);
    expect(sim.dispatch('sayHi', {}).ok).toBe(true);
    expect(sim.relations.find(p.id)).toMatchObject({ met: true });
    expect(sim.dispatch('sayHi', {}).ok).toBe(false);
  });

  it('your name grows with your audience, streams, sales and charts', () => {
    const base = { audience: 0, streams: 0, leases: 0, bestRank: null, opinion: 0 };
    expect(standing(base)).toBeLessThan(8);
    for (const more of [{ audience: 5000 }, { streams: 1e6 }, { leases: 50 }, { bestRank: 30 }, { opinion: 30 }]) expect(standing({ ...base, ...more })).toBeGreaterThan(standing(base));
    expect(standing({ audience: 1e9, streams: 1e12, leases: 1e6, bestRank: 1, opinion: 50 })).toBeLessThanOrEqual(90);
  });
});

describe('people write first', () => {
  it('the first artist who buys a beat always says something', () => {
    const sim = newSim();
    const p = artist(sim);
    const beat = sim.state.studio.beats[0]!;
    sim.relations.bought(p, beat);
    wait(sim, p.id);
    const c = sim.relations.find(p.id)!;
    expect(c.ask?.id).toBe('bought');
    expect(c.chat.at(-1)!.text).toContain(beat.title);
    const answer = sim.relations.answers(p.id).find((a) => TASTE.humble[a.choice as 'real'] >= 1)!;
    const before = c.bond;
    expect(sim.dispatch('answerDm', { personId: p.id, choice: answer.choice }).ok).toBe(true);
    expect(c.ask).toBeNull();
    wait(sim, p.id);
    expect(c.bond).toBeGreaterThan(before);
    expect(sim.dispatch('answerDm', { personId: p.id, choice: answer.choice }).ok).toBe(false);
  });

  it('forget to answer and they mind', () => {
    const sim = newSim();
    const { p, c } = friend(sim, 50);
    c.ask = ask(sim, 'checkIn', { until: now(sim) + 60 });
    skip(sim, 2 * MINUTES_PER_HOUR);
    expect(c.ask).toBeNull();
    expect(c.bond).toBe(50 + BOND.ignored);
    expect(sim.relations.answers(p.id)).toEqual([]);
  });

  it('a free beat makes a friend, half price makes money, and no is no', () => {
    for (const [choice, bond, cash] of [['freeYes', BOND.freeBeat, 0], ['freeHalf', 2, DM.halfPrice], ['freeNo', -2, 0]] as const) {
      const sim = newSim();
      const { p, c } = friend(sim, 45);
      const beat = sim.state.studio.beats[0]!;
      const money = sim.state.player.cash;
      c.ask = ask(sim, 'freeBeat', { beatId: beat.id });
      expect(sim.relations.answers(p.id).map((a) => a.choice)).toEqual(['freeYes', 'freeHalf', 'freeNo']);
      sim.dispatch('answerDm', { personId: p.id, choice });
      wait(sim, p.id);
      expect(c.bond).toBe(45 + bond);
      expect(sim.state.player.cash - money).toBe(cash);
      if (choice !== 'freeNo') expect(sim.state.catalog.placements.some((x) => x.artistId === p.id && x.beatId === beat.id && x.credit === 'ok')).toBe(true);
      else expect(sim.state.catalog.placements).toHaveLength(0);
    }
  });

  it('you can only say no once the beat is gone', () => {
    const sim = newSim();
    const { p, c } = friend(sim, 45);
    const beat = sim.state.studio.beats[0]!;
    c.ask = ask(sim, 'freeBeat', { beatId: beat.id });
    sim.beathub.takeOff(beat.id);
    expect(sim.relations.answers(p.id).map((a) => a.choice)).toEqual(['freeNo']);
  });

  it('a few times a week, never a flood', () => {
    let messages = 0;
    for (const seed of [1, 2, 3]) {
      const sim = newSim(seed);
      friend(sim, 40);
      friend(sim, 40);
      friend(sim, 45);
      sim.events.on('dmReceived', ({ personId }) => {
        const c = sim.relations.find(personId)!;
        if (c.ask) messages += 1;
        c.ask = null;
      });
      nextDay(sim, 28);
    }
    expect(messages / 12).toBeGreaterThan(0.8); // per week
    expect(messages / 12).toBeLessThan(5);
  });
});

describe('saving', () => {
  it('is plain data, and goes on exactly where it was', () => {
    const sim = newSim(5);
    const { p } = friend(sim, 50);
    sim.dispatch('sendDm', { personId: p.id, topic: 'chat', tone: sim.relations.lines(p.id, 'chat')[0]!.choice as 'real' });
    sim.dispatch('sendDm', { personId: artist(sim).id, topic: 'hello', tone: sim.relations.lines(artist(sim).id, 'hello')[0]!.choice as 'real' });
    nextDay(sim, 3);
    const copy = new Simulation(JSON.parse(JSON.stringify(sim.state)));
    expect(copy.state).toEqual(sim.state);
    nextDay(sim, 4);
    nextDay(copy, 4);
    expect(copy.state.relations).toEqual(sim.state.relations);
    expect(copy.state.player.cash).toBe(sim.state.player.cash);
  });

  it('upgrades a v11 save: Mo and Rui know you, and old songs stay credited', () => {
    const sim = newSim(3);
    const beat = sim.state.studio.beats[0]!;
    sim.dispatch('debugReleaseSong', {});
    const v11 = JSON.parse(JSON.stringify(sim.state));
    v11.version = 11;
    delete v11.relations;
    for (const p of v11.catalog.placements) for (const k of ['credit', 'held', 'refused', 'claimAt']) delete p[k];
    const m = migrate(v11);
    expect(m.version).toBe(STATE_VERSION);
    expect(m.catalog.placements[0]).toMatchObject({ credit: 'ok', held: 0, refused: false, claimAt: null });
    expect(m.relations.contacts).toHaveLength(2);
    expect(m.studio.beats[0]!.id).toBe(beat.id);
    const later = new Simulation(m);
    nextDay(later, 10);
    expect(later.catalog.songs()[0]!.streams).toBeGreaterThan(0);
  });

  it('survives a contact retiring', () => {
    const sim = newSim();
    const { p, c } = friend(sim, 60);
    c.ask = ask(sim, 'checkIn');
    sim.sessions.book(p, now(sim) + 5 * MINUTES_PER_HOUR);
    p.active = false;
    nextDay(sim, 20);
    expect(sim.state.relations.bookings).toHaveLength(0);
    expect(sim.industry.person(p.id)?.name).toBe(p.name); // you still remember them
    expect(sim.relations.topics(p.id)).toEqual([]);
    expect(sim.dispatch('sendDm', { personId: p.id, topic: 'chat', tone: 'real' }).ok).toBe(false);
  });
});
