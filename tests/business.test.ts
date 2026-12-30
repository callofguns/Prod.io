import { describe, expect, it } from 'vitest';
import { newSim, nextDay, now, skip, today } from './helpers/people';
import { dollars } from '../src/sim/core/money';
import { toCalendar } from '../src/sim/core/time';
import { EQUIPMENT, EQUIPMENT_SLOTS, PROPERTY, SITES, SITE_IDS, STAFF, type SiteId } from '../src/content/business';
import { AREAS } from '../src/content/city';
import { migrate } from '../src/save/migrations';
import { createNewGameState } from '../src/sim/core/state';
import { SESSION } from '../src/content/sessions';
import type { Simulation } from '../src/sim/Simulation';
import type { Worker } from '../src/sim/business';

function rich(cash = 60_000, seed = 1): Simulation {
  const sim = newSim(seed);
  sim.economy.record(dollars(cash), 'Gift', 'income');
  return sim;
}
function rent(sim: Simulation, site: SiteId = 'dock'): void {
  sim.city.moveTo('realty', 'door');
  expect(sim.dispatch('takeSite', { site, how: 'rent' })).toEqual({ ok: true });
}
/** An engineer on the team, whoever applied. */
function engineer(sim: Simulation, over: Partial<Worker> = {}): Worker {
  const w = sim.state.business.applicants.find((a) => a.role === 'engineer')!;
  expect(sim.dispatch('hire', { workerId: w.id })).toEqual({ ok: true });
  return Object.assign(sim.state.business.staff.find((x) => x.id === w.id)!, over);
}
const toHour = (sim: Simulation, hour: number) => skip(sim, ((hour * 60 - (now(sim) % 1440) + 1440) % 1440) || 1440);
const cash = (sim: Simulation) => sim.state.player.cash;

