import { describe, expect, it } from 'vitest';
import type { Simulation } from '../src/sim/Simulation';
import { MINUTES_PER_DAY, MINUTES_PER_HOUR } from '../src/sim/core/time';
import { PLAYER_ID, type Person } from '../src/sim/industry';
import { planSong, type Placement } from '../src/sim/catalog';
import { BEEF, BOND, CREDITS, opinionFactor } from '../src/content/relations';
import { CALL_OUTS, COMEBACKS } from '../src/content/dms';
import { LEASE_ROYALTY } from '../src/content/royalties';
import { artist, friend, newSim, nextDay, now, rig, skip, today, unrig } from './helpers/people';

/** A leased song that is out without your name on it. */
function uncredited(sim: Simulation, over: Partial<Person> = {}): { p: Person; song: Placement } {
  sim.dispatch('debugReleaseSong', {}); // the first credit always works out
  const p = artist(sim, over);
  const beat = sim.state.studio.beats[0]!;
  let song: Placement | null = null;
  while (!song) song = planSong(sim.state.catalog, sim.state.industry, { beatId: beat.id, artistId: p.id, tier: 'unlimited', royalty: LEASE_ROYALTY }, today(sim), 1);
  expect(song.credit).toBe('missing');
  sim.industry.releaseNow(p);
  expect(song.status).toBe('out');
  return { p, song };
}
/** They posted, and it's your turn. */
function beef(sim: Simulation, over: Partial<Person> = {}): Person {
  const p = artist(sim, { trait: 'hothead', ...over });
  rig(sim, 'good');
  expect(sim.beef.provoke(p, 'noShow')).toBe(true);
  skip(sim, 31);
  unrig(sim);
  expect(sim.beef.yourTurn()).toBe(true);
  return p;
}
const yours = (sim: Simulation) => sim.industry.feed().filter((c) => c.by === PLAYER_ID);

