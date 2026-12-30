import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import { formatMoney, type Cents } from '../core/money';
import { nextFloat, pick } from '../core/rng';
import { MINUTES_PER_DAY, MINUTES_PER_HOUR, toCalendar } from '../core/time';
import { discover, isArtist, report, say, sortChirps, type Person } from '../industry';
import type { Contract, DealTerms, Meeting } from '../label';
import type { Booking } from '../relations';
import { SESSION } from '../../content/sessions';
import { BOND } from '../../content/relations';
import type { GenreId } from '../../content/music';
import {
  LABEL, LABEL_DEAL_IDS, LABEL_DEALS, potentialOf, SCOUT, SIGNING, TABLE, YOUR_LABEL, type LabelDealId,
} from '../../content/label';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface Prospect {
  person: Person;
  /** 1-5, or null while you don't know. */
  potential: number | null;
  /** Monthly listeners compared to four weeks ago: 0.2 is 20% up. */
  growth: number;
  /** Would they come and talk? */
  chance: 'yes' | 'maybe' | 'no';
}

/**
 * Finding and signing artists for your label: numbers anyone can see,
 * reports and tips on who has talent, and the meeting where you agree a deal.
 */
export class ScoutSystem implements System {
  readonly id = 'scouting';

  constructor(private sim: Simulation) {
    sim.handle('orderReport', ({ personId }) => this.order(personId));
    sim.handle('inviteArtist', ({ personId, at }) => this.invite(personId, at));
    sim.handle('startMeeting', () => this.start());
    sim.handle('offerDeal', ({ kind }) => this.offer(kind));
    sim.handle('pushDeal', ({ what }) => this.push(what));
    sim.handle('signDeal', () => this.sign());
    sim.handle('leaveMeeting', () => this.leave());
    sim.handle('debugLabel', () => this.debugLabel());
    sim.events.on('dayStarted', ({ time }) => {
      if (time.weekdayIndex === 1 && sim.label.active()) this.monday(time.day);
    });
  }

  private get state() {
    return this.sim.state.label;
  }

  private get now() {
    return this.sim.state.clock.totalMinutes;
  }

  private get today() {
    return toCalendar(this.now).day;
  }

  private roll(): number {
    return nextFloat(this.state.rng);
  }

  // ---------- Queries ----------

  /** The biggest artist who would think about your label, by fame. */
  reach(): number {
    return LABEL.reach(this.sim.label.prestige(), this.sim.property.site() ? this.sim.property.sound() : 0, this.sim.state.player.skills.business);
  }

  /** Whether you know how good someone could get. */
  knows(p: Person): boolean {
    return p.label === YOUR_LABEL || this.state.reports.includes(p.id) || this.sim.state.relations.collabs.some((c) => c.artistId === p.id);
  }

  potential(p: Person): number | null {
    return this.knows(p) ? potentialOf(p.talent) : null;
  }

  prospect(person: Person): Prospect {
    const then = person.history.at(-5) ?? person.fame;
    const best = this.bestInterest(person);
    return {
      person, potential: this.potential(person), growth: Math.pow(10, 0.06 * (person.fame - then)) - 1,
      chance: best >= SIGNING.meet ? 'yes' : best >= SIGNING.maybe ? 'maybe' : 'no',
    };
  }

  /** Artists without a label, biggest first. */
  prospects(genre?: GenreId): Prospect[] {
    return this.sim.industry.artists(genre).filter((p) => !p.label && this.sim.state.relations.beef?.id !== p.id).map((p) => this.prospect(p));
  }

  /** Artists someone told you about who are still free, newest first. */
  tips(): { prospect: Prospect; from: string | null }[] {
    return [...this.state.tips].reverse().flatMap((t) => {
      const p = this.sim.industry.person(t.artistId);
      return p?.active && !p.label ? [{ prospect: this.prospect(p), from: t.from === null ? null : this.sim.industry.person(t.from)?.name ?? 'A friend' }] : [];
    });
  }

