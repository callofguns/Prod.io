import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import { formatMoney } from '../core/money';
import { nextFloat, nextInt, pick } from '../core/rng';
import { formatClock, MINUTES_PER_DAY, MINUTES_PER_HOUR, toCalendar } from '../core/time';
import { say, sortChirps, type Person } from '../industry';
import type { Booking, Collab, LiveSession, SongDeal } from '../relations';
import type { Beat } from '../core/state';
import { BOND, TASTE } from '../../content/relations';
import { ROOMS, SESSION, SIT_IN, SPLIT, STAGES, type Moment, type MomentOption, type Place, type RoomId } from '../../content/sessions';
import { labelById, songTitle } from '../../content/industry';
import { LABEL, YOUR_LABEL } from '../../content/label';
import { BRANDS } from '../../content/brands';
import { AREAS } from '../../content/city';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const MOMENT_BY_ID = new Map(STAGES.flatMap((s) => s.moments).map((m) => [m.id, m]));
export const momentById = (id: string): Moment => MOMENT_BY_ID.get(id)!;

/**
 * Studio sessions. You plan one in a DM; small artists come to your apartment,
 * bigger ones wait at Midtown Sound. You pick a beat, handle a few moments,
 * and end up with a song and a split.
 */
export class SessionSystem implements System {
  readonly id = 'sessions';

  constructor(private sim: Simulation) {
    sim.handle('cancelSession', ({ bookingId }) => this.cancel(bookingId));
    sim.handle('startSession', ({ beatId, room }) => this.start(beatId, room));
    sim.handle('playMoment', ({ optionId }) => this.play(optionId));
    sim.handle('settleSplit', ({ ask }) => this.settle(ask));
    sim.handle('debugSession', () => this.debugSession());
    sim.events.on('minute', ({ totalMinutes }) => {
      if (this.state.bookings.length > 0) this.watch(totalMinutes);
    });
  }

  private get state() {
    return this.sim.state.relations;
  }

  private get now() {
    return this.sim.state.clock.totalMinutes;
  }

  // ---------- Planning ----------

  /** Signed and bigger artists want a real studio: yours, if it's good enough for them. */
  placeFor(p: Person): Place {
    if (p.label === YOUR_LABEL && this.sim.property.site()) return 'own';
    const { base, perSound } = SESSION.ownFame;
    if (this.sim.property.site() && p.fame <= base + this.sim.property.sound() * perSound) return 'own';
    return p.fame > SESSION.homeMaxFame || p.label ? 'studio' : 'home';
  }

  placeName(place: Place): string {
    return place === 'home' ? 'your place' : place === 'own' ? this.sim.state.business.name : BRANDS.studio;
  }

  /** You moved: sessions planned at your studio go wherever they'd want to meet now. */
  moved(): void {
    // Without a studio there is no table to sit at.
    if (!this.sim.property.site()) this.state.bookings = this.state.bookings.filter((b) => !b.meeting);
    for (const b of this.state.bookings) {
      const p = this.sim.industry.person(b.artistId);
      if (b.place === 'own' && p) b.place = this.placeFor(p);
    }
    this.changed();
  }

  booking(artistId: number): Booking | undefined {
    return this.state.bookings.find((b) => b.artistId === artistId);
  }

  /** Why you can't ask someone for a session, or null. */
  askBlocker(p: Person): string | null {
    if (p.label !== YOUR_LABEL && this.sim.relations.bond(p.id) < SESSION.minBond) return 'Get to know each other first.';
    if (this.booking(p.id)) return 'You already planned one.';
    if (this.state.bookings.length >= SESSION.maxBooked) return 'You have enough sessions planned.';
    const last = this.state.collabs.filter((c) => c.artistId === p.id).at(-1);
    const today = toCalendar(this.now).day;
    if (last && today - last.madeDay < SESSION.againDays) return 'You just worked together.';
    return null;
  }

  /** Too close to a session you already planned. */
  clashes(at: number): boolean {
    return this.state.bookings.some((b) => Math.abs(b.at - at) < 5 * MINUTES_PER_HOUR);
  }

  /** Times they can come: two or three, never on top of another session. */
  slots(p: Person): number[] {
    const day = this.now - (this.now % MINUTES_PER_DAY);
    const free = SESSION.slots.map(([d, h]) => day + d * MINUTES_PER_DAY + h * MINUTES_PER_HOUR)
      .filter((at) => at >= this.now + SESSION.notice && !this.clashes(at) && (this.placeFor(p) !== 'own' || this.sim.bookings.roomFor(at)));
    const skip = free.length > 3 ? p.id % (free.length - 2) : 0;
    return free.slice(skip, skip + 3);
  }

