import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import { formatMoney, type Cents } from '../core/money';
import { nextFloat, pick } from '../core/rng';
import { toCalendar } from '../core/time';
import type { Person } from '../industry';
import type { Job, Managed, MerchDrop } from '../empire';
import { YOUR_LABEL } from '../../content/label';
import { JOBS, MERCH, MERCH_IDS, MERCH_RULES, MGMT, MGMT_MOOD, type JobKind, type MerchId } from '../../content/empire';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface Candidate {
  person: Person;
  interest: number;
  /** Day you can ask again, if they said no. */
  again: number | null;
}

/**
 * Artist management: you look after a few artists for a part of what they
 * earn. Jobs come in, you say yes, no or ask for more, and tired artists need
 * rest. You also order merch for them and for the artists on your label.
 */
export class ManagementSystem implements System {
  readonly id = 'mgmt';

  constructor(private sim: Simulation) {
    sim.handle('askToManage', ({ personId, cut }) => this.ask(personId, cut));
    sim.handle('dropManaged', ({ managedId }) => {
      const m = this.managed(managedId);
      if (!m) return fail('You already went separate ways.');
      this.state.managed = this.state.managed.filter((x) => x !== m);
      sim.relations.change(m.personId, -8, 'You stopped managing them');
      return this.changed();
    });
    sim.handle('answerJob', ({ managedId, jobId, answer }) => this.answer(managedId, jobId, answer));
    sim.handle('orderMerch', ({ personId, item, size, price }) => this.order(personId, item, size, price));
    sim.events.on('dayStarted', ({ time }) => {
      if (!this.active()) return;
      for (const m of [...this.state.managed]) this.day(m, time.day);
      if (time.weekdayIndex === 1) this.monday(time.day);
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
    return this.sim.empire.runs('mgmt');
  }

  managed(id: number): Managed | undefined {
    return this.state.managed.find((m) => m.id === id);
  }

  managerOf(personId: number): Managed | undefined {
    return this.state.managed.find((m) => m.personId === personId);
  }

  slots(): number {
    const { management } = this.sim.state.player.skills;
    return MGMT.base + MGMT.skill.filter((s) => management >= s).length + (this.sim.directors.of('mgmt') ? 1 : 0);
  }

  /** How known you are as a manager, 0-1. */
  name(): number {
    return MGMT.name(this.state.commission, this.state.managed.length);
  }

  reach(): number {
    return MGMT.reach(this.name(), this.sim.state.player.skills.management);
  }

  /** How much someone wants you as their manager, 0-100. */
  interest(p: Person, cut: number): number {
    const i = MGMT.interest;
    return clamp(i.base + (this.sim.relations.bond(p.id) - i.bondFrom) * i.bond + this.name() * i.name + (p.label === YOUR_LABEL ? i.own : 0)
      - (cut > MGMT.cuts[0] ? i.cut : 0) - Math.max(0, p.fame - this.reach()) * i.gap, 0, 100);
  }

  /** People you know who could use a manager, most interested first. */
  candidates(): Candidate[] {
    const day = this.today;
    return this.sim.industry.artists().filter((p) => {
      const c = this.sim.relations.find(p.id);
      return !this.managerOf(p.id) && this.sim.state.relations.beef?.id !== p.id && (c?.known || c?.met || p.label === YOUR_LABEL);
    }).map((person) => ({ person, interest: this.interest(person, MGMT.cuts[0]), again: (this.state.askAgain[person.id] ?? 0) > day ? this.state.askAgain[person.id]! : null }))
      .sort((a, b) => b.interest - a.interest || b.person.fame - a.person.fame);
  }

  askBlocker(p: Person): string | null {
    if (this.managerOf(p.id)) return 'You already manage them.';
    if (this.state.managed.length >= this.slots()) return `You can look after ${this.slots()} artists. A better Management skill or a director makes room for more.`;
    if ((this.state.askAgain[p.id] ?? 0) > this.today) return `${p.name} said no. Give it some time.`;
    return null;
  }

  jobBlocker(m: Managed, job: Job): string | null {
    return m.tired >= MGMT.burnt || m.tired + JOBS[job.kind].tires * 0.5 > 100 ? `${m.name} is worn out and needs rest.` : null;
  }

  pushOdds(): number {
    return Math.min(0.92, MGMT.push.base + this.sim.state.player.skills.business * MGMT.push.business + this.name() * 0.12);
  }

  /** "Loves this", "Hates this" or nothing in between. */
  taste(p: Person, kind: JobKind): number {
    return JOBS[kind].taste[p.trait] ?? 0;
  }

  tiredWord(m: Managed): string {
    return m.tired >= MGMT.burnt ? 'Worn out' : m.tired >= MGMT.tired ? 'Tired' : m.tired >= 30 ? 'Busy' : 'Fresh';
  }

  // ---------- Signing ----------

  private ask(personId: number, cut: number): CommandResult {
    const p = this.sim.industry.person(personId);
    if (!this.active()) return fail('Start management first.');
    if (!p?.active) return fail('They stopped making music.');
    if (!(MGMT.cuts as readonly number[]).includes(cut)) return fail('Pick one of the cuts.');
    const blocked = this.askBlocker(p);
    if (blocked) return fail(blocked);
    this.sim.skills.gain('management', 0.6);
    if (this.interest(p, cut) < MGMT.sign) {
      this.state.askAgain[p.id] = this.today + MGMT.againDays;
      this.sim.relations.tell(p, 'manageNo');
      this.sim.events.emit('notice', { text: `${p.name} doesn't want you as a manager yet.`, tone: 'info' });
      return this.changed();
    }
    this.state.managed.push({
      id: this.state.nextManagedId++, personId: p.id, name: p.name, cut, sinceDay: this.today, endsDay: this.today + MGMT.weeks * 7, tired: 15, jobs: [],
      earned: 0, made: 0, lastJobDay: this.today,
    });
    const m = this.state.managed.at(-1)!;
    this.offer(m, p, this.today);
    this.sim.relations.change(p.id, 5, 'You manage them now');
    this.sim.relations.tell(p, 'manageYes');
    this.sim.events.emit('notice', { text: `You are ${p.name}'s manager now.`, tone: 'good' });
    return this.changed();
  }

  // ---------- Jobs ----------

  private offer(m: Managed, p: Person, day: number): void {
    const { rng } = this.state;
    const kinds = (Object.keys(JOBS) as JobKind[]).filter((k) => p.fame >= JOBS[k].minFame && !m.jobs.some((j) => j.kind === k && k === 'tour'));
    let at = this.roll() * kinds.reduce((s, k) => s + JOBS[k].weight, 0);
    const kind = kinds.find((k) => (at -= JOBS[k].weight) < 0) ?? 'show';
    const def = JOBS[kind];
    const fee = Math.max(2_500, Math.round((def.fee(p.fame) * (0.75 + this.roll() * 0.6)) / 2_500) * 2_500);
    m.jobs.push({ id: this.state.nextJobId++, kind, from: pick(rng, def.from), what: pick(rng, def.what), fee, untilDay: day + MGMT.jobDays, pushed: false });
  }

  private answer(managedId: number, jobId: number, answer: 'yes' | 'no' | 'push'): CommandResult {
    const m = this.managed(managedId);
    const job = m?.jobs.find((j) => j.id === jobId);
    const p = m && this.sim.industry.person(m.personId);
    if (!m || !job || !p) return fail('That job is gone.');
    if (answer === 'no') {
      m.jobs = m.jobs.filter((j) => j !== job);
      return this.changed();
    }
    if (answer === 'push') {
      if (job.pushed) return fail('You already asked for more.');
      this.sim.skills.gain('business', 0.5);
      if (this.roll() < this.pushOdds()) {
        job.pushed = true;
        job.fee = Math.round((job.fee * MGMT.push.more) / 2_500) * 2_500;
        this.sim.events.emit('notice', { text: `${job.from} pays ${formatMoney(job.fee)} now.`, tone: 'good' });
      } else {
        m.jobs = m.jobs.filter((j) => j !== job);
        this.sim.events.emit('notice', { text: `${job.from} found somebody cheaper.`, tone: 'bad' });
      }
      return this.changed();
    }
    const blocked = this.jobBlocker(m, job);
    if (blocked) return fail(blocked);
    const def = JOBS[job.kind];
    const worn = m.tired >= MGMT.tired;
    const taste = this.taste(p, job.kind);
    m.jobs = m.jobs.filter((j) => j !== job);
    m.tired = clamp(m.tired + def.tires, 0, 100);
    m.lastJobDay = this.today;
    p.fame = clamp(p.fame + def.fame * (worn ? 0.4 : 1) * Math.max(0.1, 1 - p.fame / 92), 1, 98);
    this.earn(m, job.fee, `${job.from}: ${m.name}`);
    const bond = (taste > 0 ? MGMT_MOOD.fits : taste < 0 ? MGMT_MOOD.clash : 1) + (worn ? MGMT_MOOD.tired : 0);
    this.sim.relations.change(p.id, bond, taste < 0 ? `You sent them to ${job.from}` : worn ? 'They needed a break' : `You got them a job with ${job.from}`);
    this.sim.skills.gain('management', 0.5);
    return this.changed();
  }

  private earn(m: Managed, made: Cents, description: string): void {
    const yours = Math.round(made * m.cut);
    m.made += made;
    m.earned += yours;
    this.state.commission += yours;
    this.sim.empire.book(yours, description, 'mgmt');
  }

  private day(m: Managed, day: number): void {
    const p = this.sim.industry.person(m.personId);
    if (!p?.active) {
      this.end(m, `${m.name} stopped making music.`);
      return;
    }
    m.jobs = m.jobs.filter((j) => j.untilDay >= day);
    m.tired = clamp(m.tired - MGMT.rest / 7, 0, 100);
    if (m.jobs.length < 4 && this.roll() < MGMT.jobs(p.fame, this.sim.state.player.skills.management) / 7) this.offer(m, p, day);
    const bond = this.sim.relations.bond(p.id);
    if (bond < 15) this.end(m, `${m.name} found another manager.`);
    else if (day >= m.endsDay) {
      if (bond < MGMT_MOOD.stay) this.end(m, `${m.name}'s year with you is over, and they found another manager.`);
      else {
        m.endsDay += MGMT.weeks * 7;
        this.sim.events.emit('notice', { text: `${m.name} stays with you for another year.`, tone: 'good' });
      }
    }
  }

  private end(m: Managed, text: string): void {
    this.state.managed = this.state.managed.filter((x) => x !== m);
    this.sim.events.emit('notice', { text, tone: 'bad' });
    this.changed();
  }

  private monday(day: number): void {
    for (const m of this.state.managed) {
      const p = this.sim.industry.person(m.personId);
      if (!p) continue;
      this.earn(m, Math.round(MGMT.weekly(p.fame) * (0.7 + this.roll() * 0.6)), `Small jobs: ${m.name}`);
      const quiet = day - m.lastJobDay > MGMT_MOOD.quietDays;
      if (quiet) this.sim.relations.change(p.id, MGMT_MOOD.quiet, 'You never get them any work');
      else if (m.tired < 30) this.sim.relations.change(p.id, MGMT_MOOD.rested, 'You look after them');
    }
    for (const d of [...this.state.drops]) if (day >= d.readyDay) this.sellWeek(d);
    this.changed();
  }

  // ---------- Merch ----------

  /** Everyone you can order merch for: the artists you manage and the ones on your label. */
  merchFor(): Person[] {
    const ids = new Set([...this.state.managed.map((m) => m.personId), ...this.sim.label.roster().map((r) => r.person.id)]);
    return [...ids].flatMap((id) => this.sim.industry.person(id) ?? []).sort((a, b) => b.fame - a.fame);
  }

  merchCost(item: MerchId, size: number): Cents {
    return MERCH_RULES.design + Math.round(MERCH[item].cost * size * (MERCH_RULES.discount[size] ?? 1));
  }

  /** About how many pieces sell in all, going by how known they are. */
  merchForecast(p: Person, item: MerchId, price: Cents): [number, number] {
    const all = (this.buyers(p, item, price, null) * (1 - Math.pow(MERCH_RULES.fade, 10))) / (1 - MERCH_RULES.fade);
    return [Math.floor(all * 0.7), Math.ceil(all * 1.3)];
  }

  orderBlocker(p: Person, item: MerchId, size: number): string | null {
    if (!this.active()) return 'Start management first.';
    if (this.state.drops.filter((d) => d.personId === p.id && d.left > 0).length >= MERCH_RULES.live) return `${p.name} has enough merch on sale. Sell that first.`;
    if (this.state.drops.some((d) => d.personId === p.id && d.item === item && d.left > 0)) return 'That one is still on sale.';
    const cost = this.merchCost(item, size);
    return this.state.cash < cost ? `${this.state.name} doesn't have ${formatMoney(cost)}.` : null;
  }

  private order(personId: number, item: MerchId, size: number, price: Cents): CommandResult {
    const p = this.merchFor().find((x) => x.id === personId);
    if (!p) return fail('You can only sell merch for your own artists.');
    if (!MERCH_IDS.includes(item) || !(MERCH_RULES.sizes as readonly number[]).includes(size) || !MERCH[item].prices.includes(price)) return fail('Pick what to make.');
    const blocked = this.orderBlocker(p, item, size);
    if (blocked) return fail(blocked);
    const cost = this.merchCost(item, size);
    this.sim.empire.pay(cost, `${size} × ${MERCH[item].name.toLowerCase()}: ${p.name}`, 'mgmt');
    this.state.drops.push({ id: this.state.nextDropId++, personId, artist: p.name, item, size, price, left: size, cost, revenue: 0, readyDay: this.today + MERCH_RULES.makeDays, weeks: 0 });
    this.sim.relations.change(p.id, MGMT_MOOD.merch, 'You made merch for them');
    this.sim.skills.gain('marketing', 0.4);
    return this.changed();
  }

  /** Buyers in the first week. Fans who just bought something wait a while. */
  private buyers(p: Person, item: MerchId, price: Cents, drop: MerchDrop | null): number {
    const m = MERCH[item];
    const others = this.state.drops.filter((d) => d.personId === p.id && d !== drop && d.weeks < 9).length;
    return this.sim.industry.listeners(p) * MERCH_RULES.buyers * m.appeal * (m.genre[p.genre] ?? 1) * Math.exp(-1.7 * (price / m.fair - 1)) * Math.pow(0.72, others)
      * (1 + this.sim.state.player.skills.marketing / 400);
  }

  private sellWeek(d: MerchDrop): void {
    const p = this.sim.industry.person(d.personId);
    if (p && d.left > 0) this.sellMerch(d, Math.round(this.buyers(p, d.item, d.price, d) * Math.pow(MERCH_RULES.fade, d.weeks) * (0.75 + this.roll() * 0.5)));
    d.weeks += 1;
    const sold = d.left === 0;
    if ((sold && d.weeks >= 2) || d.weeks >= 10) {
      this.state.drops = this.state.drops.filter((x) => x !== d);
      if (!sold) this.sim.events.emit('notice', { text: `${d.left} of ${d.artist}'s ${MERCH[d.item].name.toLowerCase()}s are left over and go to charity.`, tone: 'info' });
    }
  }

  /** Sells up to this many and books your part. Returns what came in. */
  sellMerch(d: MerchDrop, wanted: number, where = 'online'): Cents {
    const n = Math.min(d.left, Math.max(0, wanted));
    if (n === 0) return 0;
    d.left -= n;
    const yours = Math.round(n * d.price * (1 - MERCH_RULES.artistShare));
    d.revenue += yours;
    this.sim.empire.book(yours, `${n} × ${MERCH[d.item].name.toLowerCase()} ${where}: ${d.artist}`, 'mgmt');
    if (d.left === 0) this.sim.events.emit('notice', { text: `${d.artist}'s ${MERCH[d.item].name.toLowerCase()} is sold out.`, tone: 'good' });
    return yours;
  }

  private changed(): CommandResult {
    this.sim.events.emit('empireChanged', {});
    return ok;
  }
}
