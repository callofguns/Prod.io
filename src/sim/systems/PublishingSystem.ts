import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import { type Cents, formatMoney } from '../core/money';
import { nextFloat, nextInt, pick } from '../core/rng';
import { toCalendar } from '../core/time';
import { dailyStreams } from '../industry';
import { hash } from '../relations';
import type { Brief, WorkRef } from '../empire';
import { GENRES, type GenreId } from '../../content/music';
import { YOUR_LABEL } from '../../content/label';
import { BRIEFS, GENRE_MOODS, MOOD_IDS, NEAR_MOODS, SYNC, type BriefKind, type MoodId } from '../../content/empire';

/** Something you can pitch: a song on your label, one you made with somebody, or a beat. */
export interface Work {
  ref: WorkRef;
  title: string;
  /** Who else is on it. */
  artist: string | null;
  genre: GenreId;
  mood: MoodId;
  quality: number;
  /** Day it can be pitched again, while it's in use. */
  restsUntil: number | null;
  /** It's in another pitch right now. */
  pitched: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const refKey = (r: WorkRef) => `${r.kind}:${r.id}`;

/** The feeling of a song: always the same for the same song. */
export function moodOf(genre: GenreId, title: string): MoodId {
  const weights = GENRE_MOODS[genre];
  const total = MOOD_IDS.reduce((s, m) => s + weights[m], 0);
  let at = hash('mood', genre, title) % total;
  return MOOD_IDS.find((m) => (at -= weights[m]) < 0)!;
}

/**
 * Your publishing company: movies, shows, games and ads say what they need,
 * and you pitch a song. It also collects the songwriting money of your label.
 */
export class PublishingSystem implements System {
  readonly id = 'publishing';