  /** Returns why it can't be planned, or null. */
  book(p: Person, at: number): string | null {
    if (this.clashes(at)) return 'You have another session around that time.';
    const bond = this.sim.relations.bond(p.id);
    this.state.bookings.push({
      id: this.state.nextBookingId++, artistId: p.id, place: this.placeFor(p), at,
      flakes: this.state.sessions > 0 && p.label !== YOUR_LABEL && nextFloat(this.state.rng) < SESSION.flake[p.trait] * (1.2 - bond / 100), reminded: false,
    });
    this.state.bookings.sort((a, b) => a.at - b.at);
    this.sim.relations.contact(p.id).turnedDown = 0;
    this.changed();
    return null;
  }

  /** They come by to talk about a contract. */
  bookMeeting(p: Person, at: number): void {
    this.state.bookings.push({ id: this.state.nextBookingId++, artistId: p.id, place: 'own', at, flakes: false, reminded: false, meeting: true });
    this.state.bookings.sort((a, b) => a.at - b.at);
    this.sim.relations.contact(p.id).known = true;
    this.changed();
  }

  /** You sat down with them. */
  meetingStarted(b: Booking): void {
    this.drop(b);
  }

  private cancel(bookingId: number): CommandResult {
    const b = this.state.bookings.find((x) => x.id === bookingId);
    const p = b && this.sim.industry.person(b.artistId);
    if (!b) return fail('That session is gone.');
    this.drop(b);
    if (p) {
      const late = b.at - this.now < 4 * MINUTES_PER_HOUR;
      this.sim.relations.change(p.id, late ? BOND.lateCancel : BOND.cancel, late ? 'You cancelled last minute' : b.meeting ? 'You cancelled a meeting' : 'You cancelled a session');
      this.sim.relations.tell(p, 'cancel');
    }
    return ok;
  }

  private drop(b: Booking): void {
    this.state.bookings = this.state.bookings.filter((x) => x !== b);
    this.changed();
  }

  /** Reminders, and people (you included) who don't show up. */
  private watch(now: number): void {
    for (const b of [...this.state.bookings]) {
      const p = this.sim.industry.person(b.artistId);
      if (!p?.active) {
        this.drop(b);
        continue;
      }
      if (!b.reminded && now >= b.at - SESSION.remindBefore) {
        b.reminded = true;
        this.sim.relations.tell(p, b.meeting ? 'remindMeet' : 'remind', { time: formatClock(toCalendar(b.at)), place: this.placeName(b.place) });
      }
      if (b.flakes && now >= b.at + 25) {
        this.drop(b);
        this.sim.relations.change(p.id, -2, 'They never showed up');
        this.sim.relations.flaked(p);
      } else if (!b.flakes && now >= b.at + SESSION.late) {
        this.drop(b);
        this.sim.relations.change(p.id, BOND.youNoShow, 'You never showed up');
        this.sim.relations.tell(p, b.meeting ? 'noShowMeet' : 'noShow');
        this.sim.beef.provoke(p, 'noShow');
      } else if (now === b.at - SESSION.early) this.changed(); // they arrive
    }
  }

  // ---------- In the room ----------

  /** The session waiting where you are right now. */
  here(): Booking | null {
    const area = this.sim.city.area();
    const place: Place | null = area === 'apartment' ? 'home' : area === 'studio' ? 'studio' : this.sim.property.inside() ? 'own' : null;
    if (!place) return null;
    return this.state.bookings.find((b) => b.place === place && !b.flakes && this.now >= b.at - SESSION.early) ?? null;
  }

  /** The artist standing in the room with you, if any. */
  guest(): Person | null {
    const id = this.state.live?.artistId ?? this.here()?.artistId;
    return id === undefined ? null : this.sim.industry.person(id) ?? null;
  }

  rooms(place: Place): RoomId[] {
    return place === 'home' ? ['home'] : place === 'own' ? ['own'] : ['roomB', 'roomA'];
  }

  roomPrice(room: RoomId): number {
    return ROOMS[room].hourly * SESSION.hours;
  }

  /** Beats you can still use: not sold outright, and not on another song you made. */
  beats(): Beat[] {
    return this.sim.state.studio.beats.filter((b) => this.sim.beathub.listing(b.id)?.status !== 'soldExclusive' && !this.state.collabs.some((c) => c.beatId === b.id));
  }

  startBlocker(): string | null {
    if (this.sim.activity.isBusy()) return 'You are busy.';
    if (!this.here()) return 'Nobody is waiting for you here.';
    if (this.here()!.meeting) return 'They came to talk, not to record.';
    if (this.beats().length === 0) return 'You need a beat first.';
    if (this.sim.state.needs.energy < SESSION.minEnergy) return 'You are too tired to run a session.';
    return null;
  }

