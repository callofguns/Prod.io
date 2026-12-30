import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import { formatMoney, type Cents } from '../core/money';
import { nextFloat, nextInt, pick } from '../core/rng';
import { MINUTES_PER_DAY, MINUTES_PER_HOUR, formatClock, toCalendar } from '../core/time';
import type { ClientBooking, StudioDay, Worker } from '../business';
import type { Person } from '../industry';
import { BILLING_HOUR } from '../../content/living';
import { SESSION } from '../../content/sessions';
import { BRANDS } from '../../content/brands';
import {
  BOOKINGS, HOURS, NO_SHOW_REVIEWS, RATES, REVIEWS, ROLES, SOUND, STAFF, STAFF_FIRST, STAFF_LAST, type HoursId, type RoleId,
} from '../../content/business';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Running the studio: who books it, who works there and what people think of
 * it. Tomorrow is planned every evening; engineers run sessions, and you can
 * step in and run one yourself.
 */
export class BookingSystem implements System {
  readonly id = 'bookings';

  constructor(private sim: Simulation) {
    sim.handle('setStudioRate', ({ rate }) => {
      if (!RATES.includes(rate)) return fail('Pick one of the listed prices.');
      this.state.rate = rate;
      this.state.autoRate = false;
      return this.changed();
    });
    sim.handle('setStudioHours', ({ hours }) => {
      if (!HOURS.some((h) => h.id === hours)) return fail('Pick one of the opening hours.');
      this.state.hours = hours;
      return this.changed();
    });
    sim.handle('setSelfRun', ({ on }) => {
      this.state.selfRun = on;
      return this.changed();
    });
    sim.handle('setAutoRate', ({ on }) => {
      if (on && !this.manager()) return fail('You need a manager for that.');
      this.state.autoRate = on;
      if (on) this.adjustRate();
      return this.changed();
    });
    sim.handle('hire', ({ workerId }) => this.hire(workerId));
    sim.handle('fire', ({ workerId }) => this.fire(workerId));
    sim.handle('runBooking', ({ bookingId }) => this.run(bookingId));
    sim.handle('debugClients', () => {
      if (!this.sim.property.site()) return fail('You need a studio first.');
      const start = Math.floor(this.now / 60) * 60;
      const room = this.freeRoom(start, start + 180);
      if (room === null) return fail('Every room is taken.');
      this.add(this.client(), room, start, 3, null).status = 'waiting';
      return this.changed();
    });
    sim.events.on('minute', ({ totalMinutes }) => {
      if (this.state.bookings.length > 0) this.watch(totalMinutes);
    });
    sim.events.on('hour', ({ time, totalMinutes }) => {
      if (!this.sim.property.site()) return;
      if (time.hour === BOOKINGS.planHour) this.plan(time.day + 1);
      if (time.weekdayIndex === 1 && time.hour === BILLING_HOUR) this.monday(totalMinutes);
    });
  }

  private get state() {
    return this.sim.state.business;
  }

  private get now() {
    return this.sim.state.clock.totalMinutes;
  }

  // ---------- Queries ----------

  manager(): Worker | undefined {
    return this.state.staff.find((w) => w.role === 'manager');
  }

  engineers(): Worker[] {
    return this.state.staff.filter((w) => w.role === 'engineer');
  }

  running(): ClientBooking[] {
    return this.state.bookings.filter((b) => b.status !== 'booked');
  }

  /** Artists standing in your studio because you said you'd run their session. */
  waitingForYou(): number {
    return this.state.bookings.filter((b) => b.status === 'waiting').length;
  }

  /** Everything still to come, soonest first. */
  upcoming(): ClientBooking[] {
    return [...this.state.bookings].sort((a, b) => a.start - b.start || a.room - b.room);
  }

  /** Average stars, 1-5. A new place starts a little below average. */
  stars(): number {
    const { stars, weight } = BOOKINGS.prior;
    const list = this.state.reviews;
    return (stars * weight + list.reduce((s, r) => s + r.stars, 0)) / (weight + list.length);
  }

  /** What artists would call a normal price here. */
  fairRate(): Cents {
    return Math.round(SOUND.fairRate(this.sim.property.sound()) * (0.76 + this.stars() * 0.07));
  }

