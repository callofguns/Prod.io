import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import { formatMoney, type Cents } from '../core/money';
import { nextFloat } from '../core/rng';
import { toCalendar } from '../core/time';
import type { Debt } from '../core/state';
import { BILLING_HOUR, monthlyPayment } from '../../content/living';
import { BRANDS } from '../../content/brands';
import { EQUIPMENT, EQUIPMENT_SLOTS, PROPERTY, SITES, SITE_IDS, SOUND, type EquipmentSlot, type Site, type SiteId } from '../../content/business';

export type Tenure = 'rent' | 'buy' | 'mortgage';
const MORTGAGE_ID = 'mortgage';
const BEST_SOUND = SOUND.base + SITES.foundry.build + EQUIPMENT_SLOTS.reduce((s, k) => s + EQUIPMENT[k].levels.at(-1)!.sound, 0);

/**
 * The building your studio is in, and what's inside it. You rent or buy at
 * the agency, one place at a time; equipment moves with you.
 */
export class PropertySystem implements System {
  readonly id = 'property';

  constructor(private sim: Simulation) {
    sim.handle('takeSite', ({ site, how }) => this.take(site, how));
    sim.handle('leaveSite', () => this.leave());
    sim.handle('buyEquipment', ({ slot }) => this.upgrade(slot));
    sim.handle('repairEquipment', ({ slot }) => this.repair(slot));
    sim.handle('renameStudio', ({ name }) => {
      const clean = name.trim();
      if (!clean) return fail('Give your studio a name.');
      if (clean.length > 28) return fail('Keep the name under 28 characters.');
      this.state.name = clean;
      return this.changed();
    });
    sim.handle('debugStudio', ({ site }) => {
      if (this.state.lease) this.close();
      this.open(site, 'rent', 0);
      return ok;
    });
    sim.events.on('hour', ({ time }) => {
      if (time.hour === BILLING_HOUR && time.weekdayIndex === 1) this.weeklyRent(time.day);
    });
    sim.events.on('dayStarted', () => this.wear());
    sim.events.on('cashChanged', ({ cash }) => {
      if (!this.state.hinted && !this.state.lease && cash >= PROPERTY.hintCash && this.now > 10 * 1440) this.hint();
    });
  }

  private get state() {
    return this.sim.state.business;
  }

  private get now() {
    return this.sim.state.clock.totalMinutes;
  }

  // ---------- Queries ----------

  site(): Site | null {
    return this.state.lease ? SITES[this.state.lease.site] : null;
  }

  isMine(area: string): boolean {
    return this.state.lease?.site === area;
  }

  /** Standing inside your own studio. */
  inside(): boolean {
    return this.isMine(this.sim.city.area());
  }

  /** What works right now: broken things count one level lower. */
  level(slot: EquipmentSlot): number {
    return Math.max(0, this.state.equipment[slot] - (this.state.broken.includes(slot) ? 1 : 0));
  }

  /** How good a studio sounds and looks, 0-100. */
  sound(site: Site | null = this.site()): number {
    if (!site) return 0;
    return SOUND.base + site.build + EQUIPMENT_SLOTS.reduce((s, k) => s + EQUIPMENT[k].levels[this.level(k)]!.sound, 0);
  }

  /** 0 for a bare room up to 1 for the best studio in the game. */
  shine(): number {
    return this.site() ? Math.max(0, Math.min(1, (this.sound() - SOUND.base) / (BEST_SOUND - SOUND.base))) : 0;
  }

  /** Multiplies the score of a beat you make right here. */
  beatFactor(): number {
    return this.inside() ? 1 + this.shine() * SOUND.beatBonus : 1;
  }

  sessionQuality(): number {
    return Math.round(this.shine() * SOUND.sessionBonus);
  }

  /** What you get for your current place if you leave it. */
  payout(): Cents {
    const lease = this.state.lease;
    if (!lease) return 0;
    if (lease.tenure === 'rent') return lease.deposit - this.rentOwed();
    return Math.round(SITES[lease.site].price * (1 - PROPERTY.sellingFee)) - (this.mortgage()?.balance ?? 0);
  }

  mortgage(): Debt | undefined {
    return this.sim.state.finance.debts.find((d) => d.id === MORTGAGE_ID);
  }

  /** Paid on the day itself, and what follows. Leaving your current place is counted separately. */
  terms(site: SiteId, how: Tenure): { now: Cents; weekly: Cents; monthly: Cents; apr: number } {
    const s = SITES[site];
    const apr = PROPERTY.mortgage.apr(this.sim.state.finance.credit);
    if (how === 'rent') return { now: s.rent * PROPERTY.depositWeeks, weekly: s.rent, monthly: 0, apr };
    if (how === 'buy') return { now: s.price, weekly: 0, monthly: 0, apr };
    const down = Math.round(s.price * PROPERTY.mortgage.down);
    return { now: down, weekly: 0, monthly: monthlyPayment(s.price - down, apr, PROPERTY.mortgage.months), apr };
  }