  /** How they feel about a deal, 0-100: 50 or more and they sign. */
  interest(p: Person, kind: LabelDealId): number {
    const cfg = SIGNING.interest;
    const deal = LABEL_DEALS[kind];
    const bond = this.sim.relations.bond(p.id);
    const gap = this.reach() - p.fame;
    const taste = deal.appeal + deal.taste[p.trait] + (this.state.meeting?.artistId === p.id ? this.state.meeting.boost : 0);
    if (p.label === YOUR_LABEL) return clamp(cfg.base + (bond - cfg.renewFrom) * cfg.renewBond + Math.min(0, gap) * 0.4 + taste, 0, 100);
    return clamp(cfg.base + clamp(gap, -cfg.gapMax, cfg.gapMax) * cfg.gap + (bond - cfg.bondFrom) * cfg.bond + taste, 0, 100);
  }

  private bestInterest(p: Person): number {
    return Math.max(...LABEL_DEAL_IDS.map((k) => this.interest(p, k)));
  }

  terms(p: Person, kind: LabelDealId): DealTerms {
    const d = LABEL_DEALS[kind];
    const step = 5000;
    return { kind, royalty: d.royalty, shows: d.shows, weeks: d.weeks, advance: Math.round((SIGNING.advance(p.fame) * d.advance) / step) * step };
  }

  // ---------- Scouting ----------

  reportBlocker(p: Person): string | null {
    if (this.knows(p)) return 'You already know.';
    return this.state.cash < this.reportCost() ? `${this.state.name} can't pay for that.` : null;
  }

  /** Free with your own scout. */
  reportCost(): Cents {
    return this.sim.label.worker('scout') ? 0 : SCOUT.report;
  }

  private order(personId: number): CommandResult {
    const p = this.sim.industry.person(personId);
    if (!this.sim.label.active() || !p || !isArtist(p)) return fail('Unknown artist.');
    const blocked = this.reportBlocker(p);
    if (blocked) return fail(blocked);
    const cost = this.reportCost();
    if (cost > 0) this.sim.label.pay(cost, `Scouting report: ${p.name}`, 'other');
    this.state.reports.push(p.id);
    this.sim.skills.gain('business', 0.3);
    return this.sim.label.changed();
  }

  private monday(day: number): void {
    const s = this.state;
    s.tips = s.tips.filter((t) => day - t.day < SCOUT.tipDays && !this.sim.industry.person(t.artistId)?.label);
    s.reports = s.reports.filter((id) => this.sim.industry.person(id)?.active);
    for (const id of Object.keys(s.askAgain)) if (s.askAgain[Number(id)]! <= day) delete s.askAgain[Number(id)];
    const friends = this.sim.state.relations.contacts.filter((c) => c.known && c.bond >= BOND.friend && this.sim.industry.person(c.id)?.active);
    if (friends.length > 0 && this.roll() < SCOUT.tipChance) this.tip(pick(s.rng, friends).id, day);
    const scout = this.sim.label.worker('scout');
    if (scout && this.roll() < SCOUT.staffTipChance + scout.skill / 250) this.tip(null, day);
  }