  /** "Cheap", "Fair" or "Expensive": how your price comes across. */
  priceWord(rate = this.state.rate): string {
    const r = rate / Math.max(1, this.fairRate());
    return r < 0.7 ? 'Very cheap' : r < 0.9 ? 'Cheap' : r <= 1.15 ? 'Fair' : r <= 1.45 ? 'Expensive' : 'Way too expensive';
  }

  hoursOpen(id: HoursId = this.state.hours) {
    return HOURS.find((h) => h.id === id)!;
  }

  /** Artists looking for a room here per day, on average. */
  interest(): number {
    const site = this.sim.property.site();
    if (!site) return 0;
    const known = Math.min(1, BOOKINGS.startKnown + (1 - BOOKINGS.startKnown) * (this.state.done / BOOKINGS.knownAfter));
    const manager = 1 + ((this.manager()?.skill ?? 0) / 100) * STAFF.managerInterest;
    return BOOKINGS.interest * site.traffic * known * manager * BOOKINGS.priceFactor(this.state.rate, this.fairRate())
      * BOOKINGS.starFactor(this.stars()) * BOOKINGS.marketing(this.sim.state.player.skills.marketing);
  }

  /** Rent and wages every Monday. */
  weeklyCosts(): Cents {
    const site = this.sim.property.site();
    const rent = site && this.state.lease?.tenure === 'rent' ? site.rent : 0;
    return rent + this.state.staff.reduce((s, w) => s + w.wage, 0);
  }

  /** Totals of the last seven days. */
  week(): StudioDay {
    const today = toCalendar(this.now).day;
    const sum: StudioDay = { day: today, bookings: 0, income: 0, costs: 0, turnedAway: 0 };
    for (const d of this.state.history) {
      if (d.day <= today - 7) continue;
      sum.bookings += d.bookings;
      sum.income += d.income;
      sum.costs += d.costs;
      sum.turnedAway += d.turnedAway;
    }
    return sum;
  }

  worker(id: number | null): Worker | undefined {
    return id === null ? undefined : this.state.staff.find((w) => w.id === id);
  }

  /** Artists in your rooms right now, by room. */
  inRooms(): { booking: ClientBooking; person: Person }[] {
    return this.running().flatMap((booking) => {
      const person = this.sim.industry.person(booking.artistId);
      return person ? [{ booking, person }] : [];
    });
  }

  // ---------- Planning the next day ----------

  /** A room nobody uses then. Your own sessions take up a room too. */
  private freeRoom(from: number, to: number): number | null {
    const rooms = this.sim.property.site()?.rooms ?? 0;
    const free: number[] = [];
    for (let r = 0; r < rooms; r++) if (!this.state.bookings.some((b) => b.room === r && b.start < to && b.start + b.hours * 60 > from)) free.push(r);
    return free.length > this.yourSessions(from, to) ? free[0]! : null;
  }

  /** Sessions with your own artists in your studio around that time. */
  private yourSessions(from: number, to: number): number {
    const { bookings, live } = this.sim.state.relations;
    const early = SESSION.early;
    const long = SESSION.hours * 60 + SESSION.late;
    return bookings.filter((b) => b.place === 'own' && !b.meeting && b.at - early < to && b.at + long > from).length
      + (live?.place === 'own' && live.startedAt < to && live.startedAt + long > from ? 1 : 0);
  }

  /** Whether you can have an artist over in your studio at that time. */
  roomFor(at: number): boolean {
    return this.freeRoom(at - SESSION.early, at + SESSION.hours * 60 + SESSION.late) !== null;
  }