  /** Why you can't take a place on these terms, or null. */
  takeBlocker(site: SiteId, how: Tenure): string | null {
    const lease = this.state.lease;
    if (lease?.site === site && (how === 'rent' || lease.tenure === 'own')) return lease.tenure === 'own' ? 'You own this.' : 'You rent this.';
    if (this.sim.activity.isBusy()) return 'You are busy.';
    if (this.sim.bookings.running().length > 0) return 'Wait until the sessions in your studio are done.';
    if (how === 'mortgage' && this.sim.state.finance.credit < PROPERTY.mortgage.minCredit) return `${BRANDS.bank} wants a credit score of ${PROPERTY.mortgage.minCredit}. Yours is ${this.sim.state.finance.credit}.`;
    const need = this.terms(site, how).now - this.payout() + this.sim.bookings.lastPay(this.sim.bookings.tooMany(SITES[site].rooms));
    if (this.sim.state.player.cash < need) return `You need ${formatMoney(need)} on your account.`;
    return null;
  }

  // ---------- Moving ----------

  private take(site: SiteId, how: Tenure): CommandResult {
    if (!SITE_IDS.includes(site)) return fail('Unknown building.');
    if (this.sim.city.area() !== 'realty') return fail(`Come by ${BRANDS.realty} in the Arts District.`);
    const blocked = this.takeBlocker(site, how);
    if (blocked) return fail(blocked);
    const t = this.terms(site, how);
    const s = SITES[site];
    const stay = this.state.lease?.site === site;
    if (this.state.lease) this.settle();
    this.sim.economy.record(-t.now, how === 'rent' ? `Deposit: ${s.name}` : how === 'buy' ? `Bought ${s.name}` : `Down payment: ${s.name}`, 'studio');
    if (how === 'mortgage') {
      this.sim.state.finance.debts.push({ id: MORTGAGE_ID, label: 'Mortgage', kind: 'mortgage', balance: s.price - t.now, apr: t.apr, minMonthlyPayment: t.monthly });
      this.sim.events.emit('debtsChanged', { debts: this.sim.state.finance.debts, credit: this.sim.state.finance.credit });
    }
    if (stay) {
      this.state.lease = { ...this.state.lease!, tenure: 'own', deposit: 0, missed: 0 };
      return this.changed();
    }
    if (this.state.lease) this.close();
    this.open(site, how === 'rent' ? 'rent' : 'own', how === 'rent' ? t.now : 0);
    this.sim.needs.change({ mood: 10 });
    this.sim.events.emit('notice', { text: `${s.name} is yours. The keys are in your pocket.`, tone: 'good' });
    return ok;
  }

  private open(site: SiteId, tenure: 'rent' | 'own', deposit: Cents): void {
    const { day } = toCalendar(this.now);
    this.state.lease = { site, tenure, since: day, deposit, paidDay: day, missed: 0 };
    this.state.hinted = true;
    this.sim.bookings.opened();
    this.sim.sessions.moved();
    this.changed();
  }

  /** Money for the place you leave: your deposit, or the sale minus what you owe on it. */
  private settle(): void {
    const lease = this.state.lease!;
    const s = SITES[lease.site];
    if (lease.tenure === 'rent') {
      const owed = this.rentOwed();
      if (owed > 0) {
        this.sim.economy.record(-owed, `Last rent: ${s.name}`, 'studio');
        this.sim.bookings.cost(owed);
      }
      if (lease.deposit > 0) this.sim.economy.record(lease.deposit, `Deposit back: ${s.name}`, 'studio');
      return;
    }
    this.sim.economy.record(this.payout(), `Sold ${s.name}`, 'studio');
    this.sim.state.finance.debts = this.sim.state.finance.debts.filter((d) => d.id !== MORTGAGE_ID);
    this.sim.events.emit('debtsChanged', { debts: this.sim.state.finance.debts, credit: this.sim.state.finance.credit });
  }

  /** Clears out the current place. Equipment and reviews stay with you. */
  private close(): void {
    const here = this.inside();
    this.sim.bookings.closed();
    this.state.lease = null;
    if (here) this.sim.city.moveTo('arts', 'curb');
    this.sim.sessions.moved();
  }

  /** Why you can't give up your studio right now, or null. */
  leaveBlocker(): string | null {
    if (this.sim.bookings.running().length > 0) return 'Wait until the sessions in your studio are done.';
    const left = this.sim.state.player.cash + this.payout() - this.sim.bookings.lastPay(this.state.staff);
    return left < 0 ? `You are ${formatMoney(-left)} short of what you still owe.` : null;
  }