describe('the building', () => {
  it('is rented at the agency for a two week deposit', () => {
    const sim = rich();
    expect(sim.dispatch('takeSite', { site: 'dock', how: 'rent' }).ok).toBe(false);
    const before = cash(sim);
    rent(sim);
    expect(before - cash(sim)).toBe(SITES.dock.rent * PROPERTY.depositWeeks);
    expect(sim.property.isMine('dock')).toBe(true);
    expect(sim.city.enterBlocker('dock')).toBeNull();
    expect(sim.city.enterBlocker('foundry')).toMatch(/Not yours/);
  });

  it('needs the money, and a decent credit score for a mortgage', () => {
    const poor = newSim();
    poor.state.player.cash = dollars(100);
    poor.city.moveTo('realty', 'door');
    expect(poor.dispatch('takeSite', { site: 'dock', how: 'rent' }).ok).toBe(false);
    const sim = rich();
    sim.city.moveTo('realty', 'door');
    sim.state.finance.credit = PROPERTY.mortgage.minCredit - 1;
    expect(sim.dispatch('takeSite', { site: 'dock', how: 'mortgage' }).ok).toBe(false);
    sim.state.finance.credit = 700;
    expect(sim.dispatch('takeSite', { site: 'dock', how: 'mortgage' }).ok).toBe(true);
    const m = sim.property.mortgage()!;
    expect(m.balance).toBe(SITES.dock.price * 0.75);
    expect(m.minMonthlyPayment).toBeGreaterThan(dollars(250));
    expect(m.minMonthlyPayment).toBeLessThan(SITES.dock.rent * 4);
  });

  it('charges rent for the days since the last payment, on Mondays', () => {
    const sim = rich();
    nextDay(sim, 2); // Wednesday
    rent(sim);
    nextDay(sim, 6);
    const paid = sim.state.finance.ledger.filter((t) => t.description === 'Rent, The Loading Dock');
    expect(paid.map((t) => -t.amount)).toEqual([Math.round((SITES.dock.rent * 5) / 7)]);
  });

  it('gives the deposit back when you leave', () => {
    const sim = rich();
    rent(sim);
    const before = cash(sim);
    expect(sim.dispatch('leaveSite', {})).toEqual({ ok: true });
    expect(cash(sim) - before).toBe(SITES.dock.rent * PROPERTY.depositWeeks);
    expect(sim.property.site()).toBeNull();
  });

  it('moves you up with your equipment, staff and reviews', () => {
    const sim = rich();
    rent(sim);
    sim.dispatch('buyEquipment', { slot: 'mics' });
    engineer(sim);
    sim.state.business.reviews.push({ artistId: 1, artist: 'X', stars: 5, text: 'Good', day: 1 });
    rent(sim, 'brickhouse');
    expect(sim.state.business).toMatchObject({ lease: { site: 'brickhouse', tenure: 'rent' }, equipment: { mics: 1 } });
    expect(sim.state.business.staff).toHaveLength(1);
    expect(sim.state.business.reviews).toHaveLength(1);
  });

  it('lets a tenant buy the place, and sells it for a fee', () => {
    const sim = rich(100_000);
    rent(sim);
    expect(sim.dispatch('takeSite', { site: 'dock', how: 'buy' })).toEqual({ ok: true });
    expect(sim.state.business.lease).toMatchObject({ tenure: 'own', deposit: 0 });
    const before = cash(sim);
    sim.dispatch('leaveSite', {});
    expect(cash(sim) - before).toBe(Math.round(SITES.dock.price * 0.94));
  });

  it('pays off the mortgage when you sell', () => {
    const sim = rich();
    sim.city.moveTo('realty', 'door');
    sim.state.finance.credit = 750;
    sim.dispatch('takeSite', { site: 'dock', how: 'mortgage' });
    const owed = sim.property.mortgage()!.balance;
    const before = cash(sim);
    sim.dispatch('leaveSite', {});
    expect(cash(sim) - before).toBe(Math.round(SITES.dock.price * 0.94) - owed);
    expect(sim.property.mortgage()).toBeUndefined();
  });

  it('is taken away after three missed rents, but the equipment stays yours', () => {
    const sim = rich();
    rent(sim);
    sim.dispatch('buyEquipment', { slot: 'desk' });
    sim.city.moveTo('dock', 'door');
    for (let i = 0; i < 22; i++) {
      sim.state.player.cash = 0;
      nextDay(sim);
    }
    expect(sim.state.business.lease).toBeNull();
    expect(sim.state.business.equipment.desk).toBe(1);
    expect(sim.city.area()).toBe('arts');
  });

  it('sounds better with every step', () => {
    const sim = rich(400_000);
    rent(sim);
    let last = sim.property.sound();
    for (const slot of EQUIPMENT_SLOTS) {
      while (sim.property.next(slot)) {
        expect(sim.dispatch('buyEquipment', { slot })).toEqual({ ok: true });
        expect(sim.property.sound()).toBeGreaterThan(last);
        last = sim.property.sound();
      }
    }
    rent(sim, 'foundry');
    expect(sim.property.sound()).toBe(100);
    expect(sim.property.shine()).toBe(1);
  });

  it('sounds worse while something is broken, and a manager gets it fixed', () => {
    const sim = rich();
    rent(sim);
    sim.dispatch('buyEquipment', { slot: 'mics' });
    const good = sim.property.sound();
    sim.state.business.broken = ['mics'];
    expect(sim.property.sound()).toBe(good - EQUIPMENT.mics.levels[1]!.sound);
    expect(sim.dispatch('repairEquipment', { slot: 'mics' })).toEqual({ ok: true });
    expect(sim.property.sound()).toBe(good);
  });

  it('makes your beats a little better when you make them there', () => {
    const sim = rich();
    rent(sim);
    for (const slot of EQUIPMENT_SLOTS) sim.dispatch('buyEquipment', { slot });
    sim.city.moveTo('apartment', 'door');
    expect(sim.property.beatFactor()).toBe(1);
    sim.city.moveTo('dock', 'door');
    expect(sim.property.beatFactor()).toBeGreaterThan(1);
    expect(sim.property.beatFactor()).toBeLessThan(1.06);
  });

  it('has an area to walk into for every building', () => {
    for (const id of SITE_IDS) expect(AREAS[id].name).toBe(SITES[id].name);
  });
});