  /** Somebody good that few people know, and that you could get. */
  private tip(from: number | null, day: number): void {
    const reach = this.reach() + 6;
    const pool = this.sim.industry.artists().filter((p) => !p.label && p.id !== from && p.fame <= reach && p.talent >= SCOUT.tipTalent && p.careerWeeks < p.primeWeeks && !this.state.tips.some((t) => t.artistId === p.id));
    // A good scout finds the best ones.
    const scout = from === null ? this.sim.label.worker('scout')?.skill ?? 0 : 40;
    const sorted = pool.sort((a, b) => b.talent - a.talent);
    const fresh = pool.length === 0 || this.roll() < SCOUT.newcomer;
    const p = fresh ? discover(this.sim.state.industry, day, SCOUT.tipTalent + this.roll() * scout * 0.12) : sorted[Math.floor(this.roll() * Math.max(1, sorted.length * (1 - scout / 130)))] ?? sorted[0]!;
    this.state.tips.push({ artistId: p.id, from, day });
    if (this.state.tips.length > SCOUT.tipsKept) this.state.tips.shift();
    if (!this.state.reports.includes(p.id)) this.state.reports.push(p.id);
    const friend = from === null ? undefined : this.sim.industry.person(from);
    if (friend) this.sim.relations.tell(friend, 'tip', { other: p.name });
    else this.sim.events.emit('notice', { text: `Your scout found someone: ${p.name}.`, tone: 'info' });
    this.sim.label.changed();
  }

  // ---------- Inviting ----------

  inviteBlocker(p: Person): string | null {
    const s = this.sim;
    if (!s.label.active()) return 'Register your label first.';
    if (!s.property.site()) return 'You need a studio to meet people in.';
    if (s.state.relations.beef?.id === p.id) return 'You two are fighting.';
    if (s.sessions.booking(p.id)) return 'You already have something planned.';
    if (s.state.relations.bookings.length >= SESSION.maxBooked) return 'You have enough planned.';
    const c = s.label.contractWith(p.id);
    if (c && c.endsDay - this.today > SIGNING.renewDays) return 'Their contract still runs for a while.';
    if (!c && p.label) return `Signed to ${s.industry.labelName(p)}.`;
    if (!c && s.label.roster().length >= s.label.slots()) return 'You have all the artists you can look after.';
    const wait = (this.state.askAgain[p.id] ?? 0) - this.today;
    return wait > 0 ? `Ask again in ${wait} day${wait === 1 ? '' : 's'}.` : null;
  }

  /** Times they could come by. */
  slots(p: Person): number[] {
    const day = this.now - (this.now % MINUTES_PER_DAY);
    const free = [[0, 17], [1, 12], [1, 17], [2, 13], [3, 16]].map(([d, h]) => day + d! * MINUTES_PER_DAY + h! * MINUTES_PER_HOUR)
      .filter((at) => at >= this.now + SESSION.notice && !this.sim.sessions.clashes(at));
    const skip = free.length > 3 ? p.id % (free.length - 2) : 0;
    return free.slice(skip, skip + 3);
  }

  private invite(personId: number, at: number): CommandResult {
    const p = this.sim.industry.person(personId);
    if (!p?.active || !isArtist(p)) return fail('Unknown artist.');
    const blocked = this.inviteBlocker(p);
    if (blocked) return fail(blocked);
    if (!this.slots(p).includes(at)) return fail('That time no longer works.');
    const best = this.bestInterest(p);
    const comes = best >= SIGNING.meet || (best >= SIGNING.maybe && this.roll() < (best - SIGNING.maybe) / (SIGNING.meet - SIGNING.maybe));
    if (!comes) {
      this.state.askAgain[p.id] = this.today + SIGNING.againDays;
      this.sim.relations.tell(p, p.label === YOUR_LABEL ? 'wontRenew' : 'meetNo', { label: this.state.name });
      this.sim.label.changed();
      return ok;
    }
    this.sim.sessions.bookMeeting(p, at);
    this.sim.relations.tell(p, 'meetYes', { label: this.state.name, time: this.sim.relations.when(at) });
    return this.sim.label.changed();
  }

  // ---------- The meeting ----------

  startBlocker(b: Booking | null = this.sim.sessions.here()): string | null {
    if (this.sim.activity.isBusy()) return 'You are busy.';
    return b?.meeting ? null : 'Nobody is waiting for you here.';
  }

  private line(p: Person, id: keyof typeof TABLE): string {
    const lines: Partial<Record<string, string[]>> & { any: string[] } = TABLE[id];
    return pick(this.state.rng, [...(lines[p.trait] ?? []), ...(lines[p.trait] ?? []), ...lines.any]);
  }

