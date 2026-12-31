import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import { formatMoney, type Cents } from '../core/money';
import { nextFloat } from '../core/rng';
import { MINUTES_PER_DAY, toCalendar } from '../core/time';
import type { Person } from '../industry';
import type { LiveNight, Show, ShowReport } from '../empire';
import { BRANDS } from '../../content/brands';
import { BILLING_HOUR } from '../../content/living';
import { YOUR_LABEL } from '../../content/label';
import {
  CLUB, CLUBS, FESTIVAL, MERCH_RULES, NIGHT, NIGHT_MOMENTS, nightWord, RIG, RIG_SLOTS, TICKETS, type ClubId, type ClubSite, type NightMoment, type NightOption, type RigSlot,
} from '../../content/empire';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const SATURDAY = 6;

export interface Act {
  person: Person;
  fee: Cents;
  /** People in town who would come for them. */
  draw: number;
  /** Why they won't play, or null. */
  no: string | null;
}

/**
 * Your club on The Strip: rent or buy one of three, upgrade it, and plan
 * shows. On the night you can be there and make a few calls; otherwise it
 * runs without you. A festival is the same thing on the pier, much bigger.
 */
export class ClubSystem implements System {
  readonly id = 'club';

  constructor(private sim: Simulation) {
    sim.handle('takeClub', ({ site, how }) => this.take(site, how));
    sim.handle('leaveClub', () => this.leave());
    sim.handle('renameClub', ({ name }) => {
      const clean = name.trim().slice(0, 24);
      if (!clean) return fail('Your club needs a name.');
      this.state.name = clean;
      return this.changed();
    });
    sim.handle('buyRig', ({ slot }) => this.upgrade(slot));
    sim.handle('planShow', ({ day, acts, ticket, promo }) => this.plan({ festival: false, day, acts, ticket, promo, stage: 0 }));
    sim.handle('planFestival', ({ day, acts, ticket, promo, stage }) => this.plan({ festival: true, day, acts, ticket, promo, stage }));
    sim.handle('cancelShow', ({ showId }) => this.cancel(showId));
    sim.handle('startNight', () => this.startNight());
    sim.handle('playNight', ({ optionId }) => this.play(optionId));
    sim.handle('endNight', () => this.endNight());
    sim.events.on('hour', ({ time }) => {
      if (this.state.lease && time.weekdayIndex === 1 && time.hour === BILLING_HOUR) this.monday();
    });
    sim.events.on('dayStarted', ({ time }) => {
      for (const s of [...this.state.shows]) if (s.day < time.day && this.state.live?.showId !== s.id) this.finish(s, null);
      this.sell(time.day);
      this.state.buzz *= Math.pow(CLUB.buzzFade, 1 / 7);
    });
  }

  private get state() {
    return this.sim.state.empire.club;
  }

  private get now() {
    return this.sim.state.clock.totalMinutes;
  }

  private get today() {
    return toCalendar(this.now).day;
  }

  private roll(): number {
    return nextFloat(this.sim.state.empire.rng);
  }

  // ---------- Queries ----------

  site(): ClubSite | null {
    return this.state.lease ? CLUBS[this.state.lease.site] : null;
  }

  isMine(area: string): boolean {
    return this.state.lease?.site === area;
  }

  /** How good a night in your club feels, 0-100. */
  vibe(site: ClubSite | null = this.site()): number {
    return site ? CLUB.baseVibe + site.vibe + RIG_SLOTS.reduce((s, k) => s + RIG[k].levels[this.state.rig[k]]!.vibe, 0) : 0;
  }

  weekly(): Cents {
    const site = this.site();
    return site ? site.weekend + (this.state.lease!.tenure === 'rent' ? site.rent : 0) : 0;
  }

  /** What a normal weekend brings in after its costs, before rent. */
  weekend(site = this.site()): Cents {
    if (!site) return 0;
    const guests = site.capacity * 2 * clamp(CLUB.weekendFill(this.vibe(site), this.state.buzz, site.capacity), 0, 0.95);
    return Math.round(guests * CLUB.barSpend(this.state.rig.bar, this.vibe(site))) - site.weekend;
  }