  /** Who can run a session then: an engineer with hours left, or null for you, or undefined for nobody. */
  private whoCan(from: number, hours: number): number | null | undefined {
    const to = from + hours * 60;
    const day = Math.floor(from / MINUTES_PER_DAY);
    const free = this.engineers().filter((w) => {
      const mine = this.state.bookings.filter((b) => b.workerId === w.id);
      const worked = mine.filter((b) => Math.floor(b.start / MINUTES_PER_DAY) === day).reduce((s, b) => s + b.hours, 0);
      return worked + hours <= BOOKINGS.engineerHours && !mine.some((b) => b.start < to && b.start + b.hours * 60 > from);
    }).sort((a, b) => b.skill - a.skill);
    if (free[0]) return free[0].id;
    const yours = this.state.bookings.some((b) => b.workerId === null && Math.floor(b.start / MINUTES_PER_DAY) === day);
    const elsewhere = this.sim.state.relations.bookings.some((b) => b.at - 60 < to && b.at + (SESSION.hours + 1) * 60 > from);
    return this.state.selfRun && !yours && !elsewhere ? null : undefined;
  }

  private client(): Person {
    const around = BOOKINGS.clientFame(this.sim.property.sound());
    const busy = new Set([...this.state.bookings.map((b) => b.artistId), this.sim.state.relations.beef?.id]);
    const list = this.sim.industry.artists().filter((p) => p.active && !busy.has(p.id));
    const weights = list.map((p) => Math.exp(-Math.abs(p.fame - around) / BOOKINGS.clientSpread) * (1 + this.sim.relations.bond(p.id) / 60));
    let roll = nextFloat(this.state.rng) * weights.reduce((a, b) => a + b, 0);
    return list[Math.max(0, weights.findIndex((w) => (roll -= w) < 0))]!;
  }

  private add(p: Person, room: number, start: number, hours: number, workerId: number | null): ClientBooking {
    const b: ClientBooking = { id: this.state.nextBookingId++, artistId: p.id, room, start, hours, workerId, status: 'booked', rate: this.state.rate };
    this.state.bookings.push(b);
    return b;
  }

  private plan(day: number): void {
    if (this.state.autoRate) this.adjustRate();
    const { rng } = this.state;
    const { open, close } = this.hoursOpen();
    const base = (day - 1) * MINUTES_PER_DAY;
    const interest = this.interest();
    const count = Math.floor(interest) + (nextFloat(rng) < interest % 1 ? 1 : 0) + (nextFloat(rng) < 0.25 ? 1 : 0) - (nextFloat(rng) < 0.25 ? 1 : 0);
    let away = 0;
    for (let i = 0; i < count; i++) {
      const hours = pick(rng, BOOKINGS.hours);
      // They have a time in mind, but most take another one if that is what you have.
      const starts = Array.from({ length: Math.max(0, close - open - hours + 1) }, (_, k) => base + (open + k) * 60).filter((s) => s > this.now + 60);
      const wish = nextInt(rng, 0, Math.max(0, starts.length - 1));
      const order = starts.map((s, k) => ({ s, d: Math.abs(k - wish) })).sort((a, b) => a.d - b.d).filter((x) => x.d <= 4);
      const slot = order.find(({ s }) => this.freeRoom(s, s + hours * 60) !== null && this.whoCan(s, hours) !== undefined);
      if (!slot) {
        away += 1;
        continue;
      }
      this.add(this.client(), this.freeRoom(slot.s, slot.s + hours * 60)!, slot.s, hours, this.whoCan(slot.s, hours)!);
    }
    if (away > 0) this.today(day).turnedAway += away;
    const yours = this.state.bookings.find((b) => b.workerId === null && Math.floor(b.start / MINUTES_PER_DAY) === day - 1);
    if (yours) this.sim.events.emit('notice', { text: `You run a session at your studio tomorrow at ${formatClock(toCalendar(yours.start))}.`, tone: 'info' });
    this.changed();
  }

  private adjustRate(): void {
    const goal = this.fairRate() * (this.week().turnedAway > 3 ? 1.15 : 1.02);
    this.state.rate = RATES.reduce((best, r) => (Math.abs(r - goal) < Math.abs(best - goal) ? r : best), RATES[0]!);
  }

  // ---------- During the day ----------