  private start(): CommandResult {
    const b = this.sim.sessions.here();
    const blocked = this.startBlocker(b);
    const p = b && this.sim.industry.person(b.artistId);
    if (blocked || !b || !p) return fail(blocked ?? 'They left.');
    this.sim.sessions.meetingStarted(b);
    const contract = this.sim.label.contractWith(p.id);
    this.state.meeting = {
      artistId: p.id, contractId: contract?.id ?? null, refused: [], offer: null, boost: Math.max(0, SIGNING.meet - this.bestInterest(p)), interest: 0, pushed: null, pushOk: null, said: this.line(p, contract ? 'renew' : 'open'),
    };
    if (!this.state.reports.includes(p.id)) this.state.reports.push(p.id); // you hear them sing
    this.sim.clock.skip(SIGNING.minutes / 2);
    return this.sim.label.changed();
  }

  /** You and the person at the table. */
  table(): { meeting: Meeting; person: Person } | null {
    const meeting = this.state.meeting;
    const person = meeting && this.sim.industry.person(meeting.artistId);
    return meeting && person ? { meeting, person } : null;
  }

  private offer(kind: LabelDealId): CommandResult {
    const t = this.table();
    if (!t || !LABEL_DEALS[kind]) return fail('The meeting is over.');
    const { meeting: m, person: p } = t;
    if (m.pushed) return fail('You already settled on a deal.');
    if (m.refused.includes(kind)) return fail('They already said no to that.');
    const interest = this.interest(p, kind);
    if (interest < SIGNING.sign) {
      m.refused.push(kind);
      m.said = this.line(p, 'no');
      if (m.refused.length >= SIGNING.patience) return this.walkOut(p, `${p.name} turned you down.`);
      return this.sim.label.changed();
    }
    Object.assign(m, { offer: this.terms(p, kind), interest, said: this.line(p, 'like') });
    return this.sim.label.changed();
  }

  /** What pushing would get you. */
  pushed(offer: DealTerms, what: 'advance' | 'share'): DealTerms {
    const c = SIGNING.push;
    return what === 'advance'
      ? { ...offer, advance: Math.round((offer.advance * c.advance) / 5000) * 5000 }
      : { ...offer, royalty: Math.round((offer.royalty - (offer.kind === 'split' ? c.splitRoyalty : c.royalty)) * 1000) / 1000 };
  }

  pushOdds(interest: number): number {
    const c = SIGNING.push;
    return clamp(c.base + (interest - SIGNING.sign) * c.interest + this.sim.state.player.skills.business * c.business, 0.05, 0.92);
  }

  private push(what: 'advance' | 'share'): CommandResult {
    const t = this.table();
    if (!t?.meeting.offer) return fail('Pick a deal first.');
    const { meeting: m, person: p } = t;
    if (m.pushed) return fail('You already tried.');
    m.pushed = what;
    m.pushOk = this.roll() < this.pushOdds(m.interest);
    this.sim.skills.gain('business', 1);
    if (m.pushOk) {
      m.offer = this.pushed(m.offer!, what);
      m.said = this.line(p, 'pushYes');
      return this.sim.label.changed();
    }
    m.interest -= SIGNING.push.cost;
    this.sim.relations.change(p.id, SIGNING.push.bond, 'You pushed too hard in the meeting');
    if (m.interest < SIGNING.sign - SIGNING.push.cost / 2) return this.walkOut(p, `${p.name} got up and left.`);
    m.said = this.line(p, 'pushNo');
    return this.sim.label.changed();
  }

  signBlocker(): string | null {
    const m = this.state.meeting;
    if (!m?.offer) return 'Pick a deal first.';
    if (this.state.cash < m.offer.advance) return `${this.state.name} is ${formatMoney(m.offer.advance - this.state.cash)} short for the advance.`;
    return null;
  }