describe('bookings', () => {
  it('fill tomorrow in the evening, inside opening hours and one per room', () => {
    const sim = rich(200_000);
    rent(sim, 'foundry');
    for (let i = 0; i < 3; i++) engineer(sim);
    for (let d = 0; d < 10; d++) {
      toHour(sim, 20);
      const { open, close } = sim.bookings.hoursOpen();
      const list = sim.bookings.upcoming().filter((b) => b.status === 'booked');
      for (const b of list) {
        const day = b.start - (b.start % 1440);
        expect(b.start).toBeGreaterThanOrEqual(day + open * 60);
        expect(b.start + b.hours * 60).toBeLessThanOrEqual(day + close * 60);
        for (const o of list) {
          if (o === b || o.start >= b.start + b.hours * 60 || b.start >= o.start + o.hours * 60) continue;
          expect(o.room).not.toBe(b.room);
          expect(o.workerId).not.toBe(b.workerId);
        }
      }
      nextDay(sim);
    }
    expect(sim.state.business.done).toBeGreaterThan(12);
  });

  it('are run by an engineer, pay you and leave a review', () => {
    const sim = rich();
    rent(sim);
    engineer(sim);
    nextDay(sim, 5);
    const b = sim.state.business;
    expect(b.done).toBeGreaterThan(1);
    expect(b.reviews).toHaveLength(b.done);
    expect(sim.bookings.week().income).toBeGreaterThan(0);
    const income = sim.state.finance.ledger.filter((t) => t.category === 'income' && t.description.startsWith(b.name));
    expect(income).toHaveLength(b.done);
  });

  it('need you when there is no engineer', () => {
    const sim = rich();
    rent(sim);
    while (!sim.state.business.bookings.length) toHour(sim, 20);
    const b = sim.state.business.bookings[0]!;
    expect(b.workerId).toBeNull();
    skip(sim, b.start - now(sim));
    expect(b.status).toBe('waiting');
    expect(sim.dispatch('runBooking', { bookingId: b.id }).ok).toBe(false); // you're not there
    sim.city.moveTo('dock', 'door');
    expect(sim.bookings.inRooms().map((r) => r.booking)).toEqual([b]);
    const skill = sim.state.player.skills.vocalEngineering;
    expect(sim.actions.list(`client${b.room}`)[0]).toMatchObject({ id: 'run', label: 'Run the session' });
    expect(sim.dispatch('performAction', { objectId: `client${b.room}`, actionId: 'run' })).toEqual({ ok: true });
    expect(sim.state.activity?.kind).toBe('engineering');
    skip(sim, b.hours * 60);
    expect(sim.state.activity).toBeNull();
    expect(sim.state.business.done).toBe(1);
    expect(sim.state.player.skills.vocalEngineering).toBeGreaterThan(skill);
    expect(sim.relations.find(b.artistId)?.known).toBe(true);
  });

  it('end in a bad review when nobody shows up', () => {
    const sim = rich();
    rent(sim);
    while (!sim.state.business.bookings.length) toHour(sim, 20);
    const b = sim.state.business.bookings[0]!;
    skip(sim, b.start - now(sim) + 50);
    expect(sim.state.business.reviews).toMatchObject([{ stars: 1 }]);
    expect(sim.state.business.done).toBe(0);
  });

  it('only come to the engineers when you switch yourself off', () => {
    const sim = rich();
    rent(sim);
    sim.dispatch('setSelfRun', { on: false });
    nextDay(sim, 4);
    expect(sim.state.business.done).toBe(0);
    expect(sim.state.business.reviews).toHaveLength(0);
    expect(sim.bookings.week().turnedAway).toBeGreaterThan(0);
  });

  it('get fewer as the price climbs, and stars pull people in', () => {
    const sim = rich();
    rent(sim);
    const at = (rate: number) => {
      sim.dispatch('setStudioRate', { rate: dollars(rate) });
      return sim.bookings.interest();
    };
    expect(at(15)).toBeGreaterThan(at(30));
    expect(at(30)).toBeGreaterThan(at(60));
    const normal = at(25);
    for (let i = 0; i < 20; i++) sim.state.business.reviews.push({ artistId: 1, artist: 'X', stars: 5, text: '', day: 1 });
    expect(sim.bookings.interest()).toBeGreaterThan(normal * 1.2);
  });

  it('leave a room free for your own session', () => {
    const sim = rich();
    rent(sim);
    engineer(sim);
    const p = sim.industry.artists().find((x) => x.active && sim.sessions.placeFor(x) === 'own')!;
    const at = now(sim) - (now(sim) % 1440) + 1440 + 15 * 60;
    expect(sim.bookings.roomFor(at)).toBe(true);
    expect(sim.sessions.book(p, at)).toBeNull();
    toHour(sim, 20);
    for (const b of sim.state.business.bookings) {
      const apart = b.start >= at + SESSION.hours * 60 + SESSION.late || b.start + b.hours * 60 <= at - SESSION.early;
      expect(apart).toBe(true);
    }
  });
});