  /** Today's show, until it's over. */
  tonight(): Show | null {
    if (this.state.live) return this.state.shows.find((s) => s.id === this.state.live!.showId) ?? null;
    return this.state.shows.find((s) => s.day === this.today) ?? null;
  }

  /**
   * What the world shows: from early evening on a show day, who is on stage
   * and how full it is (0-1). Null when nothing is on where you are.
   */
  scene(): { act: Person | null; crowd: number } | null {
    const show = this.tonight();
    if (!show || toCalendar(this.now).hour < CLUB.showHour - 2 && !this.state.live) return null;
    if (show.festival ? this.sim.city.area() !== 'strip' : !this.isMine(this.sim.city.area())) return null;
    return { act: this.sim.industry.person(show.acts[0]!.personId) ?? null, crowd: clamp(show.sold / this.capacity(show), 0, 1) };
  }

  capacity(show: Pick<Show, 'festival' | 'stage'>): number {
    return show.festival ? FESTIVAL.stages[show.stage]!.capacity : this.site()?.capacity ?? 0;
  }

  /** Shows still to come, soonest first. */
  upcoming(): Show[] {
    return [...this.state.shows].sort((a, b) => a.day - b.day);
  }

  /** Dates you can pick. Festivals are on Saturdays. */
  dates(festival = false): number[] {
    const from = this.today + (festival ? FESTIVAL.minDays : CLUB.minDays);
    const to = this.today + (festival ? FESTIVAL.maxDays : CLUB.maxDays);
    const taken = new Set(this.state.shows.map((s) => s.day));
    return Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((d) => {
      const { weekdayIndex } = toCalendar((d - 1) * MINUTES_PER_DAY);
      return !taken.has(d) && (festival ? weekdayIndex === SATURDAY : weekdayIndex >= 4 || weekdayIndex === 0);
    });
  }

  fee(p: Person, festival = false): Cents {
    const own = p.label === YOUR_LABEL || this.sim.mgmt.managerOf(p.id) !== undefined;
    return Math.round((CLUB.fee(p.fame) * (own ? CLUB.ownFee : 1) * (festival ? FESTIVAL.feeFactor : CLUB.roomFee(this.site()?.capacity ?? 550))) / 2_500) * 2_500;
  }

  /** The biggest name who would play for you, by fame. */
  reach(festival = false): number {
    return festival ? 96 : CLUB.reach(this.vibe(), this.state.buzz, this.site()?.capacity ?? 100);
  }

  /** Everyone you could put on the bill, biggest draw first. */
  acts(festival = false, day?: number): Act[] {
    const reach = this.reach(festival);
    const booked = this.state.shows;
    return this.sim.industry.artists().map((person) => {
      const mine = person.label === YOUR_LABEL || this.sim.mgmt.managerOf(person.id) !== undefined;
      const near = (d: number) => day !== undefined && Math.abs(d - day) < CLUB.actGap;
      const no = this.sim.state.relations.beef?.id === person.id ? 'Not while you two have beef'
        : this.sim.relations.bond(person.id) < 18 ? 'They want nothing to do with you'
          : !mine && person.fame > reach + (this.sim.relations.bond(person.id) - 30) * 0.12 ? (festival ? 'Too big for this' : 'Your club is too small for them')
            : booked.some((s) => near(s.day) && s.acts.some((a) => a.personId === person.id)) || this.state.reports.some((r) => near(r.day) && r.acts.includes(person.id)) ? 'They play for you around then already' : null;
      return { person, fee: this.fee(person, festival), draw: CLUB.draw(person.fame), no };
    }).sort((a, b) => b.draw - a.draw);
  }

  /** What people think a ticket is worth, by who plays. */
  fairTicket(acts: Person[], festival: boolean, stage: number): Cents {
    if (acts.length === 0) return 0;
    const vibe = festival ? FESTIVAL.stages[stage]!.vibe : this.vibe();
    const top = [...acts].sort((a, b) => b.fame - a.fame);
    return Math.round(CLUB.fairTicket(top[0]!.fame, vibe) * (festival ? FESTIVAL.ticket : 1) * (1 + (top.length - 1) * 0.06));
  }

