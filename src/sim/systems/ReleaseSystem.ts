import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import { formatMoney } from '../core/money';
import { nextInt } from '../core/rng';
import { MINUTES_PER_DAY, toCalendar } from '../core/time';
import { appealOf, isArtist, type Person } from '../industry';
import type { Collab } from '../relations';
import { mixTotal } from '../catalog';
import { popularityOf } from '../trends';
import { BOND } from '../../content/relations';
import { DISTRO, SPLIT } from '../../content/sessions';
import { INDUSTRY, labelById } from '../../content/industry';
import { BRANDS } from '../../content/brands';

const FRIDAY = 5;

/**
 * Songs from your sessions: you put them out through BeeMI's distribution on
 * a Friday you pick (a signed artist's label does it for them). Once out,
 * they're in your catalog and pay your share.
 */
export class ReleaseSystem implements System {
  readonly id = 'releases';

  constructor(private sim: Simulation) {
    sim.handle('joinDistro', () => {
      if (this.active()) return fail('You already have distribution.');
      if (sim.state.player.cash < DISTRO.yearly) return fail(`Card declined. Distribution costs ${formatMoney(DISTRO.yearly)} a year.`);
      this.pay();
      this.changed();
      return ok;
    });
    sim.handle('scheduleRelease', (plan) => this.schedule(plan));
    sim.events.on('dayStarted', ({ time, totalMinutes }) => this.daily(time.day, totalMinutes));
  }

  private get state() {
    return this.sim.state.relations;
  }

  private get today() {
    return toCalendar(this.sim.state.clock.totalMinutes).day;
  }

  // ---------- Queries ----------

  active(): boolean {
    return this.state.distroUntil !== null;
  }

  collab(id: number): Collab | undefined {
    return this.state.collabs.find((c) => c.id === id);
  }

  /** Songs that aren't out yet, newest first. */
  waiting(): Collab[] {
    return this.state.collabs.filter((c) => c.status !== 'out').reverse();
  }

  /** Songs you still have to release. */
  ready(): Collab[] {
    return this.state.collabs.filter((c) => c.status === 'ready' && c.label === null);
  }

  /** Release days you can pick: the next few Fridays. */
  fridays(): number[] {
    const first = this.friday(this.today + DISTRO.minDays);
    return Array.from({ length: DISTRO.weeks }, (_, i) => first + i * 7);
  }

  private friday(from: number): number {
    const weekday = toCalendar((from - 1) * MINUTES_PER_DAY).weekdayIndex;
    return from + ((FRIDAY - weekday + 7) % 7);
  }

  /** Friends who would jump on this song. */
  features(c: Collab): Person[] {
    return this.state.contacts.filter((x) => x.id !== c.artistId && x.bond >= BOND.friend && this.state.beef?.id !== x.id)
      .map((x) => this.sim.industry.person(x.id)).filter((p): p is Person => !!p?.active && isArtist(p)).sort((a, b) => b.fame - a.fame).slice(0, 4);
  }

  pushOf(day: number, promo: number): number {
    return (day - this.today >= DISTRO.pitchDays ? DISTRO.pitch : 0) + DISTRO.promos[promo]!.push
      + DISTRO.audience(this.sim.social.audience(), this.sim.state.player.skills.marketing);
  }

  /** A careful guess at the first week, over all platforms. */
  forecast(c: Collab, plan: { day: number; promo: number; featId: number | null }): [number, number] {
    const artist = this.sim.industry.person(c.artistId);
    if (!artist) return [0, 0];
    const feat = plan.featId === null ? null : this.sim.industry.person(plan.featId) ?? null;
    const appeal = appealOf(this.sim.state.industry, artist, plan.day, { genre: this.genre(c), quality: c.quality, feat, push: this.pushOf(plan.day, plan.promo) }, popularityOf(this.sim.state.trends));
    const week = (a: number) => INDUSTRY.listeners(Math.max(0, Math.min(100, a))) * INDUSTRY.peakShare * 4.8 * mixTotal(artist.fame);
    return [week(appeal - 5), week(appeal + 5)];
  }

  genre(c: Collab) {
    return this.sim.beathub.beat(c.beatId)!.settings.genre;
  }

  // ---------- Planning a release ----------

  private pay(): void {
    this.sim.economy.record(-DISTRO.yearly, `${BRANDS.royalties} distribution, one year`, 'subscription');
    this.state.distroUntil = Math.max(this.sim.state.clock.totalMinutes, this.state.distroUntil ?? 0) + DISTRO.days * MINUTES_PER_DAY;
  }