describe('missing credits', () => {
  it('hold your royalties and keep the song out of your name', () => {
    const sim = newSim();
    const { p, song } = uncredited(sim);
    expect(sim.catalog.uncredited()).toEqual([song]);
    expect(sim.catalog.missingFrom(p.id)).toBe(song);
    expect(sim.state.inbox.messages.some((m) => m.subject.includes('missing your name'))).toBe(true);
    const { totalStreams } = sim.state.catalog;
    const other = sim.catalog.songs().find((x) => x !== song)!;
    const before = other.streams;
    nextDay(sim, 4);
    expect(song.held).toBeGreaterThan(0);
    expect(song.earned).toBe(0);
    expect(sim.state.catalog.totalStreams - totalStreams).toBe(other.streams - before);
    expect(sim.catalog.buzz(song.beatId)).toBeLessThanOrEqual(sim.catalog.buzz(other.beatId));
    for (const l of sim.relations.lines(p.id, 'credit')) expect(l.text).toMatch(new RegExp(`${song.title}|credit|name`));
  });

  it('a DM can fix it, and then you get everything that was held', () => {
    const sim = newSim();
    const { p, song } = uncredited(sim);
    nextDay(sim, 3);
    const accrued = sim.state.catalog.accrued.reduce((t, a) => t + a.amount, 0);
    const { held } = song;
    rig(sim, 'good');
    expect(sim.dispatch('sendDm', { personId: p.id, topic: 'credit', tone: sim.relations.lines(p.id, 'credit')[0]!.choice as 'real' }).ok).toBe(true);
    skip(sim, 40);
    unrig(sim);
    expect(song).toMatchObject({ credit: 'ok', held: 0 });
    expect(song.earned).toBeCloseTo(held, 6);
    expect(sim.state.catalog.accrued.reduce((t, a) => t + a.amount, 0)).toBeCloseTo(accrued + held, 6);
    expect(sim.catalog.uncredited()).toEqual([]);
  });

  it('when they refuse, a claim at BeeMI still works, and costs you the friendship', () => {
    const sim = newSim();
    const { p, song } = uncredited(sim);
    rig(sim, 'bad');
    sim.dispatch('sendDm', { personId: p.id, topic: 'credit', tone: sim.relations.lines(p.id, 'credit')[0]!.choice as 'real' });
    skip(sim, 60);
    expect(song).toMatchObject({ credit: 'missing', refused: true });
    expect(sim.relations.topics(p.id).some((t) => t.id === 'credit')).toBe(false);
    const { cash } = sim.state.player;
    const bond = sim.relations.bond(p.id);
    expect(sim.dispatch('fileClaim', { placementId: song.id }).ok).toBe(true);
    expect(cash - sim.state.player.cash).toBe(CREDITS.claimFee);
    expect(sim.relations.bond(p.id)).toBe(Math.max(0, bond + BOND.claim));
    expect(sim.dispatch('fileClaim', { placementId: song.id }).ok).toBe(false);
    unrig(sim);
    nextDay(sim, CREDITS.claimDays[1] + 1);
    expect(song.credit).toBe('ok');
    expect(song.earned).toBeGreaterThan(0);
  });

  it('calling them out usually gets it fixed, and starts something', () => {
    const sim = newSim();
    const { p, song } = uncredited(sim);
    const line = sim.beef.callOuts(p)[0]!;
    rig(sim, 'good');
    p.fame = 5;
    expect(sim.dispatch('callOut', { personId: p.id, tone: line.choice as 'real' }).ok).toBe(true);
    expect(song.credit).toBe('ok');
    expect(yours(sim)[0]!.text).toBe(line.text);
    expect(sim.beef.rival()?.id).toBe(p.id);
    expect(sim.state.relations.beef).toMatchObject({ reason: 'credit', byYou: true });
    expect(sim.state.relations.opinion).toBeGreaterThan(0);
  });

  it('nothing is held for you before you join BeeMI', () => {
    const sim = newSim();
    sim.state.catalog.joinedAt = null;
    const { song } = uncredited(sim);
    const { missed } = sim.state.catalog;
    nextDay(sim, 3);
    expect(song.held).toBe(0);
    expect(sim.state.catalog.missed).toBeGreaterThan(missed);
    expect(sim.catalog.claimBlocker(song)).toMatch(/Join/);
    sim.catalog.fixCredit(song.id);
    expect(sim.state.catalog.accrued).toHaveLength(0);
  });

  it('happen with some people more than others, and never on your first song, exclusives or gifts', () => {
    expect(CREDITS.forget.flashy).toBeGreaterThan(CREDITS.forget.humble);
    const sim = newSim();
    const p = artist(sim);
    const beat = sim.state.studio.beats[0]!;
    expect(planSong(sim.state.catalog, sim.state.industry, { beatId: beat.id, artistId: p.id, tier: 'mp3', royalty: 0.02 }, 1, 1)!.credit).toBe('ok');
    sim.catalog.gave(sim.state.studio.beats[1]!, p.id);
    expect(sim.catalog.uncredited()).toHaveLength(0);
  });
});

