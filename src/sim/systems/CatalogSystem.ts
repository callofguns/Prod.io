import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import { formatMoney, type Cents } from '../core/money';
import { MINUTES_PER_DAY, toCalendar, type CalendarTime } from '../core/time';
import type { Beat, Offer } from '../core/state';
import { addCollab, betterThan, limitOf, outlook, planSong, relicense, spread, weekOf, type Placement } from '../catalog';
import { say, sortChirps, type Person, type Song, type YourBeat } from '../industry';
import type { Collab } from '../relations';
import { nextFloat, nextInt } from '../core/rng';
import { BOND, CREDITS } from '../../content/relations';
import { BRANDS } from '../../content/brands';
import { leaseInText, LEASE_TIERS, type LeaseTier } from '../../content/beathub';
import { creditReputation, LEASE_ROYALTY, OVER_LIMIT, SOCIETY, SONGS, songBuzz, STREAM_LIMITS, type SongTier } from '../../content/royalties';

const monthOf = (t: CalendarTime) => t.year * 12 + t.monthIndex;
const commas = (n: number) => n.toLocaleString('en-US');

/**
 * Your catalog: songs artists made with your beats. Counts streams on every
 * platform, collects royalties through BeeMI (paid 1-2 months later), and
 * handles leases that run out of streams.
 */
export class CatalogSystem implements System {
  readonly id = 'catalog';
  /** beatId → last week's streams on songs that use it; rebuilt when songs change. */
  private playsByBeat: Map<number, number> | null = null;

  constructor(private sim: Simulation) {
    sim.handle('joinSociety', () => {
      if (this.state.joinedAt !== null) return fail(`You are already with ${BRANDS.royalties}.`);
      if (sim.state.player.cash < SOCIETY.joinFee) return fail(`Card declined. Joining costs ${formatMoney(SOCIETY.joinFee)}.`);
      sim.economy.record(-SOCIETY.joinFee, `${BRANDS.royalties} membership`, 'fees');
      this.state.joinedAt = sim.state.clock.totalMinutes;
      return this.changed();
    });
    sim.handle('seeSongs', () => {
      this.state.unseen = 0;
      return this.changed();
    });
    sim.handle('sellLicense', ({ placementId }) => {
      const p = this.placement(placementId);
      if (!p?.overLimit) return fail('There is nothing to settle for this song.');
      const { tier, price } = this.upgrade(p)!;
      sim.beathub.sellUpgrade(p.beatId, tier, { id: p.artistId, name: p.artist }, price);
      relicense(p, tier, LEASE_ROYALTY);
      this.closeOffer(p);
      sim.messages.send(p.artist, `"${p.title}" is all good`, `Paid for the ${leaseInText(tier)}. Thanks for keeping "${p.title}" up.`);
      return this.changed();
    });
    sim.handle('pullSong', ({ placementId }) => {
      const p = this.placement(placementId);
      if (!p?.overLimit) return fail('You can only take down a song that is past its limit.');
      this.takeDown(p);
      return this.changed();
    });
    sim.handle('fileClaim', ({ placementId }) => this.fileClaim(placementId));
    sim.handle('debugReleaseSong', ({ uncredited }) => this.debugRelease(uncredited));
    sim.handle('debugBlowUp', () => this.debugBlowUp());
    sim.events.on('dayStarted', ({ time, totalMinutes }) => this.daily(time, totalMinutes));
    sim.events.on('monthStarted', ({ time, totalMinutes }) => this.payOut(time, totalMinutes));
  }

  private get state() {
    return this.sim.state.catalog;
  }

  // ---------- Queries ----------

  placement(id: number): Placement | undefined {
    return this.state.placements.find((p) => p.id === id);
  }

  bySong(songId: number): Placement | undefined {
    return this.state.placements.find((p) => p.songId === songId);
  }

  /** Songs that came out, newest first. */
  songs(): Placement[] {
    return this.state.placements.filter((p) => p.status !== 'planned').sort((a, b) => b.day - a.day || b.id - a.id);
  }

  /** A song an artist left your name off. */
  missingFrom(artistId: number): Placement | undefined {
    return this.state.placements.find((p) => p.artistId === artistId && p.status === 'out' && p.credit === 'missing');
  }

  /** Songs without your name on them. */
  uncredited(): Placement[] {
    return this.state.placements.filter((p) => p.status === 'out' && p.credit === 'missing');
  }

