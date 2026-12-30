import { beforeEach, describe, expect, it } from 'vitest';
import { artist, newSim, nextDay, now, skip, today } from './helpers/people';
import { dollars } from '../src/sim/core/money';
import { createRng } from '../src/sim/core/rng';
import { toCalendar } from '../src/sim/core/time';
import { createNewGameState } from '../src/sim/core/state';
import { migrate } from '../src/save/migrations';
import type { Simulation } from '../src/sim/Simulation';
import type { Person } from '../src/sim/industry';
import { TRAITS } from '../src/content/industry';
import type { Contract, LabelSong } from '../src/sim/label';
import {
  ANSWER, CAMPAIGN, CHANNEL_IDS, LABEL, LABEL_DEAL_IDS, LABEL_DEALS, MOOD, RECORDING, ROSTER, SCOUT, SIGNING, TABLE, YOUR_LABEL, type CampaignSplit, type LabelDealId,
} from '../src/content/label';

/** A label with money, in a rented studio. */
function label(money = 10_000, seed = 1): Simulation {
  const sim = newSim(seed);
  sim.economy.record(dollars(80_000), 'Gift', 'income');
  sim.city.moveTo('realty', 'door');
  expect(sim.dispatch('takeSite', { site: 'dock', how: 'rent' })).toEqual({ ok: true });
  sim.city.moveTo('dock', 'door');
  expect(sim.dispatch('foundLabel', { name: 'Night Shift', money: dollars(money) })).toEqual({ ok: true });
  sim.state.business.hours = 'long';
  sim.state.business.selfRun = false;
  return sim;
}
const s = (sim: Simulation) => sim.state.label;

/** Invites someone who wants to come, and sits down with them. */
function sitDown(sim: Simulation, p: Person): void {
  const at = sim.scouting.slots(p)[0]!;
  expect(sim.dispatch('inviteArtist', { personId: p.id, at })).toEqual({ ok: true });
  expect(sim.sessions.booking(p.id)?.meeting).toBe(true);
  skip(sim, at - now(sim));
  sim.city.moveTo('dock', 'door');
  expect(sim.dispatch('startMeeting', {})).toEqual({ ok: true });
}
function signed(sim: Simulation, kind: LabelDealId = 'classic', over: Partial<Person> = {}): { p: Person; c: Contract } {
  const p = artist(sim, { fame: 20, talent: 60, ...over });
  sitDown(sim, p);
  expect(sim.dispatch('offerDeal', { kind })).toEqual({ ok: true });
  expect(sim.dispatch('signDeal', {})).toEqual({ ok: true });
  return { p, c: sim.label.contractWith(p.id)! };
}
/** A finished song in the vault. */
function song(sim: Simulation, p: Person, quality = 70): LabelSong {
  const c = sim.label.contractWith(p.id)!;
  c.progress = 1;
  const before = s(sim).songs.length;
  nextDay(sim);
  expect(s(sim).songs).toHaveLength(before + 1);
  return Object.assign(s(sim).songs.at(-1)!, { quality });
}
const only = (ch: (typeof CHANNEL_IDS)[number]): CampaignSplit => ({ video: 0, playlists: 0, ads: 0, radio: 0, [ch]: 100 });
const even: CampaignSplit = { video: 25, playlists: 25, ads: 25, radio: 25 };
function release(sim: Simulation, x: LabelSong, budget = 0): void {
  expect(sim.dispatch('planLabelRelease', { songId: x.id, day: sim.label.fridays()[0]!, budget: dollars(budget), split: even })).toEqual({ ok: true });
  skip(sim, (x.day! - today(sim)) * 1440);
}

