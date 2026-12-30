import type { Simulation, System } from '../Simulation';
import { fail, ok } from '../core/commands';
import { nextFloat } from '../core/rng';
import { toCalendar } from '../core/time';
import { INDUSTRY } from '../../content/industry';
import type { GenreId } from '../../content/music';
import {
  chartShares, isArtist, labelOf, personById, PLAYER_ID, release, say, songById, stepDay, sortChirps, type Chirp, type MadeSong, type Person, type Song, type YourBeat, type YourSongs,
} from '../industry';
import { popularityOf } from '../trends';

export interface ProducerRank {
  rank: number;
  /** Null for the player. */
  person: Person | null;
  sales: number;
}

/** The music industry: artists, rival producers, releases, the Top 50 and Chirp. Moves on every day without you. */
export class IndustrySystem implements System {
  readonly id = 'industry';

  constructor(private sim: Simulation) {
    sim.handle('followPerson', ({ personId, follow }) => {
      if (!this.person(personId)) return fail('Unknown artist.');
      const others = this.state.following.filter((id) => id !== personId);
      this.state.following = follow ? [...others, personId] : others;
      sim.events.emit('industryChanged', {});
      return ok;
    });
    sim.events.on('dayStarted', ({ time }) => {
      stepDay(this.state, time.day, popularityOf(sim.state.trends), true, this.yours);
      if (time.weekdayIndex === 1) this.sim.trends.pull(chartShares(this.state), INDUSTRY.chartTrendPull);
      sim.events.emit('industryChanged', {});
    });
  }

  private get state() {
    return this.sim.state.industry;
  }

  private readonly yours: YourSongs = {
    beatFor: (artist) => this.sim.catalog.beatFor(artist),
    released: (song) => this.sim.catalog.released(song),
    keep: () => {
      const { contacts, collabs, bookings } = this.sim.state.relations;
      return [...this.sim.state.label.contracts.map((c) => c.artistId), ...contacts.map((c) => c.id), ...collabs.map((c) => c.artistId), ...bookings.map((b) => b.artistId)];
    },
  };

  /** Playtesting: an artist's song on your beat comes out today. */
  releaseNow(artist: Person): void {
    const beat = this.sim.catalog.beatFor(artist);
    const { trends, clock } = this.sim.state;
    if (beat) this.sim.catalog.released(release(this.state, artist, toCalendar(clock.totalMinutes).day, popularityOf(trends), beat));
    this.sim.events.emit('industryChanged', {});
  }

  /** A song from one of your sessions comes out today. */
  releaseMade(artist: Person, beat: YourBeat): Song {
    const { trends, clock } = this.sim.state;
    const song = release(this.state, artist, toCalendar(clock.totalMinutes).day, popularityOf(trends), beat);
    say(this.state, artist, 'releaseYours', clock.totalMinutes + 10 * 60, { song: song.title, you: beat.you });
    sortChirps(this.state);
    this.sim.events.emit('industryChanged', {});
    return song;
  }

  /** Your label puts out a song today. `beat` is set when it's on a beat of yours. */
  releaseLabel(artist: Person, beat: YourBeat | null, made: MadeSong): Song {
    const { trends, clock } = this.sim.state;
    const song = release(this.state, artist, toCalendar(clock.totalMinutes).day, popularityOf(trends), beat, made);
    song.yours = true;
    say(this.state, artist, beat?.credited ? 'releaseYours' : 'release', clock.totalMinutes + 10 * 60, { song: song.title, you: this.sim.state.player.alias });
    sortChirps(this.state);
    this.sim.events.emit('industryChanged', {});
    return song;
  }

  /** Takes a song off every platform: it stops getting streams. */
  pull(song: Song): void {
    song.peak = 0;
    song.viralPeak = 0;
  }

  /** Who made the beat. Songs on your beats carry your name. */
  producerName(song: Song): string {
    return song.producerId === PLAYER_ID ? this.sim.state.player.alias : this.person(song.producerId)?.name ?? 'Unknown';
  }

  // ---------- Queries ----------

  person(id: number): Person | undefined {
    return personById(this.state, id);
  }

  byName(name: string): Person | undefined {
    return this.state.people.find((p) => p.name === name);
  }

  song(id: number): Song | undefined {
    return songById(this.state, id);
  }

  follows(id: number): boolean {
    return this.state.following.includes(id);
  }

  listeners(p: Person): number {
    return INDUSTRY.listeners(p.fame);
  }