  latestWith(artistId: number): Placement | undefined {
    return this.state.placements.filter((p) => p.artistId === artistId && p.status === 'out').at(-1);
  }

  planned(): Placement[] {
    return this.state.placements.filter((p) => p.status === 'planned');
  }

  /** Songs waiting for your answer. */
  overLimit(): Placement[] {
    return this.state.placements.filter((p) => p.overLimit !== null);
  }

  reputation(): number {
    return creditReputation(this.state.totalStreams);
  }

  /** How much a song that's out right now lifts interest in the beat behind it. */
  buzz(beatId: number): number {
    if (!this.playsByBeat) {
      this.playsByBeat = new Map();
      for (const p of this.state.placements) if (p.status === 'out' && p.credit === 'ok') this.playsByBeat.set(p.beatId, (this.playsByBeat.get(p.beatId) ?? 0) + weekOf(p));
    }
    return songBuzz(this.playsByBeat.get(beatId) ?? 0);
  }

  /** The license that would settle a song past its limit, at your own price. */
  upgrade(p: Placement): { tier: LeaseTier; price: Cents } | null {
    if (!p.overLimit) return null;
    const tier = p.overLimit.tier as LeaseTier;
    const listing = this.sim.beathub.listing(p.beatId);
    return { tier, price: listing ? this.sim.beathub.price(listing, tier) : this.sim.state.beathub.defaultPrices[tier] };
  }

  /** Their open offer to buy the beat outright, if there is one. */
  buyout(p: Placement): Offer | undefined {
    return this.sim.state.beathub.offers.find((o) => o.placementId === p.id && (o.status === 'open' || o.status === 'countered'));
  }

  /** Payouts on the way, soonest first. `payDay` is a game day (always the 1st). */
  upcoming(): { month: number; amount: Cents; payDay: number }[] {
    const today = toCalendar(this.sim.state.clock.totalMinutes);
    return this.state.accrued.map((a) => {
      const pay = a.month + SOCIETY.payAfterMonths;
      const first = Date.UTC(Math.floor(pay / 12), pay % 12, 1);
      const now = Date.UTC(today.year, today.monthIndex, today.date);
      return { month: a.month, amount: Math.floor(a.amount), payDay: today.day + Math.round((first - now) / 86_400_000) };
    });
  }

  // ---------- Sales and releases ----------

  /** Called for every sale on your store: some buyers go on to release a song. */
  sold(beat: Beat, artistId: number | undefined, tier: SongTier, royalty: number, day: number): void {
    if (artistId === undefined) return;
    const artist = this.sim.industry.person(artistId);
    const forget = artist ? CREDITS.forget[artist.trait] * (1.2 - this.sim.relations.bond(artistId) / 90) : 0;
    planSong(this.state, this.sim.state.industry, { beatId: beat.id, artistId, tier, royalty }, day, Math.max(0, forget));
  }

  /** You let someone have a beat outside the store. */
  gave(beat: Beat, artistId: number): void {
    planSong(this.state, this.sim.state.industry, { beatId: beat.id, artistId, tier: 'mp3', royalty: LEASE_ROYALTY }, toCalendar(this.sim.state.clock.totalMinutes).day);
  }

  /** A song from one of your sessions came out. */
  collabOut(collab: Collab, song: Song): void {
    this.cameOut(addCollab(this.state, this.sim.state.industry, collab), song);
    this.changed();
  }

  /** The beat of yours an artist will use for the song they're about to drop. */
  beatFor(artist: Person): YourBeat | null {
    const plan = this.planned().find((p) => p.artistId === artist.id);
    const beat = plan && this.sim.beathub.beat(plan.beatId);
    return beat ? { talent: beat.quality.score, genre: beat.settings.genre, you: this.sim.state.player.alias, credited: plan.credit === 'ok' } : null;
  }

  /** An artist on your label uses a beat they bought: your name is on it, and there is no stream limit. */
  forLabel(artistId: number): void {
    const p = this.planned().find((x) => x.artistId === artistId);
    if (!p) return;
    p.credit = 'ok';
    if (betterThan('unlimited', p.tier)) relicense(p, 'unlimited', p.royalty);
  }

  /** The song came out. */
  released(song: Song): void {
    const p = this.planned().find((x) => x.artistId === song.artistId);
    if (p) this.cameOut(p, song);
  }