describe('your own sessions', () => {
  it('happen in your studio for free and sound better there', () => {
    const sim = rich();
    rent(sim);
    for (const slot of EQUIPMENT_SLOTS) sim.dispatch('buyEquipment', { slot });
    expect(sim.property.sessionQuality()).toBeGreaterThan(2);
    sim.city.moveTo('dock', 'door');
    expect(sim.dispatch('debugSession', {})).toEqual({ ok: true });
    expect(sim.sessions.here()?.place).toBe('own');
    const before = cash(sim);
    expect(sim.dispatch('startSession', { beatId: 1, room: 'own' })).toEqual({ ok: true });
    expect(cash(sim)).toBe(before);
  });

  it('move elsewhere when you give the studio up', () => {
    const sim = rich();
    rent(sim);
    const p = sim.industry.artists().find((x) => x.active && sim.sessions.placeFor(x) === 'own')!;
    sim.sessions.book(p, now(sim) + 2000);
    expect(sim.state.relations.bookings[0]!.place).toBe('own');
    sim.dispatch('leaveSite', {});
    expect(sim.state.relations.bookings[0]!.place).not.toBe('own');
  });
});

describe('staff', () => {
  it('apply every week and get paid on Mondays', () => {
    const sim = rich();
    rent(sim);
    expect(sim.state.business.applicants).toHaveLength(STAFF.applicants);
    const w = engineer(sim);
    nextDay(sim, 7);
    skip(sim, 120); // payday is at 9:00
    const pay = sim.state.finance.ledger.filter((t) => t.description.startsWith(`Pay: ${w.name}`));
    expect(pay.map((t) => -t.amount)).toEqual([w.wage]);
  });

  it('get what you owe them when you let them go', () => {
    const sim = rich();
    rent(sim);
    const w = engineer(sim);
    nextDay(sim, 3);
    skip(sim, 12 * 60); // nobody is recording at night
    sim.state.business.bookings = [];
    const before = cash(sim);
    const days = today(sim) - w.paidDay;
    expect(sim.dispatch('fire', { workerId: w.id })).toEqual({ ok: true });
    expect(before - cash(sim)).toBe(Math.round((w.wage * days) / 7));
    expect(sim.state.business.staff).toHaveLength(0);
  });

  it('quit when you cannot pay', () => {
    const sim = rich();
    rent(sim);
    engineer(sim);
    for (let i = 0; i < 8; i++) {
      sim.state.player.cash = 0;
      nextDay(sim);
    }
    expect(sim.state.business.staff).toHaveLength(0);
  });

  it('cannot be more than the building holds', () => {
    const sim = rich();
    rent(sim);
    engineer(sim);
    engineer(sim);
    const third = sim.state.business.applicants.find((a) => a.role === 'engineer')!;
    expect(sim.dispatch('hire', { workerId: third.id }).ok).toBe(false);
  });

  it('a manager brings in more people and can set the price', () => {
    const sim = rich();
    rent(sim);
    expect(sim.dispatch('setAutoRate', { on: true }).ok).toBe(false);
    const before = sim.bookings.interest();
    const m = sim.state.business.applicants.find((a) => a.role === 'manager')!;
    expect(sim.dispatch('hire', { workerId: m.id })).toEqual({ ok: true });
    expect(sim.bookings.interest()).toBeGreaterThan(before);
    sim.dispatch('setStudioRate', { rate: dollars(175) });
    expect(sim.dispatch('setAutoRate', { on: true })).toEqual({ ok: true });
    expect(sim.bookings.priceWord()).toBe('Fair');
  });

  it('a better engineer gets better stars', () => {
    const average = (skill: number) => {
      const sim = rich(60_000, 5);
      rent(sim);
      engineer(sim, { skill });
      nextDay(sim, 14);
      const { reviews } = sim.state.business;
      return reviews.reduce((s, r) => s + r.stars, 0) / reviews.length;
    };
    expect(average(85)).toBeGreaterThan(average(15) + 0.7);
  });
});