  /** "Crownline", or "Independent" without a label. */
  labelName(p: Person): string {
    return labelOf(this.state, p.label)?.name ?? 'Independent';
  }

  artists(genre?: GenreId): Person[] {
    return this.state.people.filter((p) => p.active && isArtist(p) && (!genre || p.genre === genre)).sort((a, b) => b.fame - a.fame);
  }

  /** Someone's songs, newest first, as lead, feature or producer. */
  songsOf(id: number): Song[] {
    return this.state.songs.filter((x) => x.artistId === id || x.featId === id || x.producerId === id).sort((a, b) => b.day - a.day || b.id - a.id);
  }

  rankOf(songId: number): number | null {
    const i = this.state.chart.findIndex((e) => e.songId === songId);
    return i < 0 ? null : i + 1;
  }

  /** Songs from the last week, biggest names first. */
  newReleases(): Song[] {
    const today = toCalendar(this.sim.state.clock.totalMinutes).day;
    return this.state.songs.filter((x) => today - x.day < 7).sort((a, b) => b.peak - a.peak);
  }

  /** Posts up to now, newest first. */
  feed(followingOnly = false): Chirp[] {
    const now = this.sim.state.clock.totalMinutes;
    return this.state.chirps.filter((c) => c.minute <= now && (!followingOnly || this.follows(c.by))).reverse();
  }

  postsBy(id: number): Chirp[] {
    return this.feed().filter((c) => c.by === id);
  }

  feudOf(id: number): Person | undefined {
    const today = toCalendar(this.sim.state.clock.totalMinutes).day;
    const beef = this.state.beefs.find((b) => b.untilDay >= today && (b.a === id || b.b === id));
    return beef && this.person(beef.a === id ? beef.b : beef.a);
  }

  /** BeatHub's top producers for the last week, with you in it. */
  producerRanks(): ProducerRank[] {
    const rows: Omit<ProducerRank, 'rank'>[] = this.state.people
      .filter((p) => p.active && p.role === 'producer')
      .map((person) => ({ person, sales: person.weekSales }));
    rows.push({ person: null, sales: this.sim.beathub.totals(7).sales });
    return rows.sort((a, b) => b.sales - a.sales || (a.person?.id ?? 1e9) - (b.person?.id ?? 1e9)).map((r, i) => ({ rank: i + 1, ...r }));
  }

  /** How crowded a genre is with rival producers: under 1 means tougher to sell in. */
  crowding(genre: GenreId): number {
    const { min, max, slope } = INDUSTRY.crowding;
    const rivals = this.state.people.filter((p) => p.active && p.role === 'producer');
    const total = rivals.reduce((t, p) => t + p.weekSales, 0);
    if (total === 0) return 1;
    const share = rivals.reduce((t, p) => t + (p.genre === genre ? p.weekSales : 0), 0) / total;
    return Math.max(min, Math.min(max, 1 + slope * (1 - 4 * share)));
  }

  // ---------- Buyers on your store ----------

  /** An artist who would lease (or, for exclusives, fully buy) a beat in this genre from you. */
  buyer(genre: GenreId, exclusive: boolean): Person {
    const [lo, hi] = exclusive ? [22, 68] : [0, 52];
    const all = this.artists();
    const pool = all.filter((p) => p.genre === genre && p.fame >= lo && p.fame <= hi);
    const list = pool.length > 0 ? pool : all.filter((p) => p.genre === genre).slice(-10);
    // People who like you come back for more.
    const friends = this.sim.relations.friends(genre).filter((p) => p.fame >= lo && p.fame <= hi);
    if (friends.length > 0 && nextFloat(this.state.rng) < Math.min(0.3, 0.07 * friends.length)) return friends[Math.floor(nextFloat(this.state.rng) * friends.length)]!;
    return list[Math.floor(nextFloat(this.state.rng) * list.length)] ?? all[all.length - 1]!;
  }

  /** Now and then a buyer tells their followers about you. */
  boughtFrom(person: Person): void {
    if (nextFloat(this.state.rng) > 0.2) return;
    say(this.state, person, 'boughtBeat', this.sim.state.clock.totalMinutes, { you: this.sim.state.player.alias });
    sortChirps(this.state);
  }

  /** Artists who have bought from you, by number of beats. */
  purchases(id: number): number {
    return this.sim.state.beathub.sales.filter((s) => s.buyerId === id).length;
  }
}