  private cameOut(p: Placement, song: Song): void {
    p.status = 'out';
    p.songId = song.id;
    p.title = song.title;
    p.day = song.day;
    const first = this.state.placements.filter((x) => x.status !== 'planned').length === 1;
    const beat = this.sim.beathub.beat(p.beatId)!;
    this.state.unseen += 1;
    if (p.credit === 'missing') return this.leftOff(p, beat);
    this.sim.needs.change({ mood: first ? 10 : 2 });
    this.sim.events.emit('songReleased', { artist: p.artist, title: p.title, beatTitle: beat.title });
    if (first) {
      this.sim.messages.send(BRANDS.royalties, 'Your first credit', `${p.artist} released "${p.title}" on your beat "${beat.title}", and you are credited as the producer. ` +
        (this.state.joinedAt === null
          ? `Songs earn royalties every time they are played. Join ${BRANDS.royalties} on your phone to collect yours: we can't pay for streams from before you join.`
          : 'We are already counting the streams. Payments go out on the 1st, one to two months after the plays.'));
    }
  }

  // ---------- Missing credits ----------

  private leftOff(p: Placement, beat: Beat): void {
    this.sim.needs.change({ mood: -4 });
    const how = `You can write to ${p.artist}, file a claim in ${BRANDS.royalties}, or say it out loud on ${BRANDS.microblog}.`;
    if (this.state.joinedAt === null) this.sim.messages.send('Mo Lavelle', 'Is this your beat?', `I just heard "${p.title}" by ${p.artist}. That is "${beat.title}", I would know those drums anywhere. Your name is nowhere on it. ${how}`);
    else this.sim.messages.send(BRANDS.royalties, `"${p.title}" is missing your name`, `"${p.title}" by ${p.artist} matches your beat "${beat.title}", but you are not credited. We hold your royalties until your name is on it. ${how}`);
  }

  /** Your name is on it after all: held royalties are released. */
  fixCredit(placementId: number): void {
    const p = this.placement(placementId);
    if (!p || p.credit === 'ok') return;
    p.credit = 'ok';
    p.claimAt = null;
    this.state.totalStreams += p.streams;
    p.earned += p.held;
    this.accrue(monthOf(toCalendar(this.sim.state.clock.totalMinutes)), p.held);
    p.held = 0;
    this.sim.needs.change({ mood: 5 });
    const artist = this.sim.industry.person(p.artistId);
    const { relations, industry, clock, player } = this.sim.state;
    if (artist?.active && relations.beef?.id !== artist.id) {
      say(industry, artist, 'creditYou', clock.totalMinutes + 30, { you: player.alias, song: p.title });
      sortChirps(industry);
    }
    this.sim.events.emit('notice', { text: `You are now credited on "${p.title}".`, tone: 'good' });
    this.changed();
  }

  refuseCredit(placementId: number): void {
    const p = this.placement(placementId);
    if (p) p.refused = true;
    this.changed();
  }

  claimBlocker(p: Placement): string | null {
    if (p.credit === 'ok') return 'You are credited on this song.';
    if (this.state.joinedAt === null) return `Join ${BRANDS.royalties} first.`;
    return p.claimAt === null ? null : 'Your claim is being checked.';
  }

  private fileClaim(placementId: number): CommandResult {
    const p = this.placement(placementId);
    const blocked = p ? this.claimBlocker(p) : 'Unknown song.';
    if (!p || blocked) return fail(blocked!);
    if (this.sim.state.player.cash < CREDITS.claimFee) return fail(`Card declined. A claim costs ${formatMoney(CREDITS.claimFee)}.`);
    this.sim.economy.record(-CREDITS.claimFee, `${BRANDS.royalties} claim: "${p.title}"`, 'fees');
    const { rng } = this.sim.state.relations;
    p.claimAt = this.sim.state.clock.totalMinutes + nextInt(rng, ...CREDITS.claimDays) * MINUTES_PER_DAY;
    this.sim.skills.gain('business', 0.5);
    const artist = this.sim.industry.person(p.artistId);
    if (artist?.active) {
      this.sim.relations.change(artist.id, BOND.claim, 'You filed a claim against them');
      if (nextFloat(rng) < CREDITS.claimBeef[artist.trait]) this.sim.beef.provoke(artist, 'claim', 2);
    }
    return this.changed();
  }

  // ---------- Every day ----------