describe('the company', () => {
  it('needs a studio, a name and the money', () => {
    const sim = newSim();
    expect(sim.dispatch('foundLabel', { name: 'X', money: dollars(1000) }).ok).toBe(false);
    const l = label(2500);
    expect(s(l).cash).toBe(dollars(2500));
    expect(l.industry.labelName({ label: YOUR_LABEL } as Person)).toBe('Night Shift');
    expect(l.dispatch('foundLabel', { name: 'Again', money: dollars(1000) }).ok).toBe(false);
  });

  it('keeps its own account: you can move money both ways, but not more than there is', () => {
    const sim = label(1000);
    const mine = sim.state.player.cash;
    expect(sim.dispatch('moveLabelMoney', { amount: dollars(500) })).toEqual({ ok: true });
    expect(sim.state.player.cash).toBe(mine - dollars(500));
    expect(sim.dispatch('moveLabelMoney', { amount: -dollars(1500) })).toEqual({ ok: true });
    expect(s(sim).cash).toBe(0);
    expect(sim.dispatch('moveLabelMoney', { amount: -1 }).ok).toBe(false);
    expect(sim.dispatch('moveLabelMoney', { amount: 1e12 }).ok).toBe(false);
    expect(sim.label.profit().profit).toBe(0); // your own money is not profit
  });

  it('never drags you down: with an empty account nobody records, and you keep your cash', () => {
    const sim = label();
    const { p, c } = signed(sim);
    sim.dispatch('moveLabelMoney', { amount: -s(sim).cash });
    const before = sim.state.finance.nextTransactionId;
    c.progress = 1;
    nextDay(sim);
    expect(sim.label.vault(p.id)).toHaveLength(0);
    expect(s(sim).dry).toBe(true);
    expect(s(sim).cash).toBe(0);
    expect(sim.state.finance.ledger.filter((t) => t.id >= before && t.category === 'label')).toHaveLength(0);
    sim.dispatch('moveLabelMoney', { amount: dollars(1000) });
    nextDay(sim);
    expect(sim.label.vault(p.id)).toHaveLength(1);
  });
});

describe('scouting', () => {
  it('shows free artists and hides how good they could get until you pay for a report', () => {
    const sim = label();
    const list = sim.scouting.prospects();
    expect(list.length).toBeGreaterThan(20);
    expect(list.every((x) => !x.person.label && x.person.role !== 'producer')).toBe(true);
    const p = list.at(-1)!.person;
    expect(sim.scouting.potential(p)).toBeNull();
    const before = s(sim).cash;
    expect(sim.dispatch('orderReport', { personId: p.id })).toEqual({ ok: true });
    expect(before - s(sim).cash).toBe(SCOUT.report);
    expect(sim.scouting.potential(p)).toBeGreaterThanOrEqual(1);
    expect(sim.dispatch('orderReport', { personId: p.id }).ok).toBe(false);
  });

  it('makes big names say no to a new label, and friends say yes sooner', () => {
    const sim = label();
    const p = artist(sim, { fame: 60 });
    expect(sim.scouting.prospect(p).chance).toBe('no');
    sim.dispatch('inviteArtist', { personId: p.id, at: sim.scouting.slots(p)[0]! });
    expect(sim.sessions.booking(p.id)).toBeUndefined();
    expect(sim.scouting.inviteBlocker(p)).toMatch(/Ask again in/);
    const q = artist(sim, { fame: 50 });
    expect(sim.scouting.prospect(q).chance).not.toBe('yes');
    sim.relations.change(q.id, 60, 'test');
    expect(sim.scouting.prospect(q).chance).toBe('yes');
  });

  it('gets tips about talented artists from friends', () => {
    const sim = label();
    const f = artist(sim);
    Object.assign(sim.relations.contact(f.id), { bond: 80, known: true });
    for (let i = 0; i < 12 && s(sim).tips.length === 0; i++) nextDay(sim, 7);
    const [tip] = sim.scouting.tips();
    expect(tip!.prospect.person.talent).toBeGreaterThanOrEqual(SCOUT.tipTalent);
    expect(tip!.prospect.potential).not.toBeNull();
  });
});

