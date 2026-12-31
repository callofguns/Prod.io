import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import { formatMoney, type Cents } from '../core/money';
import { toCalendar } from '../core/time';
import { BRANDS } from '../../content/brands';
import { BILLING_HOUR } from '../../content/living';
import { COMPANIES, COMPANY_IDS, FESTIVAL, GROUP, UNIT_NAMES, type CompanyId, type GroupBook, type UnitId } from '../../content/empire';

/** Something the dashboard wants you to look at. */
export interface Alert {
  unit: UnitId | 'label' | 'studio';
  text: string;
  bad: boolean;
}

const monthOf = (minute: number) => {
  const t = toCalendar(minute);
  return t.year * 12 + t.monthIndex;
};

/**
 * Your group: an office in Harbor Tower, one account for every company it
 * runs, and what each of them makes. The companies have their own systems
 * and all of them pay and get paid through `book` and `pay` here.
 */
export class EmpireSystem implements System {
  readonly id = 'empire';

  constructor(private sim: Simulation) {
    sim.handle('openGroup', ({ name, money }) => this.open(name, money));
    sim.handle('renameGroup', ({ name }) => {
      const clean = name.trim().slice(0, GROUP.nameMax);
      if (!this.active()) return fail('Open your headquarters first.');
      if (!clean) return fail('Your group needs a name.');
      this.state.name = clean;
      return this.changed();
    });
    sim.handle('moveGroupMoney', ({ amount }) => this.move(amount));
    sim.handle('closeOffice', () => this.close());
    sim.handle('startCompany', ({ company }) => this.start(company));
    sim.handle('debugEmpire', () => this.debugEmpire());
    sim.events.on('hour', ({ time }) => {
      if (this.state.office && time.weekdayIndex === 1 && time.hour === BILLING_HOUR) this.rent();
    });
    sim.events.on('cashChanged', ({ cash }) => {
      if (!this.state.hinted && !this.active() && cash >= GROUP.hintCash && sim.label.active()) this.hint();
    });
  }

  private get state() {
    return this.sim.state.empire;
  }

  private get now() {
    return this.sim.state.clock.totalMinutes;
  }

  private get today() {
    return toCalendar(this.now).day;
  }

  // ---------- Queries ----------

  active(): boolean {
    return this.state.foundedDay !== null;
  }

  hasOffice(): boolean {
    return this.state.office;
  }

  /** Whether a company is running. The club counts while you have one. */
  runs(company: CompanyId): boolean {
    return company === 'club' ? this.state.club.lease !== null : this.state.companies[company] !== undefined;
  }

  /** What opening the headquarters costs today, apart from the money you put in. */
  openingCost(): Cents {
    return (this.active() ? 0 : GROUP.registerFee) + GROUP.rent * GROUP.depositWeeks;
  }

  openBlocker(money: Cents): string | null {
    if (this.state.office) return 'You already have the office.';
    if (this.sim.city.district() !== 'downtown') return `Come by ${BRANDS.tower} Downtown to sign for the office.`;
    const need = this.openingCost() + money;
    return this.sim.state.player.cash < need ? `You need ${formatMoney(need)} on your account.` : null;
  }

  startBlocker(company: CompanyId): string | null {
    if (this.runs(company)) return 'Already running.';
    if (!this.state.office) return 'You need an office first.';
    if (company === 'club') return COMPANIES.club.needs;
    const { setup } = COMPANIES[company];
    return this.state.cash < setup ? `${this.state.name} needs ${formatMoney(setup)} for this.` : null;
  }

  /** What each company made in a month, or over everything so far. */
  results(month?: number): Record<UnitId, { in: Cents; out: Cents; profit: Cents }> {
    const all = Object.fromEntries(['group', ...COMPANY_IDS].map((u) => [u, { in: 0, out: 0, profit: 0 }])) as Record<UnitId, { in: Cents; out: Cents; profit: Cents }>;
    for (const m of this.state.months) {
      if (month !== undefined && m.month !== month) continue;
      for (const [unit, v] of Object.entries(m.units)) {
        const r = all[unit as UnitId];
        r.in += v.in;
        r.out += v.out;
        r.profit += v.in - v.out;
      }
    }
    return all;
  }

  thisMonth(): number {
    return monthOf(this.now);
  }

  /** What leaves the group's account every week, shows and orders not included. */
  weeklyCosts(): Cents {
    return (this.state.office ? GROUP.rent : 0) + this.state.directors.reduce((s, d) => s + d.wage, 0) + this.sim.distro.weekly() + this.sim.club.weekly();
  }