  private watch(now: number): void {
    let moved = false;
    for (const b of [...this.state.bookings]) {
      const end = b.start + b.hours * MINUTES_PER_HOUR;
      if (b.status === 'booked' && b.workerId === null && now === b.start - 60) {
        this.sim.events.emit('notice', { text: `${this.sim.industry.person(b.artistId)?.name ?? 'Someone'} booked your studio at ${formatClock(toCalendar(b.start))}. You run it.`, tone: 'info' });
      }
      // They come a little early to see you, unless someone is still in that room.
      const early = b.workerId === null && !this.running().some((o) => o.room === b.room) ? BOOKINGS.early : 0;
      if (b.status === 'booked' && now >= b.start - early) {
        b.status = b.workerId === null ? 'waiting' : 'running';
        moved = true;
      } else if (b.status === 'waiting' && now >= b.start + BOOKINGS.patience) {
        this.standUp(b);
        moved = true;
      } else if (b.status === 'running' && now >= end) {
        this.finish(b);
        moved = true;
      }
    }
    if (moved) this.changed();
  }

  /** Nobody opened the door for them. */
  private standUp(b: ClientBooking): void {
    this.remove(b);
    const p = this.sim.industry.person(b.artistId);
    if (!p) return;
    this.review(p, 1, pick(this.state.rng, NO_SHOW_REVIEWS));
    this.sim.relations.change(p.id, -5, 'Nobody was at your studio');
    this.sim.events.emit('notice', { text: `${p.name} waited at your studio and left. You never came.`, tone: 'bad' });
  }

  private finish(b: ClientBooking): void {
    this.remove(b);
    const a = this.sim.state.activity;
    const you = a?.kind === 'engineering' && a.bookingId === b.id;
    const { rng } = this.state;
    const p = this.sim.industry.person(b.artistId);
    const pay = b.rate * b.hours;
    const day = this.today(toCalendar(this.now - 1).day);
    day.bookings += 1;
    day.income += pay;
    this.state.done += 1;
    this.sim.economy.record(pay, `${this.state.name}: ${p?.name ?? 'session'}, ${b.hours} hours`, 'income');
    this.sim.skills.gain('management', BOOKINGS.xp.management);
    this.sim.skills.gain('business', BOOKINGS.xp.business);
    const skill = you ? this.sim.state.player.skills.vocalEngineering : (this.worker(b.workerId)?.skill ?? 20) * (1 + (this.sim.state.player.skills.management / 100) * STAFF.managementBoost);
    const luck = (nextFloat(rng) * 2 - 1) * BOOKINGS.starLuck;
    const stars = clamp(Math.round(BOOKINGS.stars(skill, this.sim.property.sound(), b.rate / this.fairRate()) + luck), 1, 5) as 1 | 2 | 3 | 4 | 5;
    if (p) this.review(p, stars, pick(rng, REVIEWS[stars]));
    if (!you) return;
    this.sim.state.activity = null;
    this.sim.skills.gain('vocalEngineering', BOOKINGS.xp.vocalEngineering * ((this.now - a.startedAt) / 60));
    if (p) {
      this.sim.relations.contact(p.id).known = true;
      this.sim.relations.change(p.id, stars >= 3 ? BOOKINGS.bond : -2, stars >= 3 ? 'You ran their session' : 'Their session at your studio went badly');
      this.sim.events.emit('notice', { text: `${p.name} gave you ${stars} star${stars === 1 ? '' : 's'}. ${formatMoney(pay)} earned.`, tone: stars >= 3 ? 'good' : 'bad' });
    }
    this.sim.events.emit('activityChanged', { activity: null });
  }

  private review(p: Person, stars: number, text: string): void {
    this.state.reviews.push({ artistId: p.id, artist: p.name, stars, text, day: toCalendar(this.now).day });
    if (this.state.reviews.length > BOOKINGS.reviewsKept) this.state.reviews.shift();
  }

  private remove(b: ClientBooking): void {
    this.state.bookings = this.state.bookings.filter((x) => x !== b);
  }

  /** Why you can't run this session yourself right now, or null. */
  runBlocker(b: ClientBooking): string | null {
    if (!this.sim.property.inside()) return 'Go to your studio first.';
    if (this.sim.activity.isBusy()) return 'You are busy.';
    if (b.status === 'booked') return `They come at ${formatClock(toCalendar(b.start))}.`;
    if (this.sim.state.needs.energy < BOOKINGS.minEnergy) return 'You are too tired to run a session.';
    return null;
  }