describe('signing', () => {
  it('pays the advance from the company and puts them on your label', () => {
    const sim = label();
    const p = artist(sim, { fame: 20 });
    sitDown(sim, p);
    sim.dispatch('offerDeal', { kind: 'classic' });
    const { advance } = s(sim).meeting!.offer!;
    const before = s(sim).cash;
    expect(sim.dispatch('signDeal', {})).toEqual({ ok: true });
    expect(before - s(sim).cash).toBe(advance);
    expect(p.label).toBe(YOUR_LABEL);
    expect(s(sim).meeting).toBeNull();
    expect(sim.label.contractWith(p.id)).toMatchObject({ balance: advance, royalty: LABEL_DEALS.classic.royalty });
    expect(sim.relations.bond(p.id)).toBeGreaterThanOrEqual(SIGNING.startBond);
  });

  it('lets you push once, and only once', () => {
    const sim = label();
    sitDown(sim, artist(sim, { fame: 15 }));
    sim.dispatch('offerDeal', { kind: 'split' });
    const first = s(sim).meeting!.offer!;
    s(sim).rng = { seed: 1, state: 0 };
    sim.scouting.pushOdds = () => 1;
    expect(sim.dispatch('pushDeal', { what: 'share' })).toEqual({ ok: true });
    expect(s(sim).meeting!.offer!.royalty).toBeLessThan(first.royalty);
    expect(sim.dispatch('pushDeal', { what: 'advance' }).ok).toBe(false);
    expect(sim.dispatch('offerDeal', { kind: 'classic' }).ok).toBe(false);
  });

  it('always has a deal for someone who came', () => {
    const sim = label();
    for (const trait of TRAITS) {
      const p = artist(sim, { fame: 34, trait });
      const at = sim.scouting.slots(p)[0]!;
      sim.sessions.bookMeeting(p, at);
      skip(sim, at - now(sim));
      sim.city.moveTo('dock', 'door');
      sim.dispatch('startMeeting', {});
      expect(Math.max(...LABEL_DEAL_IDS.map((k) => sim.scouting.interest(p, k)))).toBeGreaterThanOrEqual(SIGNING.sign);
      sim.dispatch('leaveMeeting', {});
    }
  });

  it('ends when they turn down two deals', () => {
    const sim = label();
    const p = artist(sim, { fame: 20 });
    sitDown(sim, p);
    p.fame = 80;
    sim.dispatch('offerDeal', { kind: 'classic' });
    expect(s(sim).meeting!.refused).toEqual(['classic']);
    sim.dispatch('offerDeal', { kind: 'full' });
    expect(s(sim).meeting).toBeNull();
    expect(p.label).toBeNull();
  });

  it('is limited by staff and Management', () => {
    const sim = label();
    expect(sim.label.slots()).toBe(ROSTER.base);
    sim.state.player.skills.management = 100;
    for (const a of [...s(sim).applicants]) expect(sim.dispatch('hireForLabel', { workerId: a.id })).toEqual({ ok: true });
    expect(sim.label.slots()).toBe(8);
  });

  it('needs the advance in the company account', () => {
    const sim = label();
    sitDown(sim, artist(sim, { fame: 20 }));
    sim.dispatch('offerDeal', { kind: 'classic' });
    sim.dispatch('moveLabelMoney', { amount: -s(sim).cash });
    expect(sim.dispatch('signDeal', {}).ok).toBe(false);
    expect(s(sim).meeting).not.toBeNull();
  });
});

describe('songs', () => {
  it('are recorded by the artist, and wait for you to plan them', () => {
    const sim = label();
    const { p } = signed(sim);
    const x = song(sim, p);
    expect(x).toMatchObject({ status: 'vault', artistId: p.id, costs: RECORDING.cost });
    nextDay(sim, 60);
    expect(sim.industry.songsOf(p.id).filter((o) => o.day > x.madeDay)).toHaveLength(0); // nothing comes out by itself
    expect(sim.label.vault(p.id).length).toBeLessThanOrEqual(RECORDING.vault);
  });

  it('come from sessions with you too: the label owns them and you keep your points', () => {
    const sim = label();
    const { p } = signed(sim);
    sim.sessions.book(p, now(sim) + 120);
    expect(sim.sessions.booking(p.id)!.place).toBe('own');
    skip(sim, 120);
    expect(sim.dispatch('startSession', { beatId: sim.sessions.beats()[0]!.id, room: 'own' })).toEqual({ ok: true });
    while (sim.sessions.moment()) sim.dispatch('playMoment', { optionId: sim.sessions.moment()!.options[0]!.id });
    expect(sim.state.relations.live!.song!.offer).toEqual({ share: LABEL.yourPoints, advance: 0 });
    expect(sim.dispatch('settleSplit', { ask: 'more' }).ok).toBe(false);
    sim.dispatch('settleSplit', { ask: 'accept' });
    const x = sim.label.vault(p.id)[0]!;
    expect(x.collabId).not.toBeNull();
    expect(sim.releases.ready()).toHaveLength(0);
    release(sim, x);
    const placement = sim.catalog.bySong(x.songId!)!;
    expect(placement).toMatchObject({ royalty: LABEL.yourPoints, tier: 'collab' });
    nextDay(sim, 5);
    expect(placement.earned).toBeGreaterThan(0);
    expect(sim.label.producerShare(x)).toBe(LABEL.yourPoints);
  });
});