  /** Everything that needs you, over all your businesses. */
  alerts(): Alert[] {
    const { sim } = this;
    const s = this.state;
    const list: Alert[] = [];
    const add = (unit: Alert['unit'], text: string, bad = false) => list.push({ unit, text, bad });
    const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
    if (s.dry) add('group', `${s.name} is out of money`, true);
    if (s.missed > 0) add('group', `${n(s.missed, 'week', 'weeks')} behind on the office rent`, true);
    if (sim.state.label.dry) add('label', `${sim.state.label.name} is out of money`, true);
    if (!sim.directors.of('distro')) {
      const waiting = s.applications.filter((a) => !a.refused).length;
      if (waiting > 0) add('distro', `${n(waiting, 'application', 'applications')} to answer`);
    }
    const unhappy = s.clients.filter((c) => c.mood < 42).length;
    if (unhappy > 0) add('distro', `${n(unhappy, 'client wants', 'clients want')} to leave`, true);
    if (!sim.directors.of('publishing')) {
      const open = s.briefs.filter((b) => !b.pitch).length;
      if (open > 0) add('publishing', `${n(open, 'brief', 'briefs')} without a song`);
    }
    if (!sim.directors.of('mgmt')) {
      const jobs = s.managed.reduce((t, m) => t + m.jobs.length, 0);
      if (jobs > 0) add('mgmt', `${n(jobs, 'job offer', 'job offers')} waiting`);
    }
    for (const m of s.managed) if (m.tired >= 62) add('mgmt', `${m.name} needs rest`, true);
    const show = sim.club.tonight();
    if (show) add('club', show.festival ? 'Your festival is today' : `${show.acts[0]!.name} plays your club tonight`);
    if (s.club.lease && s.club.lease.missed > 0) add('club', `${n(s.club.lease.missed, 'week', 'weeks')} behind on the club rent`, true);
    if (sim.label.active() && !sim.directors.of('label')) {
      const issues = sim.label.roster().filter((r) => r.contract.issue).length;
      if (issues > 0) add('label', `${n(issues, 'artist wants', 'artists want')} to talk to you`);
      const vault = sim.label.vault().length;
      if (vault > 0) add('label', `${n(vault, 'finished song', 'finished songs')} without a date`);
    }
    const broken = sim.state.business.broken.length;
    if (sim.state.business.lease && broken > 0) add('studio', `${n(broken, 'thing is', 'things are')} broken in your studio`, true);
    return list.sort((a, b) => Number(b.bad) - Number(a.bad));
  }

  // ---------- The office ----------

  private open(name: string, money: Cents): CommandResult {
    const again = this.active();
    const clean = again ? this.state.name : name.trim().slice(0, GROUP.nameMax);
    if (!clean) return fail('Your group needs a name.');
    if (again ? money !== 0 : !(GROUP.startMoney as Cents[]).includes(money)) return fail('Pick how much money to start with.');
    const blocked = this.openBlocker(money);
    if (blocked) return fail(blocked);
    const deposit = GROUP.rent * GROUP.depositWeeks;
    if (!again) this.sim.economy.record(-GROUP.registerFee, `City of Bayport: registered ${clean}`, 'fees');
    this.sim.economy.record(-deposit, `Deposit: ${BRANDS.tower}`, 'group');
    Object.assign(this.state, { name: clean, office: true, deposit, missed: 0, hinted: true, foundedDay: this.state.foundedDay ?? this.today });
    if (money > 0) this.move(money);
    this.sim.directors.newApplicants();
    this.sim.skills.gain('business', 3);
    this.sim.events.emit('notice', { text: again ? `You have an office in ${BRANDS.tower} again.` : `${clean} has an address: ${BRANDS.tower}, top floor.`, tone: 'good' });
    if (!again) {
      this.sim.messages.send('Mo Lavelle', 'Top floor?!', `I walked past ${BRANDS.tower} and saw your name on the board. Look at you. Every company you start from there shares one account, so keep an eye on it. And hire good people before you try to do everything yourself. I have seen what that does.`);
    }
    return this.changed();
  }

  private rent(): void {
    if (this.pay(GROUP.rent, `Rent: ${BRANDS.tower}`, 'group')) {
      this.state.missed = 0;
      return;
    }
    this.state.missed += 1;
    if (this.state.missed < GROUP.maxMissed) return;
    this.lose();
    this.sim.messages.send(BRANDS.tower, 'We rented out your floor', `We didn't get rent for ${GROUP.maxMissed} weeks. Your things are at the front desk. Your companies are still yours, but your directors have left.`);
    this.sim.events.emit('notice', { text: `You lost the office in ${BRANDS.tower}.`, tone: 'bad' });
  }

  private lose(): void {
    const inside = this.sim.city.area() === 'office';
    Object.assign(this.state, { office: false, deposit: 0, missed: 0, applicants: [] });
    this.sim.directors.disband();
    if (inside) this.sim.city.leave();
    this.changed();
  }

  /** Gives up the office. The companies go on without directors. */
  private close(): CommandResult {
    if (!this.state.office) return fail("You don't have an office.");
    if (this.sim.activity.isBusy()) return fail('You are busy.');
    const back = this.state.deposit;
    this.lose();
    if (back > 0) this.sim.economy.record(back, `Deposit back: ${BRANDS.tower}`, 'group');
    return ok;
  }