  private daily(time: CalendarTime, now: number): void {
    const { industry } = this.sim.state;
    const yesterday = toCalendar(now - 1);
    for (const p of this.state.placements) {
      if (p.status !== 'out') continue;
      const song = this.sim.industry.song(p.songId!);
      const gained = song ? song.streams - p.counted : 0;
      if (song) p.counted = song.streams;
      const { total, made } = spread(p.mix, gained);
      p.streams += total;
      if (p.credit === 'missing' && p.claimAt !== null && now >= p.claimAt) this.fixCredit(p.id);
      else if (p.credit === 'ok') this.state.totalStreams += total;
      p.recent.push(total);
      if (p.recent.length > 7) p.recent.shift();
      p.made += made;
      const share = made * p.royalty;
      if (this.state.joinedAt === null) this.state.missed += share;
      else if (p.credit === 'missing') p.held += share;
      else {
        p.earned += share;
        this.accrue(monthOf(yesterday), share);
      }
      if (song && time.weekdayIndex === 1 && p.credit === 'ok') this.chartNews(p, song);
      const limit = limitOf(p);
      if (song && limit !== null && p.streams >= limit && !p.overLimit) this.ranOut(p, song, time.day, now);
      if (p.overLimit) this.waitForAnswer(p, now);
    }
    // Plans that never happened, and the oldest finished songs.
    const live = new Set(industry.songs.map((s) => s.id));
    const out = this.state.placements.filter((p) => p.status !== 'planned');
    const drop = new Set(out.slice(0, Math.max(0, out.length - SONGS.keep)).filter((p) => !live.has(p.songId!)).map((p) => p.id));
    this.state.placements = this.state.placements.filter((p) => !drop.has(p.id)
      && (p.status !== 'planned' || (time.day - p.boughtDay <= SONGS.shelvedDays && this.sim.industry.person(p.artistId)?.active === true)));
    this.changed();
  }

  private accrue(month: number, amount: number): void {
    if (amount <= 0) return;
    const bucket = this.state.accrued.find((a) => a.month === month);
    if (bucket) bucket.amount += amount;
    else this.state.accrued.push({ month, amount });
  }

  private chartNews(p: Placement, song: Song): void {
    const rank = this.sim.industry.rankOf(song.id);
    if (rank === null) return;
    const before = p.bestRank;
    p.bestRank = Math.min(before ?? 999, rank);
    if (before === null) {
      if (p.tier === 'collab') this.sim.relations.change(p.artistId, BOND.songCharts, `"${p.title}" is on the chart`);
      this.sim.needs.change({ mood: 6 });
      this.sim.messages.send(BRANDS.streaming, `"${p.title}" is on the chart`, `"${p.title}" by ${p.artist}, produced by ${this.sim.state.player.alias}, entered this week's Top 50 at number ${rank}.`);
    } else if (rank === 1 && before > 1) {
      this.sim.needs.change({ mood: 12 });
      this.sim.messages.send(BRANDS.streaming, 'You produced the number one song', `"${p.title}" by ${p.artist} is number one in the country this week. Your name is on it.`);
    }
  }

  // ---------- Past the limit ----------

  private ranOut(p: Placement, song: Song, day: number, now: number): void {
    const needed = p.streams * OVER_LIMIT.headroom;
    const tier = LEASE_TIERS.find((t) => STREAM_LIMITS[t] === null || STREAM_LIMITS[t] >= needed)!;
    const until = now + OVER_LIMIT.days * MINUTES_PER_DAY;
    p.overLimit = { until, reminded: false, tier };
    const beat = this.sim.beathub.beat(p.beatId)!;
    const worth = outlook(song, p.mix, day, OVER_LIMIT.horizonDays) * OVER_LIMIT.share;
    const offer = this.buyout(p) ?? this.sim.beathub.spawnBuyout(beat, p, worth, until);
    const { price } = this.upgrade(p)!;
    this.sim.messages.send(p.artist, `"${p.title}" blew past the lease`,
      `"${p.title}" just passed ${commas(limitOf(p)!)} streams, and that's all my license for "${beat.title}" covers. ` +
      `I can pay ${formatMoney(price)} for the ${leaseInText(tier)}` +
      (offer ? `, or ${formatMoney(offer.amount)} and the beat is mine alone. ` : '. ') +
      `If we don't sort it out in ${OVER_LIMIT.days} days the song has to come down. You can answer under Offers in the ${BRANDS.beatStore} app.`);
    this.sim.events.emit('offersChanged', {});
  }