  /** How many people would buy a ticket in the end. */
  demand(plan: { festival: boolean; day: number; acts: Person[]; ticket: Cents; promo: Cents; stage: number }, ignore?: number): number {
    const { festival, acts, ticket, promo, stage } = plan;
    if (acts.length === 0) return 0;
    const draws = acts.map((p) => CLUB.draw(p.fame)).sort((a, b) => b - a);
    const base = draws[0]! + draws.slice(1).reduce((s, d) => s + d * (festival ? 0.55 : 0.35), 0);
    const vibe = festival ? FESTIVAL.stages[stage]!.vibe : this.vibe();
    const scale = 4_000 + base * 90; // reaching more people costs more
    const reach = 0.72 + 0.62 * (1 - Math.exp(-promo / scale));
    const price = Math.exp(-1.5 * clamp(ticket / this.fairTicket(acts, festival, stage) - 1, -0.35, 5));
    const near = !festival && this.state.shows.some((s) => s.id !== ignore && !s.festival && Math.abs(s.day - plan.day) < CLUB.crowding.days);
    return base * reach * price * (0.85 + vibe / 330) * (0.88 + this.state.buzz / 260) * (1 + this.sim.state.player.skills.marketing / 500) * (near ? CLUB.crowding.factor : 1)
      * (festival ? FESTIVAL.pull : 1);
  }

  /** Guests, from a careful guess to a hopeful one, and what's left after everything. */
  forecast(plan: { festival: boolean; day: number; acts: Person[]; ticket: Cents; promo: Cents; stage: number }): { guests: [number, number]; cost: Cents; profit: [Cents, Cents] } {
    const cap = this.capacity(plan);
    const d = this.demand(plan);
    const guests: [number, number] = [Math.round(Math.min(cap, d * 0.8)), Math.round(Math.min(cap, d * 1.2))];
    const cost = this.cost(plan);
    const each = plan.ticket + this.barEach(plan) * 0.95;
    return { guests, cost, profit: [Math.round(guests[0] * each - cost), Math.round(guests[1] * each - cost)] };
  }

  /** Everything a show costs, the staff on the night included. */
  cost(plan: { festival: boolean; acts: Person[]; promo: Cents; stage: number }): Cents {
    return this.fees(plan).reduce((a, b) => a + b, 0) + plan.promo + (plan.festival ? FESTIVAL.permit + FESTIVAL.stages[plan.stage]!.price : this.site()?.night ?? 0);
  }

  private fees(plan: { festival: boolean; acts: Person[] }): Cents[] {
    return plan.acts.map((p, i) => Math.round(this.fee(p, plan.festival) * (i === 0 ? 1 : CLUB.supportFee)));
  }

  private barEach(plan: { festival: boolean; stage: number }): Cents {
    return plan.festival ? CLUB.barSpend(1, FESTIVAL.stages[plan.stage]!.vibe) : CLUB.barSpend(this.state.rig.bar, this.vibe());
  }

  /** Why you can't plan a festival yet, or null. */
  festivalBlocker(): string | null {
    if (!this.site()) return 'You need a club first.';
    if (this.state.soldOut < FESTIVAL.needs) return `Fill your club ${FESTIVAL.needs} times first. You did it ${this.state.soldOut} ${this.state.soldOut === 1 ? 'time' : 'times'}.`;
    if (this.state.shows.some((s) => s.festival)) return 'One is already planned.';
    const next = this.state.lastFestival === null ? 0 : this.state.lastFestival + FESTIVAL.gapDays - FESTIVAL.minDays;
    return this.today < next ? `The city wants a break. You can plan the next one in ${next - this.today} days.` : null;
  }

  // ---------- The building ----------

  takeBlocker(site: ClubId, how: 'rent' | 'buy'): string | null {
    const s = CLUBS[site];
    const lease = this.state.lease;
    if (!this.sim.empire.active()) return `You need a headquarters first. Look at ${BRANDS.tower} Downtown.`;
    if (this.sim.city.district() !== 'strip') return 'Go to The Strip to sign for it.';
    if (lease?.site === site && (how === 'rent' || lease.tenure === 'own')) return lease.tenure === 'own' ? 'You own this.' : 'You rent this.';
    if (this.state.live) return 'Finish the show first.';
    const need = this.price(site, how) - this.payout();
    return this.sim.state.empire.cash < need ? `${this.sim.state.empire.name} needs ${formatMoney(need)} for this. It has ${formatMoney(this.sim.state.empire.cash)}.` : this.sim.city.district() === 'strip' && s ? null : 'Unknown club.';
  }