  private start(company: CompanyId): CommandResult {
    const blocked = this.startBlocker(company);
    if (blocked) return fail(blocked);
    const c = COMPANIES[company];
    this.pay(c.setup, `Started ${c.name.toLowerCase()}`, company);
    this.state.companies[company] = this.today;
    if (company === 'distro') this.sim.distro.started();
    if (company === 'publishing') this.sim.publishing.started();
    this.sim.skills.gain('business', 2);
    this.sim.events.emit('notice', { text: `${this.state.name} now does ${c.name.toLowerCase()}.`, tone: 'good' });
    return this.changed();
  }

  // ---------- Money ----------

  /** Books money in or out of the group's account. */
  book(amount: Cents, description: string, unit: UnitId, book: GroupBook = amount > 0 ? 'income' : 'costs'): void {
    if (amount === 0) return;
    const s = this.state;
    s.cash += amount;
    s.ledger.push({ id: s.nextTxId++, minute: this.now, amount, description, unit, book, balanceAfter: s.cash });
    if (s.ledger.length > 200) s.ledger.splice(0, s.ledger.length - 200);
    if (amount > 0) s.dry = false;
    if (book === 'owner') return;
    // The 1st settles last month, so it belongs in last month's results.
    const month = monthOf(this.now - 1);
    let m = s.months.at(-1);
    if (m?.month !== month) {
      m = { month, units: {} };
      s.months.push(m);
      if (s.months.length > 24) s.months.shift();
    }
    const u = (m.units[unit] ??= { in: 0, out: 0 });
    if (amount > 0) u.in += amount;
    else u.out -= amount;
  }

  /** Pays from the group's account. False when it can't. */
  pay(amount: Cents, description: string, unit: UnitId, book: GroupBook = 'costs'): boolean {
    if (this.state.cash < amount) {
      if (!this.state.dry) {
        this.state.dry = true;
        this.sim.messages.send(BRANDS.empireApp, `${this.state.name} is out of money`, `The account has ${formatMoney(this.state.cash)}, and that doesn't cover this: ${description}. Bills that can't be paid cost you people and places. You can move some of your own money in under ${UNIT_NAMES.group}.`);
        this.sim.events.emit('notice', { text: `${this.state.name} is out of money.`, tone: 'bad' });
      }
      return false;
    }
    this.book(-amount, description, unit, book);
    return true;
  }

  /** Your money into the group (positive) or out of it (negative). */
  private move(amount: Cents): CommandResult {
    if (!this.active()) return fail('Open your headquarters first.');
    if (!Number.isInteger(amount) || amount === 0) return fail('Pick an amount.');
    if (amount > 0 && this.sim.state.player.cash < amount) return fail("You don't have that much.");
    if (amount < 0 && this.state.cash < -amount) return fail(`${this.state.name} doesn't have that much.`);
    this.sim.economy.record(-amount, amount > 0 ? `To ${this.state.name}` : `From ${this.state.name}`, 'group');
    this.book(amount, amount > 0 ? 'You put money in' : 'You took money out', 'group', 'owner');
    return this.changed();
  }

  private hint(): void {
    this.state.hinted = true;
    this.sim.messages.send('Mo Lavelle', 'You are running out of ceiling', `A studio, a label and money in the bank. You know what the big ones have that you don't? An office. ${BRANDS.tower} Downtown has a floor free. From there you can distribute other labels, get your songs into movies, look after artists and open a club on The Strip. Take the bus, it's past the Arts District.`);
  }

  /** Everything running at once, with a show in your club today. */
  private debugEmpire(): CommandResult {
    const { sim } = this;
    if (!this.active()) Object.assign(this.state, { foundedDay: this.today, hinted: true });
    if (!this.state.office) Object.assign(this.state, { office: true, deposit: GROUP.rent * GROUP.depositWeeks, missed: 0 });
    this.book(50_000_000, 'Debug cash', 'group', 'owner');
    for (const c of ['distro', 'publishing', 'mgmt'] as const) if (!this.runs(c)) this.start(c);
    sim.directors.newApplicants();
    const { club } = this.state;
    club.lease ??= { site: 'velvet', tenure: 'rent', since: this.today, deposit: 0, missed: 0 };
    club.buzz = Math.max(club.buzz, 40);
    club.soldOut = Math.max(club.soldOut, FESTIVAL.needs);
    for (const p of sim.industry.artists().filter((x) => x.fame > 30 && x.fame < 48).slice(0, 2)) {
      if (sim.mgmt.managerOf(p.id)) continue;
      Object.assign(sim.relations.contact(p.id), { bond: 80, known: true });
      sim.dispatch('askToManage', { personId: p.id, cut: 0.15 });
    }
    const act = sim.club.acts().find((a) => !a.no);
    if (act && !sim.club.tonight()) {
      club.shows.push({
        id: club.nextShowId++, festival: false, day: this.today, acts: [{ personId: act.person.id, name: act.person.name, fee: act.fee }],
        ticket: 3_000, promo: 0, stage: 0, sold: 420, demand: 480, plannedDay: this.today - 7,
      });
    }
    return this.changed();
  }

  changed(): CommandResult {
    this.sim.events.emit('empireChanged', {});
    return ok;
  }
}