  private waitForAnswer(p: Placement, now: number): void {
    const w = p.overLimit!;
    // A counter-offer you're waiting on keeps the clock from running out.
    if (now >= w.until && this.buyout(p)?.status !== 'countered') {
      this.sim.messages.send(p.artist, `Had to take "${p.title}" down`, `Never heard back about the license, so "${p.title}" is off every platform. Shame, it was moving.`);
      this.takeDown(p);
    } else if (!w.reminded && now >= w.until - OVER_LIMIT.remindDays * MINUTES_PER_DAY) {
      w.reminded = true;
      this.sim.messages.send(p.artist, `Re: "${p.title}"`, `Still need an answer about "${p.title}". It comes down tomorrow if we can't agree.`);
    }
  }

  private takeDown(p: Placement): void {
    p.status = 'down';
    p.overLimit = null;
    p.recent = [];
    const song = this.sim.industry.song(p.songId!);
    if (song) this.sim.industry.pull(song);
    this.closeOffer(p);
  }

  private closeOffer(p: Placement): void {
    const o = this.buyout(p);
    if (o) o.status = 'closed';
    this.sim.events.emit('offersChanged', {});
  }

  /** The exclusive on a beat was sold to someone: their own song moves to that deal. */
  boughtOut(beatId: number, artistId: number | undefined, royalty: number): void {
    for (const p of this.state.placements) if (p.beatId === beatId && p.artistId === artistId && p.status !== 'down' && p.tier !== 'collab') relicense(p, 'exclusive', royalty);
    this.changed();
  }

  // ---------- Money ----------

  private payOut(time: CalendarTime, now: number): void {
    const due = this.state.accrued.filter((a) => a.month + SOCIETY.payAfterMonths <= monthOf(time));
    if (due.length === 0) return;
    this.state.accrued = this.state.accrued.filter((a) => !due.includes(a));
    for (const { month, amount: raw } of due) {
      const amount = Math.floor(raw);
      if (amount < 1) continue;
      const name = monthName(month);
      this.sim.economy.record(amount, `${BRANDS.royalties}: ${name} royalties`, 'income');
      this.state.statements.push({ month, amount, paidAt: now });
      this.state.paidTotal += amount;
      this.sim.messages.send(BRANDS.royalties, `Your ${name} royalties`, `We paid you ${formatMoney(amount)} for everything your songs were played in ${name}. Open ${BRANDS.royalties} to see what is coming next.`);
    }
    this.changed();
  }

  // ---------- Playtesting ----------

  private debugRelease(uncredited = false): CommandResult {
    const beat = this.sim.beathub.active().map((l) => this.sim.beathub.beat(l.beatId)!).sort((a, b) => b.quality.score - a.quality.score)[0];
    if (!beat) return fail(`List a beat on ${BRANDS.beatStore} first.`);
    const day = toCalendar(this.sim.state.clock.totalMinutes).day;
    for (let i = 0; i < 60; i++) {
      const artist = this.sim.industry.buyer(beat.settings.genre, false);
      if (this.planned().some((p) => p.artistId === artist.id)) continue; // their other song would come out instead
      const plan = planSong(this.state, this.sim.state.industry, { beatId: beat.id, artistId: artist.id, tier: 'mp3', royalty: LEASE_ROYALTY }, day);
      if (plan?.status !== 'planned') continue;
      if (uncredited) plan.credit = 'missing';
      this.sim.industry.releaseNow(artist);
      break;
    }
    return this.changed();
  }

  private debugBlowUp(): CommandResult {
    const p = this.songs().find((x) => x.status === 'out' && !x.overLimit && limitOf(x) !== null);
    const song = p && this.sim.industry.song(p.songId!);
    if (!p || !song) return fail('No leased song is out yet.');
    song.streams += limitOf(p)!;
    song.peak = Math.max(song.peak * 3, 20_000);
    this.sim.clock.skip(MINUTES_PER_DAY - (this.sim.state.clock.totalMinutes % MINUTES_PER_DAY));
    return ok;
  }

  private changed(): CommandResult {
    this.playsByBeat = null;
    this.sim.events.emit('catalogChanged', {});
    return ok;
  }
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (month: number) => MONTHS[month % 12]!;