  private run(bookingId: number): CommandResult {
    const b = this.state.bookings.find((x) => x.id === bookingId);
    if (!b) return fail('That session is over.');
    const blocked = this.runBlocker(b);
    if (blocked) return fail(blocked);
    const p = this.sim.industry.person(b.artistId);
    b.status = 'running';
    this.sim.state.activity = { kind: 'engineering', startedAt: this.now, until: b.start + b.hours * MINUTES_PER_HOUR, bookingId: b.id, label: `Recording ${p?.name ?? 'an artist'}` };
    this.sim.state.clock.paused = false;
    this.sim.events.emit('activityChanged', { activity: this.sim.state.activity });
    return this.changed();
  }

  // ---------- Staff ----------

  hireBlocker(w: Worker): string | null {
    const site = this.sim.property.site();
    if (!site) return 'You need a studio first.';
    if (w.role === 'manager') return this.manager() ? 'You already have a manager.' : null;
    return this.engineers().length >= site.rooms * STAFF.engineersPerRoom ? `${site.name} has room for ${site.rooms * STAFF.engineersPerRoom} engineers.` : null;
  }

  private hire(workerId: number): CommandResult {
    const w = this.state.applicants.find((x) => x.id === workerId);
    if (!w) return fail('They found another job.');
    const blocked = this.hireBlocker(w);
    if (blocked) return fail(blocked);
    this.state.applicants = this.state.applicants.filter((x) => x !== w);
    this.state.staff.push({ ...w, paidDay: toCalendar(this.now).day });
    this.sim.events.emit('notice', { text: `${w.name} starts today. Payday is Monday.`, tone: 'good' });
    if (w.role === 'engineer') for (const b of this.state.bookings) if (b.workerId === null && b.status === 'booked') b.workerId = this.cover(b);
    return this.changed();
  }

  private fire(workerId: number): CommandResult {
    const w = this.worker(workerId);
    if (!w) return fail('They no longer work here.');
    if (this.running().some((b) => b.workerId === w.id)) return fail(`${w.name} is in a session.`);
    const owed = this.owed(w, toCalendar(this.now).day);
    if (this.sim.state.player.cash < owed) return fail(`You still owe ${w.name} ${formatMoney(owed)}.`);
    this.payWorker(w, owed, 'Last pay');
    this.gone(w);
    return this.changed();
  }

  /** The engineers who don't fit in a place with this many rooms: the least skilled go first. */
  tooMany(rooms: number): Worker[] {
    const all = this.engineers().sort((a, b) => a.skill - b.skill);
    return all.slice(0, Math.max(0, all.length - rooms * STAFF.engineersPerRoom));
  }

  /** Pay for the days since the last payday. */
  owed(w: Worker, today: number): Cents {
    return Math.round((w.wage * Math.min(7, today - w.paidDay)) / 7);
  }

  /** What these people still get if they go today. */
  lastPay(workers: Worker[]): Cents {
    const today = toCalendar(this.now).day;
    return workers.reduce((sum, w) => sum + this.owed(w, today), 0);
  }

  /** You gave up the studio: everyone gets what they're owed (if there's anything to pay with) and leaves. */
  disband(paid: boolean): void {
    const today = toCalendar(this.now).day;
    for (const w of [...this.state.staff]) {
      if (paid) this.payWorker(w, this.owed(w, today), 'Last pay');
      this.gone(w);
    }
  }

  private payWorker(w: Worker, amount: Cents, what: string): void {
    if (amount <= 0) return;
    this.sim.economy.record(-amount, `${what}: ${w.name}, ${ROLES[w.role].name.toLowerCase()}`, 'studio');
    this.cost(amount);
  }

  /** Someone else takes over their sessions: a colleague, you, or nobody. */
  private gone(w: Worker): void {
    this.state.staff = this.state.staff.filter((x) => x !== w);
    if (w.role === 'manager') this.state.autoRate = false;
    for (const b of this.state.bookings.filter((x) => x.workerId === w.id)) {
      if (b.status === 'running') {
        b.workerId = null; // they finish what they started
        continue;
      }
      this.remove(b);
      const who = this.whoCan(b.start, b.hours);
      if (who !== undefined) this.state.bookings.push({ ...b, workerId: who });
    }
  }