describe('campaigns', () => {
  let sim: Simulation;
  let p: Person;
  let x: LabelSong;
  beforeEach(() => {
    sim = label();
    p = signed(sim).p;
    x = song(sim, p);
  });

  it('suit some songs and artists better than others', () => {
    p.fame = 65;
    const known = sim.label.fit(x, 'radio').value;
    p.fame = 20;
    expect(sim.label.fit(x, 'radio').value).toBeLessThan(known);
    expect(sim.label.fit({ ...x, quality: 80 }, 'playlists').value).toBeGreaterThan(sim.label.fit({ ...x, quality: 45 }, 'playlists').value);
  });

  it('get better with money, but less and less', () => {
    const at = (b: number) => sim.label.campaign(x, dollars(b), even).push;
    expect(at(500)).toBeGreaterThan(at(200));
    expect(at(600) - at(250)).toBeGreaterThan(at(10_000) - at(4000));
  });

  it('have to split the whole budget, on a real date, with money the label has', () => {
    const day = sim.label.fridays()[0]!;
    expect(toCalendar((day - 1) * 1440).weekdayIndex).toBe(5);
    const go = (over: object) => sim.dispatch('planLabelRelease', { songId: x.id, day, budget: dollars(600), split: only('ads'), ...over }).ok;
    expect(go({ split: { ...only('ads'), ads: 75 } })).toBe(false);
    expect(go({ split: { ...only('ads'), ads: 125, radio: -25 } })).toBe(false);
    expect(go({ day: day + 1 })).toBe(false);
    expect(go({ budget: 123 })).toBe(false);
    expect(go({ budget: dollars(10_000) })).toBe(false);
    const before = s(sim).cash;
    expect(go({})).toBe(true);
    expect(before - s(sim).cash).toBe(dollars(600));
    expect(go({})).toBe(false);
  });

  it('put the song out on that Friday and count its streams', () => {
    release(sim, x, 600);
    expect(x.status).toBe('out');
    expect(sim.industry.song(x.songId!)).toMatchObject({ title: x.title, yours: true });
    nextDay(sim, 8);
    expect(x.firstWeek).toBeGreaterThan(0);
    expect(sim.label.contractWith(p.id)!.pending).toBeGreaterThan(0);
  });
});

describe('royalties', () => {
  /** What the 1st does to one contract. */
  function settle(kind: LabelDealId, balance: number, received: number) {
    const sim = label();
    const { c } = signed(sim, kind);
    Object.assign(c, { balance: dollars(balance), pending: dollars(received), progress: -99 });
    const before = s(sim).cash;
    sim.events.emit('monthStarted', { totalMinutes: now(sim), time: toCalendar(now(sim)) });
    return { c, gained: s(sim).cash - before, st: s(sim).statements.at(-1)! };
  }

  it('pay back the advance out of the artist\'s share first', () => {
    const r = settle('classic', 500, 1000);
    expect(r.st).toMatchObject({ received: dollars(1000), share: dollars(180), recouped: dollars(180), paid: 0, balance: dollars(320) });
    expect(r.gained).toBe(dollars(1000));
    const later = settle('classic', 50, 1000);
    expect(later.st).toMatchObject({ recouped: dollars(50), paid: dollars(130), balance: 0 });
    expect(later.gained).toBe(dollars(870));
  });

  it('split the rest in half once a 50/50 deal has paid its costs', () => {
    const r = settle('split', 400, 1000);
    expect(r.st).toMatchObject({ recouped: dollars(400), paid: dollars(300), balance: 0 });
    expect(r.gained).toBe(dollars(700));
  });

  it('are still owed when the account is empty, and that hurts', () => {
    const sim = label();
    const { p, c } = signed(sim, 'split');
    c.unpaid = dollars(900);
    sim.dispatch('moveLabelMoney', { amount: -s(sim).cash });
    const bond = sim.relations.bond(p.id);
    sim.events.emit('monthStarted', { totalMinutes: now(sim), time: toCalendar(now(sim)) });
    expect(c.unpaid).toBe(dollars(900));
    expect(s(sim).cash).toBe(0);
    expect(sim.relations.bond(p.id)).toBe(bond + MOOD.unpaid);
  });

  it('keep the money books straight', () => {
    const sim = label();
    const { p } = signed(sim, 'full', { trait: 'flashy' });
    release(sim, song(sim, p), 600);
    nextDay(sim, 75);
    const inOut = s(sim).months.flatMap((m) => Object.values(m.totals)).reduce((a, b) => a + b, 0);
    expect(inOut).toBe(s(sim).cash);
    expect(s(sim).ledger.at(-1)!.balanceAfter).toBe(s(sim).cash);
    expect(s(sim).ledger.every((t) => Number.isInteger(t.amount))).toBe(true);
    expect(s(sim).ledger.some((t) => t.book === 'shows')).toBe(true);
    expect(s(sim).statements.length).toBeGreaterThan(0);
  });
});

