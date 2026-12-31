import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import { formatMoney, type Cents } from '../core/money';
import { nextFloat, pick } from '../core/rng';
import { toCalendar } from '../core/time';
import { GENRES, type GenreId } from '../../content/music';
import { YOUR_LABEL, LABEL } from '../../content/label';
import { CLIENTS, DISTRO_CUTS, INDIE_LABELS, PIPES, type AdvanceId } from '../../content/empire';
import type { Application, DistroClient } from '../empire';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round = (c: number): Cents => Math.round(c / 5_000) * 5_000;

/**
 * Your distribution company: small labels and artists without a label ask to
 * join, you agree on a cut and maybe an advance, and on the 1st your part of
 * their streaming money comes in. Your own label stops paying BeeMI.
 */
export class DistroSystem implements System {
  readonly id = 'distro';

  constructor(private sim: Simulation) {
    sim.handle('offerDistro', ({ applicationId, cut, advance }) => this.offer(applicationId, cut, advance));
    sim.handle('declineDistro', ({ applicationId }) => {
      this.state.applications = this.state.applications.filter((a) => a.id !== applicationId);
      return this.changed();
    });
    sim.handle('dropClient', ({ clientId }) => {
      const c = this.client(clientId);
      if (!c) return fail('They already left.');
      this.leave(c);
      return this.changed();
    });
    sim.handle('upgradePipes', () => this.upgrade());
    sim.events.on('dayStarted', ({ time }) => {
      if (!this.active()) return;
      for (const c of this.state.clients) c.pending += c.monthly / 30;
      this.state.applications = this.state.applications.filter((a) => a.untilDay >= time.day && (a.personId === null || this.free(a.personId)));
      this.moves();
      if (time.weekdayIndex === 1) this.monday(time.day);
    });
    sim.events.on('monthStarted', () => {
      if (this.active()) this.settle();
    });
  }

  private get state() {
    return this.sim.state.empire;
  }

  private get today() {
    return toCalendar(this.sim.state.clock.totalMinutes).day;
  }

  private roll(): number {
    return nextFloat(this.state.rng);
  }

  // ---------- Queries ----------

  active(): boolean {
    return this.sim.empire.runs('distro');
  }

  /** What your label pays to get its songs everywhere. */
  labelFee(): number {
    return this.active() ? 0 : LABEL.distribution;
  }

  client(id: number): DistroClient | undefined {
    return this.state.clients.find((c) => c.id === id);
  }

  pipes() {
    return PIPES.levels[this.state.pipes]!;
  }

  nextPipes() {
    return PIPES.levels[this.state.pipes + 1] ?? null;
  }

  weekly(): Cents {
    return this.active() ? this.pipes().weekly : 0;
  }

  /** What all clients bring in a month, before your cut. */
  volume(): Cents {
    return this.state.clients.reduce((s, c) => s + c.monthly, 0);
  }

  /** Your part of a normal month, advances they pay back not included. */
  expected(): Cents {
    return Math.round(this.state.clients.reduce((s, c) => s + c.monthly * c.cut, 0));
  }

  /** How known you are as a distributor, 0-1. */
  name(): number {
    return CLIENTS.name(this.volume(), this.state.clients.length);
  }

  advanceFor(a: Application, kind: AdvanceId): Cents {
    return kind === 'none' ? 0 : Math.max(5_000, round(a.monthly * CLIENTS.advance[kind]));
  }

  /** How much they'd like these terms, 0-100. */
  interest(a: Application, cut: number, advance: AdvanceId): number {
    const i = CLIENTS.interest;
    return clamp(i.base - cut * i.cut + CLIENTS.wish[a.wants][advance] + this.name() * i.name + this.pipes().care * i.care + this.sim.state.player.skills.business * 0.06, 0, 100);
  }

  /** Months until you have an advance back, if they grow the way they say. Null when that takes too long to matter. */
  payback(a: Application, advance: AdvanceId): number | null {
    let owed = this.advanceFor(a, advance);
    let monthly: number = a.monthly;
    for (let m = 0; m < 60; m++) {
      if (owed <= 0) return m;
      owed -= monthly; // your cut and their part both go to you until it's paid back
      monthly *= 1 + a.growth;
    }
    return null;
  }