  private cover(b: ClientBooking): number | null {
    this.remove(b);
    const who = this.whoCan(b.start, b.hours) ?? null;
    this.state.bookings.push(b);
    return who;
  }

  private monday(now: number): void {
    const { day } = toCalendar(now);
    const last = this.week();
    for (const w of [...this.state.staff]) {
      const owed = this.owed(w, day);
      if (this.sim.state.player.cash >= owed) {
        this.payWorker(w, owed, 'Pay');
        w.paidDay = day;
        continue;
      }
      this.gone(w);
      this.sim.messages.send(w.name, 'I need to get paid', `My pay for last week never arrived, so I took a job somewhere else. Good luck with the studio.`);
      this.sim.events.emit('notice', { text: `${w.name} quit. You couldn't pay them.`, tone: 'bad' });
    }
    this.newApplicants();
    if (last.bookings + last.turnedAway > 0) {
      const away = last.turnedAway > 0 ? ` ${last.turnedAway} ${last.turnedAway === 1 ? 'artist' : 'artists'} couldn't get a room.` : '';
      this.sim.messages.send(BRANDS.studioApp, 'Your week at the studio', `${last.bookings} session${last.bookings === 1 ? '' : 's'}, ${formatMoney(last.income)} in.${away} Your rating is ${this.stars().toFixed(1)} stars. Rent and pay went out this morning.`);
    }
    this.changed();
  }

  private newApplicants(): void {
    const { rng } = this.state;
    const around = STAFF.applicantSkill(this.sim.property.sound());
    const used = new Set(this.state.staff.map((w) => w.name));
    this.state.applicants = Array.from({ length: STAFF.applicants }, (_, i) => {
      const role: RoleId = i === STAFF.applicants - 1 ? 'manager' : 'engineer';
      const skill = Math.round(clamp(around + (nextFloat(rng) + nextFloat(rng) - 1) * STAFF.spread * 1.6, 12, 97));
      let name = '';
      while (!name || used.has(name)) name = `${pick(rng, STAFF_FIRST)} ${pick(rng, STAFF_LAST)}`;
      used.add(name);
      const mood = 0.92 + nextFloat(rng) * 0.16;
      return { id: this.state.nextWorkerId++, name, role, skill, wage: Math.round((STAFF.wage(skill, role) * mood) / 1000) * 1000, paidDay: 0 };
    });
  }

  // ---------- Called by the property system ----------

  /** You have the keys: people can apply, and tomorrow fills up tonight. */
  opened(): void {
    for (const w of this.tooMany(this.sim.property.site()?.rooms ?? 1)) {
      this.payWorker(w, this.owed(w, toCalendar(this.now).day), 'Last pay');
      this.gone(w);
      this.sim.messages.send(w.name, 'Good luck in the new place', 'There is no room for me in the smaller studio, so I took another job. It was good working with you.');
    }
    this.newApplicants();
    if (this.state.reviews.length === 0) this.state.rate = RATES.reduce((best, r) => (Math.abs(r - this.fairRate()) < Math.abs(best - this.fairRate()) ? r : best), RATES[0]!);
    const t = toCalendar(this.now);
    if (t.hour >= BOOKINGS.planHour) this.plan(t.day + 1);
  }

  closed(): void {
    this.state.bookings = [];
    this.state.applicants = [];
    const a = this.sim.state.activity;
    if (a?.kind === 'engineering') {
      this.sim.state.activity = null;
      this.sim.events.emit('activityChanged', { activity: null });
    }
  }

  /** Books a running cost on today's page. */
  cost(amount: Cents): void {
    this.today(toCalendar(this.now).day).costs += amount;
  }

  private today(day: number): StudioDay {
    let d = this.state.history.find((x) => x.day === day);
    if (!d) {
      d = { day, bookings: 0, income: 0, costs: 0, turnedAway: 0 };
      this.state.history.push(d);
      if (this.state.history.length > BOOKINGS.historyDays) this.state.history.shift();
    }
    return d;
  }

  private changed(): CommandResult {
    this.sim.events.emit('businessChanged', {});
    return ok;
  }
}