describe('packs', () => {
  const make = (sim: Simulation, kind: 'drums' | 'samples' = 'drums', beatIds = [1, 2, 3]) => sim.dispatch('makePack', { kind, beatIds, title: 'Rust Kit' });

  it('are cut from your beats in an afternoon', () => {
    const sim = rich();
    expect(make(sim)).toEqual({ ok: true });
    expect(sim.state.activity?.kind).toBe('packing');
    skip(sim, 240);
    expect(sim.state.activity).toBeNull();
    expect(sim.state.packs.packs).toMatchObject([{ title: 'Rust Kit', kind: 'drums', beatIds: [1, 2, 3], listed: true }]);
    expect(sim.packs.beats('drums').map((b) => b.id)).toEqual([4]);
    expect(sim.packs.beats('samples')).toHaveLength(4);
  });

  it('need three free beats, a name, and a desk of your own', () => {
    const sim = rich();
    expect(make(sim, 'drums', [1, 2]).ok).toBe(false);
    expect(make(sim, 'drums', [1, 2, 99]).ok).toBe(false);
    expect(make(sim, 'drums', [1, 1, 1]).ok).toBe(false);
    expect(sim.dispatch('makePack', { kind: 'drums', beatIds: [1, 2, 3], title: ' ' }).ok).toBe(false);
    sim.city.moveTo('cafe', 'door');
    expect(make(sim).ok).toBe(false);
  });

  it('get better with Sound Design', () => {
    const sim = rich();
    const before = sim.packs.estimate([1, 2, 3]);
    sim.state.player.skills.soundDesign += 40;
    expect(sim.packs.estimate([1, 2, 3])).toBeGreaterThan(before + 10);
  });

  it('sell for the usual fee, and not while they are off the store', () => {
    const sim = rich();
    make(sim);
    skip(sim, 240);
    const p = sim.state.packs.packs[0]!;
    p.quality = 80;
    nextDay(sim, 40);
    expect(p.sales).toBeGreaterThan(2);
    expect(p.revenue).toBeLessThan(p.sales * p.price);
    sim.dispatch('listPack', { packId: p.id, on: false });
    const { sales } = p;
    nextDay(sim, 20);
    expect(p.sales).toBe(sales);
  });
});

describe('getting around', () => {
  it('takes longer to go two districts over', () => {
    const sim = rich();
    sim.city.moveTo('eastside', 'home');
    const minutes = (to: 'midtown' | 'arts', mode: 'bus' | 'ride' | 'walk') => {
      const q = sim.city.quote(to, mode);
      return 'error' in q ? -1 : q.minutes;
    };
    for (const mode of ['bus', 'ride', 'walk'] as const) expect(minutes('arts', mode)).toBeGreaterThan(minutes('midtown', mode));
    sim.city.moveTo('arts', 'curb');
    sim.dispatch('travel', { to: 'midtown', mode: 'walk' });
    skip(sim, 41);
    expect(sim.state.player.location).toMatchObject({ area: 'midtown', spawn: 'edgeEast' });
  });
});

it('upgrades a v12 save', () => {
  const save = structuredClone(createNewGameState(3)) as unknown as Record<string, unknown>;
  delete save.business;
  delete save.packs;
  const up = migrate({ ...save, version: 12 });
  expect(up.business).toMatchObject({ lease: null, staff: [], bookings: [] });
  expect(up.packs).toEqual({ packs: [], nextPackId: 1 });
  expect(toCalendar(up.clock.totalMinutes).day).toBe(1);
});