  constructor(private sim: Simulation) {
    sim.handle('pitchBrief', ({ briefId, ref }) => this.pitch(briefId, ref));
    sim.events.on('dayStarted', ({ time }) => {
      if (!this.active()) return;
      for (const b of [...this.state.briefs]) if (b.pitch && time.day >= b.pitch.answerDay) this.answer(b, time.day);
      this.state.briefs = this.state.briefs.filter((b) => b.pitch || b.untilDay >= time.day);
      for (const [k, day] of Object.entries(this.state.resting)) if (day <= time.day) delete this.state.resting[k];
      if (time.weekdayIndex === 1 || time.weekdayIndex === 4) this.newBriefs(time.day, SYNC.perWeek(this.state.publishingName) / 2);
    });
    sim.events.on('monthStarted', () => {
      if (!this.active()) return;
      const amount = Math.floor(this.state.songwriting);
      this.state.songwriting -= amount;
      sim.empire.book(amount, `Songwriting money: ${sim.state.label.name}`, 'publishing');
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
    return this.sim.empire.runs('publishing');
  }

  brief(id: number): Brief | undefined {
    return this.state.briefs.find((b) => b.id === id);
  }

  /** Everything you own and could pitch, best first. */
  works(): Work[] {
    const { sim, state } = this;
    const out = new Set(state.briefs.flatMap((b) => (b.pitch ? [refKey(b.pitch.ref)] : [])));
    const work = (ref: WorkRef, title: string, artist: string | null, genre: GenreId, quality: number): Work => ({
      ref, title, artist, genre, quality, mood: moodOf(genre, title), restsUntil: state.resting[refKey(ref)] ?? null, pitched: out.has(refKey(ref)),
    });
    const list: Work[] = sim.state.label.songs.map((s) => work({ kind: 'song', id: s.id }, s.title, s.artist, s.genre, s.quality));
    for (const c of sim.state.relations.collabs) {
      const beat = sim.beathub.beat(c.beatId);
      if (c.label === null && beat) list.push(work({ kind: 'collab', id: c.id }, c.title, c.artist, beat.settings.genre, c.quality));
    }
    for (const b of sim.state.studio.beats) {
      if (sim.beathub.listing(b.id)?.status === 'soldExclusive') continue;
      list.push(work({ kind: 'beat', id: b.id }, b.title, null, b.settings.genre, b.quality.score));
    }
    return list.sort((a, b) => b.quality - a.quality);
  }

  /** How well something fits a brief, 0-100. */
  match(b: Brief, w: Pick<Work, 'genre' | 'mood' | 'quality'>): number {
    const m = SYNC.match;
    const mood = w.mood === b.mood ? m.mood : NEAR_MOODS[b.mood].includes(w.mood) ? m.near : 0;
    return Math.round(clamp((w.genre === b.genre ? m.genre : 0) + mood + clamp(m.quality + Math.min(0, w.quality - b.quality) * m.slope, 0, m.quality), 0, 100));
  }

  /** What you could pitch for a brief, best match first. */
  options(b: Brief): { work: Work; match: number }[] {
    return this.works().filter((w) => !w.pitched && w.restsUntil === null).map((work) => ({ work, match: this.match(b, work) }))
      .sort((x, y) => y.match - x.match || y.work.quality - x.work.quality);
  }

  chance(match: number): number {
    return SYNC.chance(match, this.state.publishingName, this.sim.state.player.skills.business);
  }

  /** What the artist on a song gets of a fee. */
  artistShare(ref: WorkRef): number {
    if (ref.kind === 'song') {
      const song = this.sim.label.song(ref.id);
      return (song && this.sim.label.contract(song.contractId)?.royalty) ?? 0;
    }
    return ref.kind === 'collab' ? 1 - (this.sim.releases.collab(ref.id)?.share ?? 0.5) : 0;
  }

  /** Your label's songs come with songwriting money that nobody collected before. */
  collect(received: number): void {
    if (this.active()) this.state.songwriting += received * SYNC.admin;
  }

  // ---------- Briefs ----------

  started(): void {
    this.newBriefs(this.today, 3);
  }

  private newBriefs(day: number, wanted: number): void {
    for (let left = wanted; left > 0; left--) if (this.state.briefs.length < 9 && this.roll() < left) this.write(day);
    this.changed();
  }

  private write(day: number): void {
    const { rng } = this.state;
    const kinds = (Object.keys(BRIEFS) as BriefKind[]).filter((k) => this.state.publishingName >= BRIEFS[k].name0);
    let at = this.roll() * kinds.reduce((s, k) => s + BRIEFS[k].weight, 0);
    const kind = kinds.find((k) => (at -= BRIEFS[k].weight) < 0) ?? 'indie';
    const def = BRIEFS[kind];
    const genre = pick(rng, Object.keys(GENRES) as GenreId[]);
    const moods = GENRE_MOODS[genre];
    let m = this.roll() * MOOD_IDS.reduce((s, id) => s + moods[id], 0);
    const level = this.roll();
    const fee = def.fee[0] * Math.pow(def.fee[1] / def.fee[0], this.roll() * 0.5 + level * 0.5);
    this.state.briefs.push({
      id: this.state.nextBriefId++, kind, client: pick(rng, def.clients), scene: pick(rng, def.scenes), genre,
      mood: MOOD_IDS.find((id) => (m -= moods[id]) < 0) ?? 'dark', quality: Math.round(def.quality[0] + level * (def.quality[1] - def.quality[0])),
      fee: Math.round(fee / 5_000) * 5_000, untilDay: day + nextInt(rng, ...SYNC.waitDays), pitch: null,
    });
  }

  private pitch(id: number, ref: WorkRef): CommandResult {
    const b = this.brief(id);
    if (!b) return fail('They already picked a song.');
    if (b.pitch) return fail('You already sent them a song.');
    const work = this.works().find((w) => refKey(w.ref) === refKey(ref));
    if (!work) return fail("You don't own that song any more.");
    if (work.pitched) return fail('That one is already with somebody else.');
    if (work.restsUntil !== null) return fail('That one is still in use.');
    b.pitch = { ref, title: work.title, match: this.match(b, work), answerDay: this.today + nextInt(this.state.rng, ...SYNC.answerDays) };
    this.sim.skills.gain('business', 0.4);
    return this.changed();
  }

  private answer(b: Brief, day: number): void {
    const { ref, title, match } = b.pitch!;
    this.state.briefs = this.state.briefs.filter((x) => x !== b);
    const key = refKey(ref);
    const work = this.works().find((w) => refKey(w.ref) === key);
    const director = (this.sim.directors.of('publishing')?.skill ?? 0) / 100;
    const won = !!work && this.roll() < Math.min(0.95, this.chance(match) + director * 0.06);
    this.state.placements.push({ id: b.id, title, client: b.client, kind: b.kind, fee: won ? b.fee : 0, won, day });
    if (this.state.placements.length > 60) this.state.placements.shift();
    if (!won) {
      this.state.publishingName = Math.min(1, this.state.publishingName + SYNC.lose);
      this.sim.events.emit('notice', { text: `${b.client} went with another song.`, tone: 'info' });
      this.changed();
      return;
    }
    this.state.publishingName = Math.min(1, this.state.publishingName + SYNC.win * (0.6 + BRIEFS[b.kind].boost * 0.25));
    this.state.resting[key] = day + SYNC.restDays;
    this.sim.empire.book(b.fee, `${b.client}: "${title}"`, 'publishing');
    this.share(ref, b.fee, title);
    this.boost(ref, day, BRIEFS[b.kind].boost, b.client);
    this.sim.needs.change({ mood: 5 });
    this.sim.events.emit('notice', { text: `"${title}" is in ${b.client}. ${formatMoney(b.fee)}.`, tone: 'good' });
    this.changed();
  }

  /** The artist gets their part, after what they still owe your label. */
  private share(ref: WorkRef, fee: Cents, title: string): void {
    let due = Math.round(fee * this.artistShare(ref));
    if (due <= 0) return;
    if (ref.kind === 'song') {
      const c = this.sim.label.contract(this.sim.label.song(ref.id)!.contractId);
      if (c) {
        const recouped = Math.min(due, c.balance);
        c.balance -= recouped;
        due = Math.round(due - recouped);
      }
    }
    this.sim.empire.book(-due, `Artist's part: "${title}"`, 'publishing');
  }

  /** People look up the song they just heard. */
  private boost(ref: WorkRef, day: number, boost: number, client: string): void {
    const songId = ref.kind === 'song' ? this.sim.label.song(ref.id)?.songId
      : ref.kind === 'collab' ? this.sim.state.catalog.placements.find((p) => p.title === this.sim.releases.collab(ref.id)?.title && p.tier === 'collab')?.songId : null;
    const song = songId ? this.sim.industry.song(songId) : undefined;
    const artistId = ref.kind === 'song' ? this.sim.label.song(ref.id)?.artistId : ref.kind === 'collab' ? this.sim.releases.collab(ref.id)?.artistId : undefined;
    const p = artistId === undefined ? undefined : this.sim.industry.person(artistId);
    if (song) {
      song.viralPeak = Math.max(dailyStreams(song, day) * (1 + boost * 0.5), song.peak * 0.08 * boost);
      song.viralDay = day - song.day + 1;
    }
    if (!p) return;
    p.fame = Math.min(98, p.fame + boost * 0.25 * Math.max(0, 1 - p.fame / 90));
    this.sim.relations.change(p.id, 3, p.label === YOUR_LABEL ? `You got them into ${client}` : `Your song is in ${client}`);
  }

  private changed(): CommandResult {
    this.sim.events.emit('empireChanged', {});
    return ok;
  }
}