  offerBlocker(a: Application, advance: AdvanceId): string | null {
    if (a.refused) return 'They already said no.';
    if (this.state.clients.length >= this.pipes().clients) return `Your platform is full with ${this.pipes().clients} clients.`;
    const cost = this.advanceFor(a, advance);
    return this.state.cash < cost ? `${this.state.name} doesn't have ${formatMoney(cost)}.` : null;
  }

  private free(personId: number): boolean {
    const p = this.sim.industry.person(personId);
    return !!p?.active && p.label === null;
  }

  // ---------- Applications ----------

  /** The first ones come right away. */
  started(): void {
    for (let i = 0; i < 3; i++) this.apply(this.today);
  }

  apply(day: number): void {
    const { rng } = this.state;
    const id = this.state.nextClientId++;
    const taken = new Set([...this.state.clients, ...this.state.applications].map((c) => c.name));
    const name = this.name();
    const real = clamp((this.roll() + this.roll() - 1) * 0.11 + 0.012, -0.09, 0.13);
    // What they tell you is close to the truth, but not all of it.
    const growth = Math.round((real + (this.roll() - 0.35) * 0.04) * 100) / 100;
    const wants: AdvanceId = this.roll() < 0.4 ? 'none' : this.roll() < 0.65 ? 'small' : 'big';
    const base = { id, growth, real, wants, untilDay: day + CLIENTS.waitDays, refused: false };
    const labels = INDIE_LABELS.filter((n) => !taken.has(n));
    if (this.roll() < CLIENTS.labelShare && labels.length > 0) {
      const size = clamp(this.roll() * this.roll() * 0.75 + this.roll() * (0.12 + name * 0.6), 0.02, 1);
      this.state.applications.push({ ...base, kind: 'label', name: pick(rng, labels), genre: pick(rng, Object.keys(GENRES) as GenreId[]), personId: null, monthly: CLIENTS.labelMonthly(size) });
      return;
    }
    const pool = this.sim.industry.artists().filter((p) => p.label === null && p.fame > 14 && p.fame < 32 + name * 45 && !taken.has(p.name));
    if (pool.length === 0) return;
    const p = pick(rng, pool);
    this.state.applications.push({ ...base, kind: 'artist', name: p.name, genre: p.genre, personId: p.id, monthly: CLIENTS.artistMonthly(p.fame) });
  }

  private offer(id: number, cut: number, advance: AdvanceId): CommandResult {
    const a = this.state.applications.find((x) => x.id === id);
    if (!a) return fail('They found somebody else.');
    if (!(DISTRO_CUTS as readonly number[]).includes(cut)) return fail('Pick one of the cuts.');
    const blocked = this.offerBlocker(a, advance);
    if (blocked) return fail(blocked);
    this.sim.skills.gain('business', 0.6);
    if (this.interest(a, cut, advance) < CLIENTS.sign) {
      a.refused = true;
      this.sim.events.emit('notice', { text: `${a.name} said no and keeps looking.`, tone: 'info' });
      return this.changed();
    }
    const paid = this.advanceFor(a, advance);
    if (paid > 0) this.sim.empire.pay(paid, `Advance: ${a.name}`, 'distro');
    this.state.applications = this.state.applications.filter((x) => x !== a);
    this.state.clients.push({
      id: a.id, kind: a.kind, name: a.name, genre: a.genre, personId: a.personId, monthly: a.monthly, growth: a.real, cut, advance: paid, owed: paid,
      earned: 0, mood: CLIENTS.startMood, sinceDay: this.today, endsDay: this.today + CLIENTS.weeks * 7, pending: 0,
    });
    this.sim.events.emit('notice', { text: `${a.name} signed with ${this.state.name}.`, tone: 'good' });
    return this.changed();
  }