  price(site: ClubId, how: 'rent' | 'buy'): Cents {
    return how === 'buy' ? CLUBS[site].price : CLUBS[site].rent * CLUB.depositWeeks;
  }

  /** What you get back for your current place. */
  payout(): Cents {
    const lease = this.state.lease;
    if (!lease) return 0;
    return lease.tenure === 'rent' ? lease.deposit : Math.round(CLUBS[lease.site].price * (1 - CLUB.sellingFee));
  }

  leaveBlocker(): string | null {
    if (this.state.live) return 'Finish the show first.';
    return this.state.shows.some((s) => !s.festival) ? 'You still have shows planned here. Cancel them or wait until they are over.' : null;
  }

  private take(site: ClubId, how: 'rent' | 'buy'): CommandResult {
    if (!(site in CLUBS)) return fail('Unknown club.');
    const blocked = this.takeBlocker(site, how);
    if (blocked) return fail(blocked);
    const s = CLUBS[site];
    const stay = this.state.lease?.site === site;
    if (this.state.lease) this.giveUp();
    const price = this.price(site, how);
    this.sim.empire.book(-price, how === 'buy' ? `Bought ${s.name}` : `Deposit: ${s.name}`, 'club');
    this.state.lease = { site, tenure: how === 'buy' ? 'own' : 'rent', since: this.today, deposit: how === 'rent' ? price : 0, missed: 0 };
    if (!stay) this.state.buzz = Math.max(this.state.buzz * 0.7, CLUB.buzzStart);
    this.sim.events.emit('notice', { text: stay ? `${s.name} is all yours now.` : `${s.name} is yours. The lights still work.`, tone: 'good' });
    return this.changed();
  }

  private giveUp(): void {
    const s = CLUBS[this.state.lease!.site];
    this.sim.empire.book(this.payout(), this.state.lease!.tenure === 'rent' ? `Deposit back: ${s.name}` : `Sold ${s.name}`, 'club');
    this.state.lease = null;
  }

  private close(): void {
    const inside = this.isMine(this.sim.city.area());
    for (const show of this.state.shows.filter((s) => !s.festival)) this.drop(show);
    this.state.lease = null;
    if (inside) this.sim.city.leave();
    this.changed();
  }

  private leave(): CommandResult {
    if (!this.state.lease) return fail("You don't have a club.");
    const blocked = this.leaveBlocker();
    if (blocked) return fail(blocked);
    const inside = this.isMine(this.sim.city.area());
    this.giveUp();
    if (inside) this.sim.city.leave();
    return this.changed();
  }

  private upgrade(slot: RigSlot): CommandResult {
    const next = RIG[slot]?.levels[this.state.rig[slot] + 1];
    if (!this.state.lease) return fail('You need a club first.');
    if (!next) return fail('There is nothing better.');
    if (this.sim.state.empire.cash < next.price) return fail(`${this.sim.state.empire.name} doesn't have ${formatMoney(next.price)}.`);
    this.sim.empire.pay(next.price, next.name, 'club');
    this.state.rig[slot] += 1;
    return this.changed();
  }

  private monday(): void {
    const site = this.site()!;
    const lease = this.state.lease!;
    // A show night replaces the normal one.
    const shows = this.sim.state.empire.club.reports.filter((r) => !r.festival && r.day >= this.today - 7).length;
    const nights = Math.max(0, 1 - shows * 0.35);
    const made = Math.round((this.weekend(site) + site.weekend) * nights * (0.8 + this.roll() * 0.4));
    this.sim.empire.book(made, 'Bar and door, normal nights', 'club');
    if (!this.sim.empire.pay(site.weekend, 'Club staff and power', 'club')) this.state.buzz *= 0.8;
    if (lease.tenure === 'own') return;
    if (this.sim.empire.pay(site.rent, `Rent: ${site.name}`, 'club')) {
      lease.missed = 0;
      return;
    }
    lease.missed += 1;
    if (lease.missed < CLUB.maxMissed) return;
    this.close();
    this.sim.messages.send(BRANDS.realty, `${site.name} has a new tenant`, `We didn't get rent for ${CLUB.maxMissed} weeks, so the club went to somebody else. Your sound and lights are in storage and come along to your next place.`);
    this.sim.events.emit('notice', { text: `You lost ${site.name}.`, tone: 'bad' });
  }