describe('how artists feel', () => {
  it('ask for a release, and remember what you promised', () => {
    const sim = label();
    const { p, c } = signed(sim, 'split', { trait: 'hothead' });
    c.progress = -99;
    for (let i = 0; i < 12 && c.issue?.kind !== 'release'; i++) nextDay(sim, 7);
    expect(c.issue?.kind).toBe('release');
    expect(sim.dispatch('answerIssue', { contractId: c.id, answer: 'promise' })).toEqual({ ok: true });
    expect(c.promise).toBe(today(sim) + ANSWER.promiseDays);
    const bond = sim.relations.bond(p.id);
    nextDay(sim, ANSWER.promiseDays + 7);
    expect(sim.relations.bond(p.id)).toBeLessThan(bond - 10);
  });

  it('get slower when unhappy and stop when they are done with you', () => {
    const work = (bond: number) => {
      const sim = label();
      const { p, c } = signed(sim);
      s(sim).rng = createRng(5);
      c.progress = 0;
      sim.relations.contact(p.id).bond = bond;
      nextDay(sim, 5);
      return c.progress;
    };
    expect(work(30)).toBeLessThan(work(70) * 0.7);
    expect(work(5)).toBe(0);
  });

  it('want a better deal once they outgrow the old one', () => {
    const sim = label();
    const { p, c } = signed(sim);
    p.fame = c.signedFame + MOOD.moneyFame + 5;
    for (let i = 0; i < 6 && !c.issue; i++) {
      p.fame = c.signedFame + MOOD.moneyFame + 5;
      nextDay(sim, 7);
    }
    expect(c.issue?.kind).toBe('money');
    const { royalty } = c;
    sim.dispatch('answerIssue', { contractId: c.id, answer: 'raise' });
    expect(c.royalty).toBeCloseTo(royalty + ANSWER.raise.classic);
    expect(c.issue).toBeNull();
  });

  it('leave when the contract is over, unless you renew it', () => {
    const sim = label();
    const { p, c } = signed(sim);
    c.endsDay = today(sim) + 30;
    expect(sim.scouting.inviteBlocker(p)).toBeNull();
    sitDown(sim, p);
    sim.dispatch('offerDeal', { kind: 'split' });
    expect(sim.dispatch('signDeal', {})).toEqual({ ok: true });
    const next = sim.label.contractWith(p.id)!;
    expect(next.id).not.toBe(c.id);
    next.endsDay = today(sim) + 2;
    nextDay(sim, 3);
    expect(p.label).toBeNull();
    expect(sim.label.roster()).toHaveLength(0);
  });
});

it('has something to say for every moment of a meeting', () => {
  for (const lines of Object.values(TABLE)) expect(lines.any.length).toBeGreaterThan(0);
  expect(CAMPAIGN.budgets.every(Number.isInteger)).toBe(true);
});

it('upgrades a v13 save', () => {
  const old: Record<string, unknown> = { ...createNewGameState(3), version: 13 };
  const industry: Record<string, unknown> = { ...(old.industry as object) };
  delete old.label;
  delete industry.yourLabel;
  const up = migrate({ ...old, industry });
  expect(up.label.foundedDay).toBeNull();
  expect(up.industry.yourLabel).toBeNull();
});

describe('campaign reasons', () => {
  it('never argue against their own verdict', () => {
    const sim = label();
    const { p } = signed(sim);
    const x = song(sim, p);
    const bad = /shy|stronger|skip|never|already know this name$|rarely|don't|little/;
    for (const trait of TRAITS) for (const genre of ['trap', 'drill', 'rnb', 'pop'] as const) for (const quality of [30, 55, 70, 90]) for (const fame of [10, 40, 60, 80]) {
      Object.assign(p, { trait, fame });
      Object.assign(x, { genre, quality });
      for (const c of CHANNEL_IDS) {
        const { value, why } = sim.label.fit(x, c);
        if (value >= CAMPAIGN.goodFit) expect(c === 'radio' ? '' : why).not.toMatch(bad);
        else expect(why).not.toMatch(/loves|worth watching|will like|in front of|People watch/);
      }
    }
  });
});