  private leave(): CommandResult {
    if (!this.state.lease) return fail('You have no studio.');
    if (this.sim.city.area() !== 'realty') return fail(`Come by ${BRANDS.realty} in the Arts District.`);
    const blocked = this.leaveBlocker();
    if (blocked) return fail(blocked);
    this.settle();
    this.sim.bookings.disband(true);
    this.close();
    return this.changed();
  }

  /** Rent for the days since you last paid. */
  rentOwed(): Cents {
    const lease = this.state.lease;
    if (!lease || lease.tenure === 'own') return 0;
    return Math.round((SITES[lease.site].rent * Math.min(7, toCalendar(this.now).day - lease.paidDay)) / 7);
  }

  private weeklyRent(today: number): void {
    const lease = this.state.lease;
    const rent = this.rentOwed();
    if (!lease || rent === 0) return;
    const s = SITES[lease.site];
    const paid = this.sim.bills.pay(`Rent, ${s.name}`, rent, PROPERTY.lateFee, BRANDS.realty, 'studio');
    lease.paidDay = today;
    this.sim.bookings.cost(rent);
    lease.missed = paid ? 0 : lease.missed + 1;
    if (lease.missed < PROPERTY.maxMissed) return;
    this.sim.messages.send(BRANDS.realty, `Your lease on ${s.name} has ended`, `We didn't get rent for ${PROPERTY.maxMissed} weeks, so we had to give ${s.name} to someone else and keep the deposit. Your team has gone home, and your equipment is in storage until you find a new place.`);
    this.sim.bookings.disband(false);
    this.close();
    this.changed();
  }

  // ---------- Equipment ----------

  /** The next level of something, or null when you have the best. */
  next(slot: EquipmentSlot) {
    return EQUIPMENT[slot].levels[this.state.equipment[slot] + 1] ?? null;
  }

  repairCost(slot: EquipmentSlot): Cents {
    return Math.round((EQUIPMENT[slot].levels[this.state.equipment[slot]]!.price * SOUND.repair) / 100) * 100;
  }

  private upgrade(slot: EquipmentSlot): CommandResult {
    const next = EQUIPMENT[slot] ? this.next(slot) : null;
    if (!this.state.lease) return fail('You need a studio to put it in.');
    if (!next) return fail('You already have the best.');
    if (this.sim.state.player.cash < next.price) return fail(`Card declined. ${next.name} costs ${formatMoney(next.price)}.`);
    this.sim.economy.record(-next.price, `Studio: ${next.name}`, 'studio');
    this.state.equipment[slot] += 1;
    this.state.broken = this.state.broken.filter((b) => b !== slot);
    this.sim.events.emit('notice', { text: `${next.name} is set up in your studio.`, tone: 'good' });
    return this.changed();
  }

  private repair(slot: EquipmentSlot): CommandResult {
    if (!this.state.broken.includes(slot)) return fail('Nothing to repair.');
    const price = this.repairCost(slot);
    if (this.sim.state.player.cash < price) return fail(`Card declined. The repair costs ${formatMoney(price)}.`);
    this.sim.economy.record(-price, `Repair: ${EQUIPMENT[slot].levels[this.state.equipment[slot]]!.name}`, 'studio');
    this.sim.bookings.cost(price);
    this.state.broken = this.state.broken.filter((b) => b !== slot);
    return this.changed();
  }

  private wear(): void {
    if (!this.state.lease) return;
    for (const slot of EQUIPMENT_SLOTS) {
      if (this.state.equipment[slot] === 0 || this.state.broken.includes(slot) || nextFloat(this.state.rng) >= SOUND.breaks) continue;
      this.state.broken.push(slot);
      const item = EQUIPMENT[slot].levels[this.state.equipment[slot]]!.name;
      const manager = this.sim.bookings.manager();
      if (manager && this.repair(slot).ok) this.sim.messages.send(manager.name, `Fixed: ${item}`, `${item} stopped working this morning. I had it repaired for ${formatMoney(this.repairCost(slot))}. No sessions lost.`);
      else this.sim.messages.send(this.state.name, `${item} is broken`, `It needs a repair for ${formatMoney(this.repairCost(slot))}. Until then the studio sounds worse, and people will notice. You can order it in ${BRANDS.studioApp}.`);
      this.changed();
    }
  }

  private hint(): void {
    this.state.hinted = true;
    this.sim.messages.send('Mo Lavelle', 'Ever thought about your own room?', `You are doing well enough to stop working next to your fridge. ${BRANDS.realty} in the Arts District rents out small studios, ${formatMoney(SITES.dock.rent * PROPERTY.depositWeeks).replace('.00', '')} down for the cheapest. Rent the room out by the hour when you don't need it and it can pay for itself.`);
  }

  private changed(): CommandResult {
    this.sim.events.emit('businessChanged', {});
    return ok;
  }
}