  private schedule({ collabId, day, promo, featId }: { collabId: number; day: number; promo: number; featId: number | null }): CommandResult {
    const c = this.collab(collabId);
    const option = DISTRO.promos[promo];
    if (!c || c.status !== 'ready' || c.label) return fail('This song is already on its way.');
    if (!this.active()) return fail(`You need ${BRANDS.royalties} distribution first.`);
    if (!this.fridays().includes(day) || !option) return fail('Pick one of the dates.');
    const feat = featId === null ? null : this.features(c).find((p) => p.id === featId);
    if (feat === undefined) return fail('They are not up for it right now.');
    if (this.sim.state.player.cash < option.price) return fail(`Card declined. That campaign costs ${formatMoney(option.price)}.`);
    if (option.price > 0) this.sim.economy.record(-option.price, `${option.name}: "${c.title}"`, 'marketing');
    c.push = this.pushOf(day, promo);
    c.day = day;
    c.featId = featId;
    if (feat) c.share = Math.round(c.share * (1 - DISTRO.featShare) * 1000) / 1000;
    c.status = 'scheduled';
    this.sim.skills.gain('marketing', 0.4 + option.push * 0.15);
    this.changed();
    return ok;
  }

  /** The label picks the date itself. */
  labelPlans(c: Collab): void {
    const label = labelById(c.label);
    c.status = 'scheduled';
    c.day = this.friday(this.today + nextInt(this.state.rng, ...SPLIT.labelDays));
    if (label) this.sim.messages.send(label.name, `"${c.title}" is on our calendar`, `Thank you for the work on "${c.title}". We release it with ${c.artist} on Friday, ${this.dateOf(c.day)}. Your advance is in your account, and your points are paid through ${BRANDS.royalties} after that.`);
  }

  private dateOf(day: number): string {
    const t = toCalendar((day - 1) * MINUTES_PER_DAY);
    return `${t.month} ${t.date}`;
  }

  // ---------- Every day ----------

  private daily(today: number, now: number): void {
    const { distroUntil } = this.state;
    if (distroUntil !== null && now >= distroUntil) {
      if (this.sim.state.player.cash >= DISTRO.yearly) this.pay();
      else {
        this.state.distroUntil = null;
        this.sim.messages.send(BRANDS.royalties, 'Your distribution has ended', `We couldn't charge ${formatMoney(DISTRO.yearly)} for another year. Songs that are out stay out, but you can't release new ones until you sign up again.`);
      }
    }
    for (const c of this.state.collabs) {
      if (c.status === 'scheduled' && c.day !== null && today >= c.day) this.release(c);
      else if (c.status === 'ready' && c.label === null) this.nag(c, today);
    }
  }

  private nag(c: Collab, today: number): void {
    const artist = this.sim.industry.person(c.artistId);
    if (!artist?.active) return;
    const age = today - c.madeDay;
    if (!c.reminded && age >= DISTRO.impatientDays) {
      c.reminded = true;
      this.sim.relations.change(c.artistId, BOND.slowRelease, 'They are waiting for a song to come out');
      this.sim.relations.tell(artist, 'slow', { hit: c.title });
    } else if (age >= DISTRO.leakDays) {
      c.status = 'scheduled';
      c.day = this.friday(today + 1); // today's songs are already out
      c.share = Math.round((c.share / 2) * 1000) / 1000;
      this.sim.relations.change(c.artistId, BOND.slowRelease, 'They released your song without you');
      this.sim.relations.tell(artist, 'leak', { hit: c.title });
    }
  }

  private release(c: Collab): void {
    c.status = 'out';
    const artist = this.sim.industry.person(c.artistId);
    const beat = this.sim.beathub.beat(c.beatId);
    if (!artist || !beat) return;
    const song = this.sim.industry.releaseMade(artist, {
      talent: beat.quality.score, genre: beat.settings.genre, you: this.sim.state.player.alias, credited: true,
      song: { title: c.title, quality: c.quality, featId: c.featId, push: c.push },
    });
    this.sim.catalog.collabOut(c, song);
    this.sim.relations.change(c.artistId, BOND.songOut, `"${c.title}" came out`);
    this.sim.relations.tell(artist, 'songOut', { hit: c.title });
    if (c.featId !== null) this.sim.relations.change(c.featId, BOND.songOut, `They are on "${c.title}"`);
    this.changed();
  }

  private changed(): void {
    this.sim.events.emit('catalogChanged', {});
  }
}