  private start(beatId: number, room: RoomId): CommandResult {
    const blocked = this.startBlocker();
    if (blocked) return fail(blocked);
    const b = this.here()!;
    const p = this.sim.industry.person(b.artistId)!;
    if (!this.beats().some((x) => x.id === beatId)) return fail('Pick one of your free beats.');
    if (!this.rooms(b.place).includes(room)) return fail('Pick a room.');
    const price = this.roomPrice(room);
    if (this.sim.state.player.cash < price) return fail(`Card declined. ${ROOMS[room].name} costs ${formatMoney(price)} for ${SESSION.hours} hours.`);
    if (price > 0) this.sim.economy.record(-price, `${BRANDS.studio}: ${ROOMS[room].name}, ${SESSION.hours} hours`, 'other');
    const stages = b.place === 'home' ? STAGES.slice(0, 3) : STAGES;
    const recent = this.state.collabs.length % 2; // nudges repeats apart
    const moments = stages.map((s) => {
      const pool = s.moments.filter((m) => !m.traits || m.traits.includes(p.trait));
      return pool[(nextInt(this.state.rng, 0, pool.length - 1) + recent) % pool.length]!.id;
    });
    this.drop(b);
    this.state.live = { artistId: p.id, place: b.place, room, beatId, startedAt: this.now, moments, results: [], points: 0, song: null };
    this.sim.state.activity = { kind: 'session', startedAt: this.now, until: this.now + SESSION.hours * MINUTES_PER_HOUR, label: `Session with ${p.name}` };
    this.sim.events.emit('activityChanged', { activity: this.sim.state.activity });
    this.changed();
    return ok;
  }

  /** The moment you're in, or null once the song is done. */
  moment(): Moment | null {
    const live = this.state.live;
    const id = live?.moments[live.results.length];
    return id ? momentById(id) : null;
  }

  private play(optionId: string): CommandResult {
    const live = this.state.live;
    const m = this.moment();
    const o = m?.options.find((x) => x.id === optionId);
    const p = live && this.sim.industry.person(live.artistId);
    if (!live || !m || !o || !p) return fail('That moment has passed.');
    const pts = this.worth(o, p);
    live.points += pts;
    live.results.push({ momentId: m.id, optionId, good: pts >= 0.4 });
    this.sim.skills.gain('vocalEngineering', SESSION.xp.vocalEngineering / live.moments.length);
    if (o.skill) this.sim.skills.gain(o.skill, SESSION.xp.used);
    this.sim.clock.skip(Math.round((SESSION.hours * MINUTES_PER_HOUR) / live.moments.length));
    if (live.results.length === live.moments.length) this.finish(live, p);
    this.changed();
    return ok;
  }

  /** How well a choice goes: their taste, the skill it takes, how rested you are, and a bit of luck. */
  private worth(o: MomentOption, p: Person): number {
    const rng = this.state.rng;
    const luck = (nextFloat(rng) * 2 - 1) * SESSION.luck;
    const need = 14 + p.fame * 0.5;
    const skill = o.skill ? clamp((this.sim.state.player.skills[o.skill] - need) / SESSION.skillSpan, -2, 2.5) + 0.7 : 0;
    const { energy, mood } = this.sim.state.needs;
    const shape = (energy < 30 ? -0.6 : 0) + (mood < 35 ? -0.4 : mood > 75 ? 0.2 : 0);
    return TASTE[p.trait][o.tone] * SESSION.taste + skill + shape + luck;
  }

  private finish(live: LiveSession, p: Person): void {
    const cfg = SESSION.quality;
    const rng = this.state.rng;
    const beat = this.sim.beathub.beat(live.beatId)!;
    const day = clamp((live.points / live.moments.length) * cfg.perPoint, cfg.min, cfg.max);
    const quality = Math.round(clamp(
      cfg.talent * p.talent + cfg.beat * beat.quality.score + cfg.base + cfg.vocal * this.sim.state.player.skills.vocalEngineering
      + ROOMS[live.room].quality + (live.room === 'own' ? this.sim.property.sessionQuality() : 0) + (beat.settings.genre === p.genre ? 0 : cfg.offGenre) + day + (nextFloat(rng) * 2 - 1) * cfg.luck, 10, 99));
    live.song = { title: songTitle(beat.settings.genre, () => nextFloat(rng)), quality, offer: this.firstOffer(p), answered: null };
  }

  // ---------- The split ----------

  private firstOffer(p: Person): SongDeal {
    if (p.label === YOUR_LABEL) return { share: LABEL.yourPoints, advance: 0 }; // your label owns the rest
    return p.label ? { share: SPLIT.signedShare(p.fame), advance: SPLIT.advance(p.fame) } : { share: SPLIT.share(p.fame), advance: 0 };
  }

  /** What you'd get by asking for more, or by being generous. */
  askFor(offer: SongDeal, ask: 'more' | 'less'): SongDeal {
    const dir = ask === 'more' ? 1 : -1;
    const share = offer.share + dir * SPLIT.step(offer.share);
    return { share: Math.round(share * 1000) / 1000, advance: Math.round((offer.advance * (1 + dir * SPLIT.advanceStep)) / 2500) * 2500 };
  }