  // ---------- Planning ----------

  /** Why this plan doesn't work, or null. */
  planBlocker(plan: { festival: boolean; day: number; acts: Person[]; ticket: Cents; promo: Cents; stage: number }): string | null {
    if (!this.site()) return 'You need a club first.';
    const want = plan.festival ? FESTIVAL.acts : 1;
    if (plan.festival) {
      const blocked = this.festivalBlocker();
      if (blocked) return blocked;
    }
    if (plan.acts.length < want) return plan.festival ? `A festival needs ${want} artists.` : 'Pick who plays.';
    if (plan.acts.length > (plan.festival ? FESTIVAL.acts : CLUB.supports + 1)) return 'That is too many artists for one night.';
    const able = this.acts(plan.festival, plan.day);
    for (const p of plan.acts) {
      const no = able.find((a) => a.person.id === p.id)?.no;
      if (no) return `${p.name}: ${no.toLowerCase()}.`;
    }
    const cost = this.cost(plan);
    return this.sim.state.empire.cash < cost ? `This costs ${formatMoney(cost)}, and ${this.sim.state.empire.name} has ${formatMoney(this.sim.state.empire.cash)}.` : null;
  }

  private plan({ festival, day, acts, ticket, promo, stage }: { festival: boolean; day: number; acts: number[]; ticket: Cents; promo: Cents; stage: number }): CommandResult {
    const people = [...new Set(acts)].flatMap((id) => this.sim.industry.person(id) ?? []);
    if (people.length !== acts.length) return fail('Somebody on the bill is not available any more.');
    if (!this.dates(festival).includes(day)) return fail('Pick one of the dates.');
    if (!TICKETS.includes(ticket)) return fail('Pick a ticket price.');
    if (!((festival ? FESTIVAL.promos : CLUB.promos) as readonly Cents[]).includes(promo)) return fail('Pick one of the budgets.');
    if (festival && !FESTIVAL.stages[stage]) return fail('Pick a stage.');
    const plan = { festival, day, acts: people, ticket, promo, stage };
    const blocked = this.planBlocker(plan);
    if (blocked) return fail(blocked);
    // Headliner first, whatever order you picked them in.
    people.sort((a, b) => b.fame - a.fame);
    const fees = this.fees(plan);
    const upfront = fees.reduce((a, b) => a + b, 0) + promo + (festival ? FESTIVAL.permit + FESTIVAL.stages[stage]!.price : 0);
    const demand = Math.round(this.demand(plan) * (0.82 + (this.roll() + this.roll()) * 0.18));
    this.sim.empire.pay(upfront, `${festival ? FESTIVAL.name : 'Show'}: ${people[0]!.name}${people.length > 1 ? ' and more' : ''}`, 'club');
    this.state.shows.push({ id: this.state.nextShowId++, festival, day, acts: people.map((p, i) => ({ personId: p.id, name: p.name, fee: fees[i]! })), ticket, promo, stage, sold: 0, demand, plannedDay: this.today });
    this.sim.skills.gain('marketing', 0.5);
    this.sim.skills.gain('business', 0.5);
    return this.changed();
  }

  /** Tickets go in a rush at first and again right before the show. */
  private sell(today: number): void {
    for (const s of this.state.shows) {
      const t = clamp((today - s.plannedDay) / Math.max(1, s.day - s.plannedDay), 0, 1);
      s.sold = Math.min(this.capacity(s), Math.round(s.demand * (0.35 * Math.sqrt(t) + 0.65 * t * t)));
    }
  }

  private drop(show: Show): void {
    this.state.shows = this.state.shows.filter((s) => s !== show);
    const back = Math.round(show.acts.reduce((s, a) => s + a.fee, 0) * (1 - CLUB.cancelFee));
    this.sim.empire.book(back, `Cancelled: ${show.acts[0]!.name}`, 'club');
    for (const a of show.acts) this.sim.relations.change(a.personId, -5, 'You cancelled their show');
    this.state.buzz = Math.max(0, this.state.buzz - (show.festival ? 20 : 6));
  }