  private upgrade(): CommandResult {
    const next = this.nextPipes();
    if (!this.active()) return fail('Start distribution first.');
    if (!next) return fail('There is nothing better.');
    if (this.state.cash < next.price) return fail(`${this.state.name} doesn't have ${formatMoney(next.price)}.`);
    this.sim.empire.pay(next.price, next.name, 'distro');
    this.state.pipes += 1;
    return this.changed();
  }

  // ---------- Clients ----------

  /** Artists who get signed somewhere take their music along. The new label pays back what they owe. */
  private moves(): void {
    for (const c of [...this.state.clients]) {
      if (c.personId === null || this.free(c.personId)) continue;
      const p = this.sim.industry.person(c.personId);
      if (c.owed > 0 && p?.active) this.sim.empire.book(Math.round(c.owed), `Paid back: ${c.name}`, 'distro');
      this.leave(c);
      const where = p?.active ? (p.label === YOUR_LABEL ? 'your label' : this.sim.industry.labelName(p)) : null;
      this.sim.events.emit('notice', { text: where ? `${c.name} signed to ${where} and left your distribution.` : `${c.name} stopped making music.`, tone: 'info' });
    }
  }

  private leave(c: DistroClient): void {
    const last = Math.floor(c.pending * c.cut);
    if (last > 0) this.sim.empire.book(last, `Last payment: ${c.name}`, 'distro');
    this.state.clients = this.state.clients.filter((x) => x !== c);
  }

  private monday(day: number): void {
    const wanted = CLIENTS.perWeek(this.name());
    for (let left = wanted; left > 0; left--) if (this.state.applications.length < 8 && this.roll() < left) this.apply(day);
    if (!this.sim.empire.pay(this.pipes().weekly, 'Servers and support', 'distro')) for (const c of this.state.clients) c.mood -= 6;
    const director = (this.sim.directors.of('distro')?.skill ?? 0) / 100;
    for (const c of [...this.state.clients]) {
      const p = c.personId === null ? null : this.sim.industry.person(c.personId);
      if (p) c.monthly = CLIENTS.artistMonthly(p.fame);
      else c.monthly = Math.round(clamp(c.monthly * (1 + c.growth / 4.3 + (this.roll() - 0.5) * 0.05), 5_000, 25_000_000));
      // Nothing grows forever.
      c.growth = clamp(c.growth * 0.985 + (this.roll() - 0.5) * 0.012, -0.12, 0.12);
      c.mood = clamp(c.mood + (CLIENTS.moodTarget(c.cut, this.pipes().care, director) - c.mood) * 0.08 + (this.roll() - 0.5) * 5, 0, 100);
      if (c.mood < CLIENTS.quit || (day >= c.endsDay && c.mood < CLIENTS.stay)) {
        this.leave(c);
        this.sim.events.emit('notice', { text: `${c.name} moved to another distributor${c.owed > 0 ? ' and never paid back the advance' : ''}.`, tone: 'bad' });
      } else if (day >= c.endsDay) {
        c.endsDay += CLIENTS.weeks * 7;
        this.sim.events.emit('notice', { text: `${c.name} stays with ${this.state.name} for another year.`, tone: 'good' });
      }
    }
    this.sim.skills.gain('management', this.state.clients.length * 0.04);
    this.changed();
  }

  /** The 1st: your cut, plus what they pay back of their advance. */
  private settle(): void {
    let cut = 0;
    let back = 0;
    for (const c of this.state.clients) {
      const gross = c.pending;
      c.pending = 0;
      const yours = gross * c.cut;
      const recouped = Math.min(gross - yours, c.owed);
      c.owed = Math.round(c.owed - recouped);
      c.earned += Math.round(yours);
      cut += yours;
      back += recouped;
    }
    this.sim.empire.book(Math.round(cut), 'Your cut from all clients', 'distro');
    this.sim.empire.book(Math.round(back), 'Advances paid back', 'distro');
    this.changed();
  }

  private changed(): CommandResult {
    this.sim.events.emit('empireChanged', {});
    return ok;
  }
}