  moreOdds(p: Person): number {
    const c = SPLIT.more;
    return clamp(c.base + this.sim.state.player.skills.business * c.business + (this.sim.relations.bond(p.id) - 40) * c.bond - p.fame * c.fame, 0.05, 0.92);
  }

  private settle(ask: 'accept' | 'more' | 'less'): CommandResult {
    const live = this.state.live;
    const p = live && this.sim.industry.person(live.artistId);
    if (!live?.song || !p) return fail('There is no song to split.');
    const { song } = live;
    if (ask === 'accept') return this.wrapUp(live, p);
    if (p.label === YOUR_LABEL) return fail('Your label owns this one. Your points are fixed.');
    if (song.answered) return fail('You already talked about it.');
    if (ask === 'more') {
      this.sim.skills.gain('business', 0.6);
      if (nextFloat(this.state.rng) < this.moreOdds(p)) {
        song.offer = this.askFor(song.offer, 'more');
        song.answered = 'more';
      } else {
        song.answered = 'refused';
        this.sim.relations.change(p.id, SPLIT.more.badBond, 'You pushed for a bigger share');
      }
    } else {
      song.offer = this.askFor(song.offer, 'less');
      song.answered = 'less';
      this.sim.relations.change(p.id, SPLIT.less.bond, 'You gave them a bigger share');
    }
    this.changed();
    return ok;
  }

  private wrapUp(live: LiveSession, p: Person): CommandResult {
    const song = live.song!;
    const { day } = toCalendar(this.now);
    const mood = live.points / live.moments.length;
    this.state.live = null;
    this.state.sessions += 1;
    this.sim.state.activity = null;
    const collab: Collab = {
      id: this.state.nextCollabId++, artistId: p.id, artist: p.name, beatId: live.beatId, title: song.title, quality: song.quality, share: song.offer.share,
      label: p.label, madeDay: day, status: 'ready', day: null, featId: null, push: 0, reminded: false,
    };
    this.state.collabs.push(collab);
    if (song.offer.advance > 0) this.sim.economy.record(song.offer.advance, `${labelById(p.label)?.name ?? p.name}: advance for "${song.title}"`, 'income');
    if (p.label === YOUR_LABEL) this.sim.label.fromSession(collab, p);
    else if (p.label) this.sim.releases.labelPlans(collab);
    this.sim.beathub.takeOff(live.beatId);
    this.sim.relations.change(p.id, Math.round(clamp(5 + mood * 2.4, -5, 11)), mood >= 0 ? 'You made a song together' : 'A rough session');
    this.sim.needs.change({ mood: clamp(4 + mood * 2, -4, 9) });
    if (mood > 0.3) {
      say(this.sim.state.industry, p, 'withYou', this.now + nextInt(this.state.rng, 20, 180), { you: this.sim.state.player.alias });
      sortChirps(this.sim.state.industry);
    }
    if (mood < -0.9) this.sim.beef.provoke(p, 'session', 0.35);
    this.sim.relations.tell(p, mood >= 0 ? 'afterGood' : 'afterBad');
    this.sim.events.emit('activityChanged', { activity: null });
    this.changed();
    return ok;
  }

  /** An hour and a half next to a real engineer. */
  sitIn(): CommandResult {
    this.sim.economy.record(-SIT_IN.price, `${BRANDS.studio}: sat in on a session`, 'education');
    this.sim.clock.skip(SIT_IN.minutes);
    const gained = this.sim.skills.gain('vocalEngineering', SIT_IN.xp);
    this.sim.events.emit('notice', { text: `+${Math.round(gained * 10) / 10} Vocal Engineering from watching a session.`, tone: 'good' });
    return ok;
  }

  // ---------- Playtesting ----------

  private debugSession(): CommandResult {
    const area = this.sim.city.area();
    const place: Place | null = area === 'studio' ? 'studio' : area === 'apartment' ? 'home' : this.sim.property.inside() ? 'own' : null;
    if (!place) return fail(`Go home, to ${AREAS.studio.name} or to your studio first.`);
    const pool = this.sim.industry.artists().filter((p) => (this.placeFor(p) === place || (place === 'home' && this.placeFor(p) === 'own')) && !this.booking(p.id) && this.state.beef?.id !== p.id);
    const p = pick(this.state.rng, pool);
    this.sim.relations.change(p.id, 25, 'Playtesting');
    this.state.bookings.unshift({ id: this.state.nextBookingId++, artistId: p.id, place, at: this.now, flakes: false, reminded: true });
    this.changed();
    return ok;
  }

  private changed(): void {
    this.sim.events.emit('sessionsChanged', {});
    this.sim.relations.changed();
  }
}