  private cancel(showId: number): CommandResult {
    const show = this.state.shows.find((s) => s.id === showId);
    if (!show) return fail('That show is over.');
    if (this.state.live) return fail('It already started.');
    this.drop(show);
    return this.changed();
  }

  // ---------- The night ----------

  nightBlocker(): string | null {
    const show = this.tonight();
    if (!show) return 'Nothing is on tonight.';
    if (this.state.live) return null;
    if (show.festival ? this.sim.city.area() !== 'strip' : !this.isMine(this.sim.city.area())) return show.festival ? 'The festival is at the old pier on The Strip.' : 'Go to your club first.';
    if (this.sim.activity.isBusy()) return 'You are busy.';
    if (toCalendar(this.now).hour < CLUB.showHour - 1) return `Doors open at ${CLUB.showHour - 1}:00.`;
    return this.sim.state.needs.energy < 12 ? 'You are too tired for this.' : null;
  }

  private startNight(): CommandResult {
    const blocked = this.nightBlocker();
    if (blocked) return fail(blocked);
    if (this.state.live) return ok;
    const show = this.tonight()!;
    show.sold = Math.min(this.capacity(show), show.demand);
    const full = show.sold >= this.capacity(show) * 0.95;
    const pool = NIGHT_MOMENTS.filter((m) => (m.id !== 'full' || full) && (!m.festival || show.festival) && m.id !== 'encore');
    const picked: NightMoment[] = [];
    // A festival always has one of its own moments in it.
    if (show.festival) picked.push(...pool.splice(pool.findIndex((m) => m.festival) + Math.floor(this.roll() * pool.filter((m) => m.festival).length), 1));
    while (picked.length < NIGHT.moments - 1) picked.push(...pool.splice(Math.floor(this.roll() * pool.length), 1));
    const order = (m: NightMoment) => (m.id === 'line' ? 0 : m.id === 'soundcheck' ? 1 : 2);
    picked.sort((a, b) => order(a) - order(b));
    this.state.live = { showId: show.id, moments: [...picked.map((m) => m.id), 'encore'], results: [], points: 0 };
    return this.changed();
  }

  live(): { live: LiveNight; show: Show } | null {
    const show = this.state.live && this.tonight();
    return show ? { live: this.state.live!, show } : null;
  }

  /** What's happening right now, or null when the night is over. */
  moment(): NightMoment | null {
    const live = this.state.live;
    return live ? NIGHT_MOMENTS.find((m) => m.id === live.moments[live.results.length]) ?? null : null;
  }

  odds(o: NightOption): number {
    const { skills } = this.sim.state.player;
    const lean = !o.leans ? 0 : o.leans === 'sound' || o.leans === 'lights' || o.leans === 'bar' ? this.state.rig[o.leans] / 10 : skills[o.leans] / 200;
    return o.chance >= 1 ? 1 : clamp(o.chance + lean, 0.05, 0.95);
  }

  private play(optionId: string): CommandResult {
    const m = this.moment();
    const live = this.live();
    const o = m?.options.find((x) => x.id === optionId);
    if (!m || !live || !o) return fail('That moment is over.');
    if (o.cost && !this.sim.empire.pay(o.cost, o.label, 'club')) return fail(`${this.sim.state.empire.name} can't pay for that.`);
    const won = this.roll() < this.odds(o);
    const points = won ? o.good : o.bad;
    live.live.points += points;
    live.live.results.push({ momentId: m.id, optionId, ok: won, points, text: (won ? o.win : o.fail).replaceAll('{artist}', live.show.acts[0]!.name) });
    if (o.leans && o.leans in this.sim.state.player.skills) this.sim.skills.gain(o.leans as 'management', 0.5);
    this.sim.needs.change({ energy: -4 });
    this.sim.clock.skip(Math.round((NIGHT.hours * 60) / NIGHT.moments));
    return this.changed();
  }

  /** 0-1 from how the moments went. */
  private score(points: number): number {
    return clamp(0.3 + (points / NIGHT.best) * 0.7, 0, 1);
  }

