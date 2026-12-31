import { describe, expect, it } from 'vitest';
import { artist, newSim, nextDay, now, skip, today } from './helpers/people';
import { dollars } from '../src/sim/core/money';
import { Simulation } from '../src/sim/Simulation';
import { nextFloat } from '../src/sim/core/rng';
import { MINUTES_PER_DAY, toCalendar } from '../src/sim/core/time';
import { migrate } from '../src/save/migrations';
import { moodOf, refKey } from '../src/sim/systems/PublishingSystem';
import type { Application, Brief, Managed } from '../src/sim/empire';
import type { Person } from '../src/sim/industry';
import { YOUR_LABEL } from '../src/content/label';
import { CLIENTS, CLUB, CLUBS, COMPANIES, FESTIVAL, GROUP, JOBS, MERCH_RULES, MGMT, NIGHT, NIGHT_MOMENTS, SYNC, TICKETS, type CompanyId } from '../src/content/empire';

const ok = { ok: true };
/** A dice state that rolls almost 0. */
const LOW = Array.from({ length: 5000 }, (_, i) => i).find((state) => nextFloat({ seed: 1, state }) < 0.001)!;
/** A group with an office, money and these companies. */
function group(companies: CompanyId[] = [], seed = 1): Simulation {
  const sim = newSim(seed);
  sim.economy.record(dollars(400_000), 'Gift', 'income');
  sim.city.moveTo('downtown', 'busStop');
  expect(sim.dispatch('openGroup', { name: 'Night Shift Group', money: dollars(100_000) })).toEqual(ok);
  for (const company of companies) expect(sim.dispatch('startCompany', { company })).toEqual(ok);
  return sim;
}
const e = (sim: Simulation) => sim.state.empire;
const toHour = (sim: Simulation, hour: number) => skip(sim, (((hour * 60 - (now(sim) % MINUTES_PER_DAY)) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY);
/** Skips to the next day where this is true, and shortly past the morning. */
function until(sim: Simulation, when: (t: ReturnType<typeof toCalendar>) => boolean): void {
  do nextDay(sim); while (!when(toCalendar(now(sim))));
  toHour(sim, 12);
}

function club(site: 'backRoom' | 'velvet' = 'backRoom', seed = 1): Simulation {
  const sim = group([], seed);
  sim.city.moveTo('strip', 'busStop');
  expect(sim.dispatch('takeClub', { site, how: 'rent' })).toEqual(ok);
  return sim;
}
function show(sim: Simulation, over: { fame?: number; ticket?: number; promo?: number } = {}): { p: Person; day: number } {
  const p = artist(sim, { fame: over.fame ?? 32 });
  const day = sim.club.dates()[0]!;
  expect(sim.dispatch('planShow', { day, acts: [p.id], ticket: dollars(over.ticket ?? 10), promo: dollars(over.promo ?? 200) })).toEqual(ok);
  return { p, day };
}
const goTo = (sim: Simulation, day: number, hour: number) => skip(sim, (day - today(sim)) * MINUTES_PER_DAY + hour * 60 - (now(sim) % MINUTES_PER_DAY));

describe('the group', () => {
  it('opens Downtown for the fee, the deposit and the money you put in', () => {
    const sim = newSim();
    sim.economy.record(dollars(60_000), 'Gift', 'income');
    expect(sim.dispatch('openGroup', { name: 'X', money: dollars(10_000) }).ok).toBe(false); // wrong part of town
    sim.city.moveTo('downtown', 'busStop');
    const before = sim.state.player.cash;
    expect(sim.dispatch('openGroup', { name: 'X', money: dollars(10_000) })).toEqual(ok);
    expect(before - sim.state.player.cash).toBe(GROUP.registerFee + GROUP.rent * GROUP.depositWeeks + dollars(10_000));
    expect(e(sim).cash).toBe(dollars(10_000));
    expect(sim.empire.hasOffice()).toBe(true);
  });

  it('moves money in and out, never more than there is', () => {
    const sim = group();
    const mine = sim.state.player.cash;
    expect(sim.dispatch('moveGroupMoney', { amount: -dollars(5_000) })).toEqual(ok);
    expect(sim.state.player.cash).toBe(mine + dollars(5_000));
    expect(sim.dispatch('moveGroupMoney', { amount: -dollars(500_000) }).ok).toBe(false);
    expect(sim.dispatch('moveGroupMoney', { amount: 0.5 }).ok).toBe(false);
    expect(sim.empire.results().group).toEqual({ in: 0, out: 0, profit: 0 }); // your own money is no profit
  });

  it('pays rent every Monday and loses the office, not the companies, after three missed weeks', () => {
    const sim = group(['mgmt']);
    until(sim, (t) => t.weekdayIndex === 1);
    expect(e(sim).ledger.some((t) => t.description.startsWith('Rent') && t.amount === -GROUP.rent)).toBe(true);
    e(sim).cash = 0;
    for (let i = 0; i < 3; i++) until(sim, (t) => t.weekdayIndex === 1);
    expect(sim.empire.hasOffice()).toBe(false);
    expect(sim.empire.runs('mgmt')).toBe(true);
    sim.city.moveTo('downtown', 'busStop');
    expect(sim.dispatch('openGroup', { name: 'Ignored', money: 0 })).toEqual(ok);
    expect(e(sim).name).toBe('Night Shift Group');
  });

  it('gives the deposit back when you leave', () => {
    const sim = group();
    const before = sim.state.player.cash;
    expect(sim.dispatch('closeOffice', {})).toEqual(ok);
    expect(sim.state.player.cash - before).toBe(GROUP.rent * GROUP.depositWeeks);
  });

  it('starts each company once, for its price', () => {
    const sim = group();
    const before = e(sim).cash;
    expect(sim.dispatch('startCompany', { company: 'distro' })).toEqual(ok);
    expect(before - e(sim).cash).toBe(COMPANIES.distro.setup);
    expect(sim.dispatch('startCompany', { company: 'distro' }).ok).toBe(false);
    expect(sim.dispatch('startCompany', { company: 'club' }).ok).toBe(false);
  });

  it('puts what the 1st brings in last month\'s results', () => {
    const sim = group(['publishing']);
    e(sim).songwriting = 12_345.6;
    const month = sim.empire.thisMonth();
    while (sim.empire.thisMonth() === month) nextDay(sim);
    expect(sim.empire.results(month).publishing.in).toBe(12_345);
    expect(sim.empire.results(sim.empire.thisMonth()).publishing.in).toBe(0);
  });
});

describe('distribution', () => {
  const apply = (sim: Simulation, over: Partial<Application> = {}): Application => {
    const a: Application = { id: 900, kind: 'label', name: 'Test Tapes', genre: 'pop', personId: null, monthly: dollars(5_000), growth: 0, real: 0, wants: 'small', untilDay: today(sim) + 14, refused: false, ...over };
    e(sim).applications = [a];
    return a;
  };

  it('has applications right away, and they say yes to fair terms only', () => {
    const sim = group(['distro']);
    expect(e(sim).applications.length).toBeGreaterThan(0);
    const a = apply(sim);
    expect(sim.distro.interest(a, 0.1, 'small')).toBeGreaterThan(sim.distro.interest(a, 0.3, 'small'));
    expect(sim.dispatch('offerDistro', { applicationId: a.id, cut: 0.3, advance: 'none' })).toEqual(ok);
    expect(e(sim).clients).toHaveLength(0);
    expect(sim.dispatch('offerDistro', { applicationId: a.id, cut: 0.1, advance: 'none' }).ok).toBe(false); // one try
  });

  it('pays your cut and the advance back on the 1st', () => {
    const sim = group(['distro']);
    const a = apply(sim);
    const before = e(sim).cash;
    expect(sim.dispatch('offerDistro', { applicationId: a.id, cut: 0.15, advance: 'small' })).toEqual(ok);
    const c = e(sim).clients[0]!;
    expect(before - e(sim).cash).toBe(c.advance);
    expect(c.owed).toBe(sim.distro.advanceFor(a, 'small'));
    c.pending = dollars(1_000);
    c.monthly = 0;
    c.growth = -0.12;
    const owed = c.owed;
    const month = sim.empire.thisMonth();
    while (sim.empire.thisMonth() === month) nextDay(sim);
    const back = owed - c.owed;
    expect(c.earned).toBeGreaterThanOrEqual(dollars(150));
    expect(back).toBeGreaterThan(dollars(800));
    expect(sim.empire.results(month).distro.in).toBeCloseTo(c.earned + back, -1);
  });

  it('stops the BeeMI fee for your own label', () => {
    const sim = group();
    expect(sim.distro.labelFee()).toBe(0.15);
    sim.dispatch('startCompany', { company: 'distro' });
    expect(sim.distro.labelFee()).toBe(0);
  });

  it('lets go of artists who sign somewhere, and gets the advance back', () => {
    const sim = group(['distro']);
    const p = artist(sim, { fame: 28 });
    const a = apply(sim, { kind: 'artist', personId: p.id, name: p.name, monthly: CLIENTS.artistMonthly(p.fame) });
    expect(sim.dispatch('offerDistro', { applicationId: a.id, cut: 0.1, advance: 'big' })).toEqual(ok);
    p.label = YOUR_LABEL;
    nextDay(sim);
    expect(e(sim).clients).toHaveLength(0);
    expect(e(sim).ledger.some((t) => t.description === `Paid back: ${p.name}` && t.amount > 0)).toBe(true);
  });

  it('is full at some point, and a better platform makes room', () => {
    const sim = group(['distro']);
    const a = apply(sim);
    e(sim).clients = Array.from({ length: sim.distro.pipes().clients }, (_, i) => ({ id: i + 50, kind: 'label', name: `L${i}`, genre: 'pop', personId: null, monthly: 0, growth: 0, cut: 0.1, advance: 0, owed: 0, earned: 0, mood: 60, sinceDay: 1, endsDay: 999, pending: 0 }));
    expect(sim.distro.offerBlocker(a, 'none')).toContain('full');
    expect(sim.dispatch('upgradePipes', {})).toEqual(ok);
    expect(sim.distro.offerBlocker(a, 'none')).toBeNull();
  });
});

describe('publishing', () => {
  const brief = (sim: Simulation, over: Partial<Brief> = {}): Brief => {
    const w = sim.publishing.works()[0]!;
    const b: Brief = { id: 900, kind: 'show', client: 'Harbor Lights', scene: 'the chase', genre: w.genre, mood: w.mood, quality: 1, fee: dollars(3_000), untilDay: today(sim) + 10, pitch: null, ...over };
    e(sim).briefs = [b];
    return b;
  };
  const rigDice = (sim: Simulation, state: number) => { e(sim).rng = { seed: 1, get state() { return state; }, set state(_) { /* stuck */ } }; };

  it('knows the feeling of a song and matches it to a brief', () => {
    const sim = group(['publishing']);
    expect(moodOf('trap', 'Midnight')).toBe(moodOf('trap', 'Midnight'));
    const w = sim.publishing.works()[0]!;
    const b = brief(sim);
    expect(sim.publishing.match(b, w)).toBe(100);
    expect(sim.publishing.match({ ...b, quality: 100 }, w)).toBeLessThan(100);
    expect(sim.publishing.match({ ...b, genre: b.genre === 'pop' ? 'trap' : 'pop' }, w)).toBe(100 - SYNC.match.genre);
  });

  it('pays the fee for a win and lets the song rest', () => {
    const sim = group(['publishing']);
    const b = brief(sim);
    const w = sim.publishing.options(b)[0]!.work;
    expect(sim.dispatch('pitchBrief', { briefId: b.id, ref: w.ref })).toEqual(ok);
    expect(sim.dispatch('pitchBrief', { briefId: b.id, ref: w.ref }).ok).toBe(false);
    rigDice(sim, LOW);
    const before = e(sim).cash;
    b.pitch!.answerDay = today(sim) + 1;
    nextDay(sim);
    expect(e(sim).placements.at(-1)).toMatchObject({ won: true, fee: b.fee });
    expect(e(sim).cash - before).toBeGreaterThanOrEqual(b.fee - dollars(1_200));
    expect(e(sim).resting[refKey(w.ref)]).toBeGreaterThan(today(sim) + 80);
  });

  it('never pitches a beat you sold for good', () => {
    const sim = group(['publishing']);
    const beat = sim.state.studio.beats[0]!;
    sim.beathub.listing(beat.id)!.status = 'soldExclusive';
    expect(sim.publishing.works().some((w) => w.ref.kind === 'beat' && w.ref.id === beat.id)).toBe(false);
  });
});

describe('management and merch', () => {
  const managed = (sim: Simulation, over: Partial<Person> = {}, bond = 80): { p: Person; m: Managed } => {
    const p = artist(sim, { fame: 35, ...over });
    Object.assign(sim.relations.contact(p.id), { bond, known: true });
    expect(sim.dispatch('askToManage', { personId: p.id, cut: 0.15 })).toEqual(ok);
    return { p, m: sim.mgmt.managerOf(p.id)! };
  };

  it('takes people who trust you, and stars only with a name', () => {
    const sim = group(['mgmt']);
    const { m } = managed(sim);
    expect(m.jobs).toHaveLength(1);
    const p = artist(sim, { fame: 80 });
    Object.assign(sim.relations.contact(p.id), { bond: 60, known: true });
    expect(sim.dispatch('askToManage', { personId: p.id, cut: 0.15 })).toEqual(ok);
    expect(sim.mgmt.managerOf(p.id)).toBeUndefined();
    expect(sim.mgmt.askBlocker(p)).toContain('said no');
  });

  it('gives you your cut of a job and tires them out', () => {
    const sim = group(['mgmt']);
    const { m } = managed(sim);
    const job = m.jobs[0]!;
    const before = e(sim).cash;
    const tired = m.tired;
    expect(sim.dispatch('answerJob', { managedId: m.id, jobId: job.id, answer: 'yes' })).toEqual(ok);
    expect(e(sim).cash - before).toBe(Math.round(job.fee * 0.15));
    expect(m.tired).toBe(tired + JOBS[job.kind].tires);
    m.tired = MGMT.burnt;
    m.jobs = [job];
    expect(sim.dispatch('answerJob', { managedId: m.id, jobId: job.id, answer: 'yes' }).ok).toBe(false);
  });

  it('lets you push once', () => {
    const sim = group(['mgmt']);
    const { m } = managed(sim);
    const job = m.jobs[0]!;
    const fee = job.fee;
    sim.dispatch('answerJob', { managedId: m.id, jobId: job.id, answer: 'push' });
    if (m.jobs.includes(job)) {
      expect(job.fee).toBeGreaterThan(fee);
      expect(sim.dispatch('answerJob', { managedId: m.id, jobId: job.id, answer: 'push' }).ok).toBe(false);
    } else expect(m.jobs).toHaveLength(0);
  });

  it('sells merch week by week until it is gone or old', () => {
    const sim = group(['mgmt']);
    const { p } = managed(sim, { fame: 45 });
    const cost = sim.mgmt.merchCost('tee', 50);
    const before = e(sim).cash;
    expect(sim.dispatch('orderMerch', { personId: p.id, item: 'tee', size: 50, price: dollars(30) })).toEqual(ok);
    expect(before - e(sim).cash).toBe(cost);
    const d = e(sim).drops[0]!;
    nextDay(sim, 15);
    expect(d.left).toBeLessThan(50);
    expect(d.revenue).toBe((50 - d.left) * Math.round(dollars(30) * (1 - MERCH_RULES.artistShare)));
    nextDay(sim, 75);
    expect(e(sim).drops).toHaveLength(0);
  });
});

describe('the club', () => {
  it('is rented on The Strip, one at a time, and the gear comes along', () => {
    const sim = club();
    expect(e(sim).ledger.at(-1)!.amount).toBe(-CLUBS.backRoom.rent * CLUB.depositWeeks);
    expect(sim.dispatch('buyRig', { slot: 'sound' })).toEqual(ok);
    expect(sim.dispatch('takeClub', { site: 'velvet', how: 'rent' })).toEqual(ok);
    expect(sim.club.site()!.id).toBe('velvet');
    expect(e(sim).club.rig.sound).toBe(1);
    expect(sim.dispatch('leaveClub', {})).toEqual(ok);
    expect(sim.club.site()).toBeNull();
  });

  it('plans shows on weekends and sells more with fair prices and promo', () => {
    const sim = club();
    const p = artist(sim, { fame: 32 });
    const plan = { festival: false, day: sim.club.dates()[0]!, acts: [p], ticket: dollars(10), promo: 0, stage: 0 };
    expect(sim.club.demand({ ...plan, promo: dollars(600) })).toBeGreaterThan(sim.club.demand(plan));
    expect(sim.club.demand({ ...plan, ticket: dollars(100) })).toBeLessThan(sim.club.demand(plan) * 0.2);
    expect(sim.dispatch('planShow', { day: today(sim) + 1, acts: [p.id], ticket: dollars(10), promo: 0 }).ok).toBe(false);
    const booked = show(sim).p;
    expect(sim.dispatch('planShow', { day: sim.club.dates().find((d) => d > today(sim) + 10)!, acts: [booked.id], ticket: dollars(10), promo: 0 }).ok).toBe(false); // same artist too soon
  });

  it('keeps big names away from a small room', () => {
    const sim = club();
    const star = artist(sim, { fame: 85 });
    expect(sim.club.acts(false, sim.club.dates()[0]).find((a) => a.person === star)!.no).toBeTruthy();
  });

  it('lets you be there: four moments, then the money', () => {
    const sim = club();
    const { p, day } = show(sim);
    expect(sim.dispatch('startNight', {}).ok).toBe(false);
    goTo(sim, day, 20);
    expect(sim.dispatch('startNight', {}).ok).toBe(false); // not in the club
    sim.city.moveTo('backRoom', 'door');
    expect(sim.club.scene()).toMatchObject({ act: { id: p.id } });
    expect(sim.dispatch('startNight', {})).toEqual(ok);
    let n = 0;
    while (sim.club.moment()) {
      const o = sim.club.moment()!.options.at(-1)!;
      expect(sim.dispatch('playNight', { optionId: o.id })).toEqual(ok);
      n += 1;
    }
    expect(n).toBe(NIGHT.moments);
    const before = e(sim).cash;
    expect(sim.dispatch('endNight', {})).toEqual(ok);
    const r = e(sim).club.reports.at(-1)!;
    expect(r).toMatchObject({ there: true, name: p.name });
    expect(e(sim).cash - before).toBe(r.tickets + r.bar - CLUBS.backRoom.night);
    expect(r.guests).toBeLessThanOrEqual(150);
    expect(sim.club.tonight()).toBeNull();
  });

  it('runs without you when you stay home', () => {
    const sim = club();
    const { day } = show(sim);
    goTo(sim, day + 1, 8);
    expect(e(sim).club.reports.at(-1)).toMatchObject({ there: false });
  });

  it('gives back half of the fees when you cancel', () => {
    const sim = club();
    show(sim);
    const s = e(sim).club.shows[0]!;
    const before = e(sim).cash;
    expect(sim.dispatch('cancelShow', { showId: s.id })).toEqual(ok);
    expect(e(sim).cash - before).toBe(Math.round(s.acts[0]!.fee * 0.5));
  });

  it('loses the lease after three missed weeks', () => {
    const sim = club();
    e(sim).cash = 0;
    for (let i = 0; i < 4 && sim.club.site(); i++) {
      until(sim, (t) => t.weekdayIndex === 1);
      e(sim).cash = 0;
    }
    expect(sim.club.site()).toBeNull();
  });

  it('opens the festival after three full houses, with one of its own moments', () => {
    const sim = club();
    expect(sim.club.festivalBlocker()).toContain('Fill your club');
    e(sim).club.soldOut = FESTIVAL.needs;
    e(sim).cash = dollars(500_000);
    expect(sim.club.festivalBlocker()).toBeNull();
    const day = sim.club.dates(true)[0]!;
    expect(toCalendar((day - 1) * MINUTES_PER_DAY).weekdayIndex).toBe(6);
    const acts = sim.club.acts(true, day).filter((a) => !a.no && a.person.fame < 60).slice(0, FESTIVAL.acts).map((a) => a.person.id);
    expect(sim.dispatch('planFestival', { day, acts, ticket: dollars(50), promo: dollars(10_000), stage: 0 })).toEqual(ok);
    goTo(sim, day, 20);
    sim.city.moveTo('strip', 'busStop');
    expect(sim.dispatch('startNight', {})).toEqual(ok);
    expect(e(sim).club.live!.moments.filter((id) => NIGHT_MOMENTS.find((m) => m.id === id)!.festival)).toHaveLength(1);
    while (sim.club.moment()) sim.dispatch('playNight', { optionId: sim.club.moment()!.options.at(-1)!.id });
    expect(sim.dispatch('endNight', {})).toEqual(ok);
    expect(sim.club.festivalBlocker()).toContain('break');
  });
});

describe('directors', () => {
  it('get hired from the list, paid on Monday, and leave when they are not', () => {
    const sim = group(['distro']);
    until(sim, (t) => t.weekdayIndex === 1);
    const d = e(sim).applicants.find((x) => x.role === 'distro')!;
    expect(sim.dispatch('hireDirector', { directorId: d.id })).toEqual(ok);
    expect(sim.directors.of('distro')).toBe(d);
    until(sim, (t) => t.weekdayIndex === 1);
    expect(e(sim).ledger.some((t) => t.book === 'wages' && t.unit === 'distro')).toBe(true);
    e(sim).cash = 0;
    until(sim, (t) => t.weekdayIndex === 1);
    expect(sim.directors.of('distro')).toBeUndefined();
  });

  it('do the work: clients sign, songs are pitched, jobs are taken and shows are planned', () => {
    const sim = group(['distro', 'publishing', 'mgmt']);
    e(sim).cash = dollars(300_000);
    sim.city.moveTo('strip', 'busStop');
    sim.dispatch('takeClub', { site: 'backRoom', how: 'rent' });
    const p = artist(sim, { fame: 40 });
    Object.assign(sim.relations.contact(p.id), { bond: 90, known: true });
    sim.dispatch('askToManage', { personId: p.id, cut: 0.15 });
    until(sim, (t) => t.weekdayIndex === 1);
    for (const role of ['distro', 'publishing', 'mgmt', 'club'] as const) {
      const d = e(sim).applicants.find((x) => x.role === role)!;
      d.skill = 90;
      expect(sim.dispatch('hireDirector', { directorId: d.id })).toEqual(ok);
    }
    sim.dispatch('setDirectorRule', { role: 'publishing', rule: 'bold' });
    nextDay(sim, 60);
    expect(e(sim).clients.length).toBeGreaterThan(1);
    expect(e(sim).placements.length).toBeGreaterThan(1);
    expect(sim.mgmt.managerOf(p.id)!.made).toBeGreaterThan(0);
    expect(e(sim).club.reports.length).toBeGreaterThan(1);
  });
});

it('old saves get an empty group', () => {
  const sim = newSim();
  const old = JSON.parse(JSON.stringify(sim.state));
  delete old.empire;
  const state = migrate({ ...old, version: 14 }) as typeof sim.state;
  expect(state.empire.foundedDay).toBeNull();
  const back = new Simulation(state);
  nextDay(back, 8);
  expect(back.empire.active()).toBe(false);
});

it('the debug button gives you everything at once', () => {
  const sim = newSim();
  expect(sim.dispatch('debugEmpire', {})).toEqual(ok);
  expect(sim.club.tonight()).not.toBeNull();
  expect(e(sim).managed.length).toBeGreaterThan(0);
  expect(sim.empire.alerts().length).toBeGreaterThan(0);
  expect(TICKETS).toContain(e(sim).club.shows[0]!.ticket);
});