describe('beef', () => {
  it('starts when someone hot-headed has a reason, and shows up on Chirp', () => {
    const sim = newSim();
    const heard: string[] = [];
    sim.events.on('beefPost', ({ name }) => heard.push(name));
    const p = beef(sim);
    expect(heard).toEqual([p.name]);
    expect(sim.relations.level(p.id)).toBe('beef');
    expect(sim.relations.bond(p.id)).toBeLessThanOrEqual(BEEF.bondCap);
    expect(sim.industry.feed().find((c) => c.by === p.id)!.text).not.toMatch(/[{}]/);
    expect(sim.relations.topics(p.id).map((t) => t.id)).toEqual(['peace']);
    expect(sim.beef.provoke(artist(sim), 'claim')).toBe(false); // one at a time
    expect(sim.beef.callOutBlocker(artist(sim))).toBeTruthy();
    expect(sim.dispatch('sendGift', { personId: p.id }).ok).toBe(false);
    expect(sim.dispatch('shoutOut', { personId: p.id }).ok).toBe(false);
  });

  it('calls off anything you had planned together', () => {
    const sim = newSim();
    const { p, c } = friend(sim, 40, { trait: 'hothead' });
    sim.sessions.book(p, now(sim) + MINUTES_PER_DAY);
    c.coming = { at: now(sim) + 5, text: 'Yeah. When?', bond: 1, why: '', ask: { id: 'when', until: 0 } };
    rig(sim, 'good');
    sim.beef.provoke(p, 'copied');
    unrig(sim);
    expect(sim.sessions.booking(p.id)).toBeUndefined();
    expect(c.coming).toBeNull();
  });

  it('gentle people rarely take it public', () => {
    expect(BEEF.provoked.humble).toBeLessThan(0.1);
    expect(BEEF.provoked.hothead).toBeGreaterThan(0.5);
    const sim = newSim();
    rig(sim, 'bad');
    expect(sim.beef.provoke(artist(sim, { trait: 'hothead' }), 'noShow')).toBe(false);
  });

  it('winning a clap back brings fans and a better name, losing costs you', () => {
    for (const luck of ['good', 'bad'] as const) {
      const sim = newSim();
      beef(sim);
      const { followers } = sim.state.social.insta;
      const reputation = sim.beathub.reputation();
      const text = sim.beef.comebacks().find((c) => c.id === 'clapBack')!.text;
      rig(sim, luck);
      expect(sim.dispatch('answerBeef', { move: 'clapBack' }).ok).toBe(true);
      expect(yours(sim)[0]!.text).toBe(text);
      expect(sim.state.social.insta.followers).toBeGreaterThan(followers);
      expect(sim.state.relations.opinion).toBe(luck === 'good' ? BEEF.win : BEEF.lose);
      if (luck === 'good') expect(sim.beathub.reputation()).toBeGreaterThan(reputation);
      else expect(sim.beathub.reputation()).toBeLessThan(reputation);
    }
  });

  it('a joke risks half as much', () => {
    const sim = newSim();
    beef(sim);
    rig(sim, 'bad');
    sim.dispatch('answerBeef', { move: 'joke' });
    expect(sim.state.relations.opinion).toBe(BEEF.lose / 2);
  });

  it('staying quiet ends it for almost nothing, and so does not answering', () => {
    for (const how of ['say', 'wait']) {
      const sim = newSim();
      const p = beef(sim);
      if (how === 'say') sim.dispatch('answerBeef', { move: 'quiet' });
      else skip(sim, BEEF.answerDays * MINUTES_PER_DAY + 5);
      expect(sim.state.relations.beef).toBeNull();
      expect(sim.state.relations.opinion).toBeLessThan(0);
      expect(sim.state.relations.opinion).toBeGreaterThanOrEqual(BEEF.quiet);
      expect(sim.relations.level(p.id)).toBe('cold');
      expect(sim.dispatch('answerBeef', { move: 'quiet' }).ok).toBe(false);
      expect(yours(sim)).toHaveLength(0);
    }
  });

  it('can be settled in private, or your message ends up online', () => {
    const sim = newSim();
    const p = beef(sim);
    rig(sim, 'good');
    const message = sim.beef.comebacks().find((c) => c.id === 'settle')!.text;
    sim.dispatch('answerBeef', { move: 'settle' });
    expect(sim.state.relations.beef).toBeNull();
    const { chat, log } = sim.relations.find(p.id)!;
    expect(chat.at(-2)).toMatchObject({ you: true, text: message });
    expect(chat.at(-1)!.you).toBe(false);
    expect(log.at(-1)!.why).toBe('You made peace');
    expect(yours(sim)).toHaveLength(0); // private means private
    expect(sim.relations.bond(p.id)).toBe(BEEF.settled);
    expect(sim.relations.topics(p.id).some((t) => t.id === 'chat')).toBe(true);

    const no = newSim();
    beef(no);
    rig(no, 'bad');
    no.dispatch('answerBeef', { move: 'settle' });
    expect(no.state.relations.beef).toMatchObject({ round: 2, turn: 'them' });
    expect(no.state.relations.opinion).toBeLessThan(0);
  });

  it('can be settled with a DM at any point', () => {
    const sim = newSim();
    const p = beef(sim);
    rig(sim, 'good');
    expect(sim.dispatch('sendDm', { personId: p.id, topic: 'peace', tone: sim.relations.lines(p.id, 'peace')[0]!.choice as 'real' }).ok).toBe(true);
    skip(sim, 60);
    expect(sim.state.relations.beef).toBeNull();
    expect(sim.relations.level(p.id)).toBe('stranger');
  });

  it('never goes past three rounds', () => {
    const sim = newSim();
    beef(sim);
    rig(sim, 'bad');
    let rounds = 0;
    while (sim.state.relations.beef && rounds < 10) {
      if (sim.beef.yourTurn()) {
        sim.dispatch('answerBeef', { move: 'clapBack' });
        rounds += 1;
      }
      skip(sim, 60);
    }
    expect(rounds).toBe(BEEF.maxRounds);
    unrig(sim);
    expect(sim.state.industry.beefs.some((b) => b.b === PLAYER_ID)).toBe(false);
    skip(sim, 3 * MINUTES_PER_HOUR);
    expect(sim.industry.feed().some((c) => c.by < 0 && c.text.includes(sim.state.player.alias))).toBe(true);
  });

  it('you can start it, but big names ignore you and people get tired of it', () => {
    const sim = newSim();
    const star = artist(sim, { fame: 85 });
    rig(sim, 'good');
    expect(sim.dispatch('callOut', { personId: star.id, tone: 'direct' }).ok).toBe(true);
    unrig(sim);
    expect(sim.state.relations.beef).toBeNull();
    expect(sim.state.relations.opinion).toBe(BEEF.ignored);
    const p = artist(sim, { fame: 10 });
    expect(sim.dispatch('callOut', { personId: p.id, tone: 'direct' }).ok).toBe(false);
    nextDay(sim, BEEF.startEveryDays);
    sim.state.relations.beef = null;
    expect(sim.dispatch('callOut', { personId: p.id, tone: 'direct' }).ok).toBe(true);
    expect(sim.state.relations.beef).toMatchObject({ byYou: true, turn: 'them' });
  });

  it('is a gamble: better odds when you are right and bigger, worse against jokers', () => {
    const sim = newSim();
    const p = beef(sim);
    p.fame = sim.relations.standing();
    const odds = (reason: 'credit' | 'noShow') => {
      sim.state.relations.beef!.reason = reason;
      return sim.beef.odds('clapBack', p);
    };
    expect(odds('credit')).toBeGreaterThan(odds('noShow'));
    expect(odds('noShow')).toBeGreaterThan(0.25);
    expect(odds('credit')).toBeLessThan(0.8);
    const clap = sim.beef.odds('clapBack', p);
    expect(sim.beef.odds('clapBack', { ...p, fame: 90 })).toBeLessThan(clap);
    expect(sim.beef.odds('joke', { ...p, trait: 'joker' })).toBeLessThan(sim.beef.odds('joke', { ...p, trait: 'flashy' }));
  });

  it('opinion fades, and moves the store by a fifth at most', () => {
    expect(opinionFactor(BEEF.opinion.limit)).toBeCloseTo(1.2);
    expect(opinionFactor(-BEEF.opinion.limit)).toBeCloseTo(0.8);
    const sim = newSim();
    sim.state.relations.opinion = -30;
    expect(sim.beef.mood()).toBe('People are against you');
    nextDay(sim, 14);
    expect(sim.state.relations.opinion).toBeGreaterThan(-16);
    nextDay(sim, 80);
    expect(sim.state.relations.opinion).toBe(0);
    expect(sim.beef.mood()).toBe('Nobody has picked a side');
  });

  it('every post has all its words', () => {
    const sim = newSim();
    const { p } = uncredited(sim);
    for (const x of [...sim.beef.callOuts(p), ...sim.beef.callOuts(artist(sim))]) expect(x.text).not.toMatch(/[{}]|""/);
    expect(sim.beef.callOuts(p).length).toBe(Object.keys(CALL_OUTS.credit).length);
    const rival = beef(sim);
    for (const c of sim.beef.comebacks()) {
      expect(c.text).not.toMatch(/[{}]/);
      if (c.id !== 'quiet') expect(c.text.length).toBeGreaterThan(5);
    }
    expect(sim.beef.comebacks()).toHaveLength(Object.keys(COMEBACKS).length);
    expect(sim.beef.rival()?.id).toBe(rival.id);
  });
});