  private endNight(): CommandResult {
    const live = this.live();
    if (!live) return fail('Nothing is on.');
    if (this.moment()) return fail('The night is not over yet.');
    this.state.live = null;
    this.finish(live.show, this.score(live.live.points));
    this.sim.needs.change({ mood: 8 });
    return this.changed();
  }

  /** Counts the money and what people say. `night` is null when you weren't there. */
  private finish(show: Show, score: number | null): void {
    const site = this.site();
    this.state.shows = this.state.shows.filter((s) => s !== show);
    const director = (this.sim.directors.of('club')?.skill ?? 0) / 100;
    const night = score ?? clamp(NIGHT.alone + director * 0.28 + (this.roll() - 0.5) * 0.3, 0, 1);
    const capacity = this.capacity(show);
    const guests = Math.min(capacity, show.demand);
    const vibe = show.festival ? FESTIVAL.stages[show.stage]!.vibe : this.vibe();
    const tickets = guests * show.ticket;
    const bar = Math.round(guests * this.barEach(show) * (0.7 + night * 0.5));
    const where = show.festival ? FESTIVAL.name : this.state.name;
    this.sim.empire.book(tickets, `Tickets: ${show.acts[0]!.name}`, 'club');
    this.sim.empire.book(bar, `Bar: ${show.acts[0]!.name}`, 'club');
    const staff = show.festival ? 0 : site?.night ?? 0;
    if (staff > 0) this.sim.empire.pay(staff, 'Staff for the show', 'club');
    let merch = 0;
    for (const d of this.sim.state.empire.drops) {
      const at = show.acts.findIndex((a) => a.personId === d.personId);
      if (at < 0 || d.left === 0 || this.today < d.readyDay) continue;
      merch += this.sim.mgmt.sellMerch(d, Math.round(guests * MERCH_RULES.atShow * (at === 0 ? 1 : 0.4) * (0.6 + night * 0.8)), `at ${where}`);
    }
    const fill = guests / capacity;
    const gain = (night - 0.25) * fill * (show.festival ? 45 : 18);
    const most = site && !show.festival ? CLUB.buzzMax[site.id] : 100;
    this.state.buzz = clamp(this.state.buzz + (gain > 0 ? gain * Math.max(0, 1 - this.state.buzz / most) * 1.4 : gain), 0, 100);
    if (fill >= 0.9 && !show.festival) this.state.soldOut += 1;
    if (show.festival) this.state.lastFestival = show.day;
    show.acts.forEach((a, i) => {
      const p = this.sim.industry.person(a.personId);
      if (!p?.active) return;
      p.fame = Math.min(98, p.fame + CLUB.fame * (show.festival ? 2.2 : 1) * night * fill * (i === 0 ? 1 : 1.5) * Math.max(0.1, 1 - p.fame / 90));
      this.sim.relations.change(p.id, Math.round((night - 0.3) * 10), night > 0.4 ? `A good night at ${where}` : `A rough night at ${where}`);
    });
    const costs = show.acts.reduce((s, a) => s + a.fee, 0) + show.promo + staff + (show.festival ? FESTIVAL.permit + FESTIVAL.stages[show.stage]!.price : 0);
    const report: ShowReport = {
      id: show.id, festival: show.festival, day: show.day, name: show.acts[0]!.name, acts: show.acts.map((a) => a.personId), guests, capacity, tickets, bar, merch, costs,
      profit: tickets + bar + merch - costs, night, there: score !== null,
    };
    this.state.reports.push(report);
    if (this.state.reports.length > 40) this.state.reports.shift();
    if (score === null) {
      this.sim.messages.send(BRANDS.empireApp, `${nightWord(night)}: ${show.acts[0]!.name}`, `${guests.toLocaleString('en-US')} of ${capacity.toLocaleString('en-US')} people came to ${where}. ${report.profit >= 0 ? `It made ${formatMoney(report.profit)}` : `It lost ${formatMoney(-report.profit)}`} after all costs.`);
    }
    if (vibe > 0 && fill >= 0.9) this.sim.events.emit('notice', { text: `${show.acts[0]!.name} sold out ${where}.`, tone: 'good' });
    this.changed();
  }

  private changed(): CommandResult {
    this.sim.events.emit('empireChanged', {});
    return ok;
  }
}