  private sign(): CommandResult {
    const t = this.table();
    const blocked = this.signBlocker();
    if (!t || blocked) return fail(blocked ?? 'The meeting is over.');
    const { meeting: m, person: p } = t;
    const terms = m.offer!;
    this.sim.label.pay(terms.advance, `Advance: ${p.name}`, 'advances');
    const old = m.contractId === null ? undefined : this.sim.label.contract(m.contractId);
    if (old) old.status = 'ended';
    this.contract(p, terms, old);
    this.end();
    this.sim.relations.change(p.id, SIGNING.bondUp, old ? 'You renewed the contract' : `They signed to ${this.state.name}`);
    if (!old) {
      const { industry } = this.sim.state;
      report(industry, 'signed', this.now + 90, { artist: p.name, label: this.state.name });
      say(industry, p, 'signed', this.now + 60, { label: this.state.name });
      sortChirps(industry);
      this.sim.needs.change({ mood: 8 });
    }
    this.sim.skills.gain('management', 2);
    this.sim.skills.gain('business', 1.5);
    this.sim.events.emit('notice', { text: old ? `${p.name} stays with ${this.state.name}.` : `${p.name} signed to ${this.state.name}.`, tone: 'good' });
    return this.sim.label.changed();
  }

  private contract(p: Person, terms: DealTerms, old?: Contract): Contract {
    const c: Contract = {
      ...terms, id: this.state.nextContractId++, artistId: p.id, artist: p.name, status: 'active', signedDay: this.today, endsDay: this.today + terms.weeks * 7,
      signedFame: p.fame, balance: terms.advance, pending: 0, unpaid: 0, received: 0, paid: 0, progress: old?.progress ?? 0.35,
      lastRelease: old?.lastRelease ?? this.today, attention: this.now, issue: null, issueFrom: this.today + 14, promise: null, endNotice: false,
    };
    this.state.contracts.push(c);
    p.label = YOUR_LABEL;
    p.contractUntil = c.endsDay;
    const contact = this.sim.relations.contact(p.id);
    contact.known = true;
    contact.met = true;
    if (!old) contact.bond = Math.max(contact.bond, SIGNING.startBond);
    return c;
  }

  private walkOut(p: Person, text: string): CommandResult {
    this.state.askAgain[p.id] = this.today + SIGNING.againDays;
    this.end();
    this.sim.events.emit('notice', { text, tone: 'bad' });
    return this.sim.label.changed();
  }

  /** You let them go without a deal. */
  private leave(): CommandResult {
    const t = this.table();
    if (!t) return fail('The meeting is over.');
    this.state.askAgain[t.person.id] = this.today + 3;
    this.end();
    return this.sim.label.changed();
  }

  private end(): void {
    this.state.meeting = null;
    this.sim.clock.skip(SIGNING.minutes / 2);
  }

  /** Someone left your label: they don't come right back. */
  left(p: Person): void {
    this.state.askAgain[p.id] = this.today + SIGNING.againDays * 3;
  }

  // ---------- Playtesting ----------

  /** A label with money and two artists with songs ready to go. */
  private debugLabel(): CommandResult {
    const s = this.sim;
    if (!s.label.active()) {
      s.economy.record(LABEL.registerFee + 1_000_000, 'Debug cash', 'debug');
      const made = s.dispatch('foundLabel', { name: this.state.name, money: 1_000_000 });
      if (!made.ok) return made;
    }
    const pool = this.prospects().filter((x) => x.person.fame > 25 && x.person.fame < 55 && x.person.talent > 50).map((x) => x.person);
    while (s.label.roster().length < Math.min(2, s.label.slots()) && pool.length > 0) {
      const p = pool.splice(Math.floor(this.roll() * pool.length), 1)[0]!;
      const c = this.contract(p, this.terms(p, 'classic'));
      c.progress = 1;
      this.tip(null, this.today);
    }
    return s.label.changed();
  }
}
