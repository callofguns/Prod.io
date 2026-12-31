import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import { dollars, type Cents } from '../core/money';
import { nextFloat, pick } from '../core/rng';
import { toCalendar } from '../core/time';
import type { Director } from '../empire';
import { STAFF_FIRST, STAFF_LAST } from '../../content/business';
import { BILLING_HOUR } from '../../content/living';
import { CAMPAIGN, CHANNEL_IDS, ISSUES, type CampaignSplit } from '../../content/label';
import {
  CLIENTS, CLUB, DIRECTOR, DIRECTOR_IDS, DIRECTORS, DISTRO_CUTS, GROUP, MERCH, MERCH_IDS, MERCH_RULES, TICKETS, type AdvanceId, type DirectorId, type RuleId,
} from '../../content/empire';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * People who run a company for you. They do the daily work with the same
 * commands you have, by the rule you gave them. A better director gets around
 * to more and picks better.
 */
export class DirectorSystem implements System {
  readonly id = 'directors';

  constructor(private sim: Simulation) {
    sim.handle('hireDirector', ({ directorId }) => this.hire(directorId));
    sim.handle('fireDirector', ({ directorId }) => this.fire(directorId));
    sim.handle('setDirectorRule', ({ role, rule }) => {
      if (!DIRECTORS[role]?.options.some((o) => o.id === rule)) return fail('Pick one of the rules.');
      this.state.rules[role] = rule;
      return this.changed();
    });
    sim.events.on('hour', ({ time }) => {
      if (this.state.directors.length > 0 && time.weekdayIndex === 1 && time.hour === BILLING_HOUR) this.payday(time.day);
      // They work office hours: the day's news is in by then.
      if (time.hour === 10) for (const d of [...this.state.directors]) this.work(d);
    });
    sim.events.on('dayStarted', ({ time }) => {
      if (time.weekdayIndex === 1 && this.state.office) this.newApplicants();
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

  of(role: DirectorId): Director | undefined {
    return this.state.directors.find((d) => d.role === role);
  }

  /** Whether there is anything for them to run. */
  needed(role: DirectorId): boolean {
    return role === 'label' ? this.sim.label.active() : this.sim.empire.runs(role);
  }

  // ---------- Hiring ----------

  hireBlocker(d: Director): string | null {
    if (!this.state.office) return 'You need an office first.';
    if (this.of(d.role)) return 'You already have one.';
    return this.needed(d.role) ? null : 'You don\'t have that company yet.';
  }

  private hire(id: number): CommandResult {
    const d = this.state.applicants.find((x) => x.id === id);
    if (!d) return fail('They took another job.');
    const blocked = this.hireBlocker(d);
    if (blocked) return fail(blocked);
    d.paidDay = this.today;
    this.state.directors.push(d);
    this.state.applicants = this.state.applicants.filter((x) => x !== d);
    this.sim.skills.gain('management', 1.5);
    this.sim.events.emit('notice', { text: `${d.name} starts today as ${DIRECTORS[d.role].name.toLowerCase()}.`, tone: 'good' });
    return this.changed();
  }

  owed(d: Director, today = this.today): Cents {
    return Math.round((d.wage * clamp(today - d.paidDay, 0, 7)) / 7);
  }

  private fire(id: number): CommandResult {
    const d = this.state.directors.find((x) => x.id === id);
    if (!d) return fail('They already left.');
    const owed = this.owed(d);
    if (!this.sim.empire.pay(owed, `Last pay: ${d.name}`, d.role === 'label' ? 'group' : d.role, 'wages') && owed > 0) return fail(`${this.state.name} can't pay what you owe them.`);
    this.state.directors = this.state.directors.filter((x) => x !== d);
    return this.changed();
  }

  disband(): void {
    this.state.directors = [];
  }

  private payday(day: number): void {
    for (const d of [...this.state.directors]) {
      if (this.sim.empire.pay(this.owed(d, day), `Pay: ${d.name}`, d.role === 'label' ? 'group' : d.role, 'wages')) {
        d.paidDay = day;
        continue;
      }
      this.state.directors = this.state.directors.filter((x) => x !== d);
      this.sim.messages.send(d.name, 'I am leaving', `My pay from ${this.state.name} didn't arrive. I liked the view, but I can't live on it. Good luck.`);
    }
    this.changed();
  }

  newApplicants(): void {
    const { rng } = this.state;
    const roles = DIRECTOR_IDS.filter((r) => !this.of(r));
    const names = new Set(this.state.directors.map((d) => d.name));
    // Companies you already have come first.
    roles.sort((a, b) => Number(this.needed(b)) - Number(this.needed(a)));
    const wanted = roles.filter((r) => this.needed(r)).flatMap((r) => [r, r]);
    this.state.applicants = (wanted.length > 0 ? wanted : roles.slice(0, GROUP.applicantsPerWeek)).map((role) => {
      const s = DIRECTOR.skill;
      const fame = Math.min(1, this.state.directors.length * 0.08 + Math.log10(1 + Math.max(0, this.state.cash) / dollars(10_000)) * 0.3);
      const skill = Math.round(clamp(s.base + fame * s.name + (this.roll() + this.roll() - 1) * s.spread * 1.4, 20, 97));
      let name = '';
      while (!name || names.has(name)) name = `${pick(rng, STAFF_FIRST)} ${pick(rng, STAFF_LAST)}`;
      names.add(name);
      return { id: this.state.nextDirectorId++, name, role, skill, wage: DIRECTOR.wage(skill), paidDay: 0 };
    });
    this.changed();
  }

  // ---------- The daily work ----------

  private work(d: Director): void {
    if (!this.needed(d.role) || this.roll() > DIRECTOR.works(d.skill)) return;
    const rule = this.state.rules[d.role];
    if (d.role === 'distro') this.distro(rule);
    else if (d.role === 'publishing') this.publishing(rule);
    else if (d.role === 'mgmt') this.mgmt(rule);
    else if (d.role === 'club') this.club(d, rule);
    else this.label(d, rule);
  }

  /** Never touches the last money in the account. */
  private spare(): Cents {
    return this.state.cash - this.sim.empire.weeklyCosts() * 2;
  }

  private distro(rule: RuleId): void {
    const { distro } = this.sim;
    const upgrade = distro.nextPipes();
    if (upgrade && this.state.clients.length >= distro.pipes().clients && this.spare() > upgrade.price * 1.5) this.sim.dispatch('upgradePipes', {});
    const max: AdvanceId[] = rule === 'safe' ? ['none'] : rule === 'normal' ? ['none', 'small'] : ['none', 'small', 'big'];
    for (const a of [...this.state.applications]) {
      if (a.refused || a.growth < (rule === 'bold' ? -0.05 : rule === 'normal' ? -0.02 : 0)) continue;
      // The best cut they'd still sign for.
      const offers = max.flatMap((advance) => DISTRO_CUTS.map((cut) => ({ cut, advance, value: a.monthly * cut * 12 - distro.advanceFor(a, advance) * 0.25 })))
        .filter((o) => distro.interest(a, o.cut, o.advance) >= CLIENTS.sign && distro.advanceFor(a, o.advance) <= this.spare() && !distro.offerBlocker(a, o.advance))
        .sort((x, y) => y.value - x.value);
      if (offers[0]) this.sim.dispatch('offerDistro', { applicationId: a.id, cut: offers[0].cut, advance: offers[0].advance });
    }
  }

  private publishing(rule: RuleId): void {
    const least = rule === 'safe' ? 84 : rule === 'normal' ? 68 : 50;
    for (const b of [...this.state.briefs].sort((x, y) => y.fee - x.fee)) {
      if (b.pitch) continue;
      const best = this.sim.publishing.options(b)[0];
      if (best && best.match >= least) this.sim.dispatch('pitchBrief', { briefId: b.id, ref: best.work.ref });
    }
  }

  private mgmt(rule: RuleId): void {
    const { mgmt } = this.sim;
    const limit = rule === 'safe' ? 34 : rule === 'normal' ? 52 : 74;
    for (const m of [...this.state.managed]) {
      const p = this.sim.industry.person(m.personId);
      if (!p) continue;
      for (const job of [...m.jobs].sort((a, b) => b.fee - a.fee)) {
        if (m.tired > limit || mgmt.taste(p, job.kind) < (rule === 'bold' ? -2 : 0) || mgmt.jobBlocker(m, job)) continue;
        this.sim.dispatch('answerJob', { managedId: m.id, jobId: job.id, answer: 'yes' });
      }
    }
    // One order at a time, the size that should sell.
    for (const p of mgmt.merchFor()) {
      const item = MERCH_IDS.find((i) => !this.state.drops.some((x) => x.personId === p.id && x.item === i));
      if (!item || this.state.drops.filter((x) => x.personId === p.id).length >= (rule === 'bold' ? 2 : 1)) continue;
      const price = MERCH[item].prices.find((x) => x >= MERCH[item].fair) ?? MERCH[item].fair;
      const [low] = mgmt.merchForecast(p, item, price);
      const size = [...MERCH_RULES.sizes].reverse().find((s) => s <= low * 1.1);
      if (!size) continue;
      const cost = mgmt.merchCost(item, size);
      if (low * price * (1 - MERCH_RULES.artistShare) < cost * 1.3 || cost > this.spare() * 0.4) continue;
      this.sim.dispatch('orderMerch', { personId: p.id, item, size, price });
      return;
    }
  }

  private club(d: Director, rule: RuleId): void {
    const { club } = this.sim;
    if (club.upcoming().some((s) => !s.festival)) return;
    const days = club.dates().filter((x) => x >= this.today + 7);
    const day = days[Math.floor(this.roll() * Math.min(4, days.length))];
    if (day === undefined) return;
    const budget = this.spare() * (rule === 'safe' ? 0.15 : rule === 'normal' ? 0.3 : 0.55);
    const able = club.acts(false, day).filter((a) => !a.no && a.fee <= budget);
    // Better people compare more line-ups.
    let best: { acts: number[]; ticket: Cents; promo: Cents; profit: number } | null = null;
    for (let i = 0; i < 6 + d.skill / 4; i++) {
      const head = able[Math.floor(this.roll() * this.roll() * able.length)];
      if (!head) return;
      const support = rule === 'safe' ? undefined : able[Math.floor(this.roll() * able.length)];
      const acts = [head.person, ...(support && support !== head && support.fee < head.fee ? [support.person] : [])];
      const fair = club.fairTicket(acts, false, 0);
      const ticket = [...TICKETS].reverse().find((t) => t <= fair * (0.95 + this.roll() * 0.25)) ?? TICKETS[0]!;
      for (const promo of CLUB.promos.slice(0, rule === 'safe' ? 3 : 5)) {
        const plan = { festival: false, day, acts, ticket, promo, stage: 0 };
        const f = club.forecast(plan);
        const profit = (f.profit[0] + f.profit[1]) / 2;
        if (f.cost <= budget && !club.planBlocker(plan) && (!best || profit > best.profit)) best = { acts: acts.map((p) => p.id), ticket, promo, profit };
      }
    }
    if (best && best.profit > 0) this.sim.dispatch('planShow', { day, acts: best.acts, ticket: best.ticket, promo: best.promo });
  }

  private label(d: Director, rule: RuleId): void {
    const { label } = this.sim;
    for (const { contract } of label.roster()) {
      if (!contract.issue) continue;
      const answers = ISSUES[contract.issue.kind].answers.map((a) => ({ a, info: label.answerInfo(contract, a.id) })).filter((x) => !x.info.blocked && x.a.id !== 'call' && x.a.id !== 'dinner');
      const best = answers.sort((x, y) => y.a.bond - x.a.bond)[0];
      if (best) this.sim.dispatch('answerIssue', { contractId: contract.id, answer: best.a.id });
      else if (contract.issue.kind === 'attention') label.lookAfter(contract);
    }
    const cap = dollars(rule === 'safe' ? 250 : rule === 'normal' ? 1_500 : 4_000);
    for (const song of label.vault()) {
      const c = label.contract(song.contractId);
      if (!c || label.planned().some((s) => s.artistId === song.artistId) || this.today - c.lastRelease < 14) continue;
      const fame = this.sim.industry.person(song.artistId)?.fame ?? 20;
      const budget = [...CAMPAIGN.budgets].reverse().find((b) => b <= cap && b <= CAMPAIGN.scale(fame) * 4 && b <= this.sim.state.label.cash * 0.25) ?? 0;
      const ranked = [...CHANNEL_IDS].sort((x, y) => label.fit(song, y).value - label.fit(song, x).value);
      if (d.skill < 45 && this.roll() < 0.5) ranked.reverse();
      const split = Object.fromEntries(CHANNEL_IDS.map((id) => [id, id === ranked[0] || id === ranked[1] ? 50 : 0])) as CampaignSplit;
      const day = label.fridays()[1];
      if (day !== undefined) this.sim.dispatch('planLabelRelease', { songId: song.id, day, budget, split });
    }
  }

  private changed(): CommandResult {
    this.sim.events.emit('empireChanged', {});
    return ok;
  }
}
