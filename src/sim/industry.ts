import { GENRES, type GenreId } from '../content/music';
import {
  CHIRPS, INDUSTRY, LABELS, LANDMARKS, NEWS, OUTLETS, PRODUCER_FIRST, PRODUCER_LAST, RAPPER_NAMES, RAPPER_PREFIXES,
  SINGER_FIRST, SINGER_LAST, TRAITS, labelById, songTitle, stageOf, type Role, type Stage, type Trait,
} from '../content/industry';
import { SONGS } from '../content/royalties';
import { YOUR_LABEL } from '../content/label';
import { createRng, nextFloat, nextInt, pick, type RngState } from './core/rng';
import { MINUTES_PER_DAY, MINUTES_PER_HOUR, toCalendar } from './core/time';

/** An artist or producer. Everyone runs on the same career rules, the fixed cast included. */
export interface Person {
  id: number;
  name: string;
  role: Role;
  genre: GenreId;
  trait: Trait;
  /** Part of the hand-written cast: has a bio and never retires. */
  landmark: boolean;
  /** 0-100, a log scale of monthly listeners. */
  fame: number;
  peakFame: number;
  talent: number;
  stage: Stage;
  label: string | null;
  contractUntil: number | null;
  /** Career length so far and how long it stays strong, in weeks. */
  careerWeeks: number;
  primeWeeks: number;
  /** Day the next song is ready (it drops that Friday). Artists only. */
  nextRelease: number;
  lastRelease: number;
  /** Fame at the end of each of the last weeks, oldest first. */
  history: number[];
  /** Producers: leases sold on BeatHub last week. */
  weekSales: number;
  active: boolean;
}

export interface Song {
  id: number;
  title: string;
  genre: GenreId;
  artistId: number;
  featId: number | null;
  producerId: number;
  /** Game day it came out (can be before day 1). */
  day: number;
  quality: number;
  /** Streams on its best day. */
  peak: number;
  /** Days it takes to fade by about two thirds after peaking. */
  fade: number;
  viralDay: number | null;
  viralPeak: number;
  streams: number;
  weekStreams: number;
  bestRank: number | null;
  chartWeeks: number;
  /** Released by your label. */
  yours?: true;
}

export interface ChartEntry {
  songId: number;
  /** Last week's position, or null if it wasn't on the chart. */
  last: number | null;
  streams: number;
}

export interface Chirp {
  id: number;
  minute: number;
  /** A person id, or a negative outlet id. */
  by: number;
  text: string;
  likes: number;
}

export interface Beef {
  a: number;
  b: number;
  untilDay: number;
}

export interface IndustryState {
  /** Its own random stream, so the industry never disturbs the player's luck. */
  rng: RngState;
  people: Person[];
  nextPersonId: number;
  songs: Song[];
  nextSongId: number;
  chart: ChartEntry[];
  /** Day the current chart came out. */
  chartDay: number;
  /** Oldest first. Some are scheduled later today, so filter by minute. */
  chirps: Chirp[];
  nextChirpId: number;
  beefs: Beef[];
  following: number[];
  /** Your record label, once you have one: its artists carry `YOUR_LABEL`. */
  yourLabel: { name: string; prestige: number } | null;
}

/** The label behind an id, yours included. */
export function labelOf(s: IndustryState, id: string | null): { name: string; prestige: number } | undefined {
  return id === YOUR_LABEL ? s.yourLabel ?? undefined : labelById(id);
}

/** Producer id on songs made with the player's beats. */
export const PLAYER_ID = 0;

/** A beat of the player's that an artist is about to use. */
export interface YourBeat {
  /** The beat's score: what a producer's talent is worth in a song. */
  talent: number;
  genre: GenreId;
  you: string;
  /** False when they're about to leave your name off. */
  credited: boolean;
  /** Made in a session: the song already exists. */
  song?: MadeSong;
}

/** A finished song waiting for its release day. `push` is points of fame from the release plan. */
export interface MadeSong {
  title: string;
  quality: number;
  featId: number | null;
  push: number;
  genre?: GenreId;
}

/** Lets the player's beats into the release schedule. */
export interface YourSongs {
  beatFor: (artist: Person) => YourBeat | null;
  released: (song: Song) => void;
  /** People to remember even after they quit: you know them. */
  keep: () => number[];
}

export type Popularity = Record<GenreId, number>;

const GENRE_IDS = Object.keys(GENRES) as GenreId[];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const between = (rng: RngState, [lo, hi]: readonly [number, number]) => lo + nextFloat(rng) * (hi - lo);
/** Roughly normal, mean 0, standard deviation 1. */
const bell = (rng: RngState) => (nextFloat(rng) + nextFloat(rng) + nextFloat(rng) + nextFloat(rng) - 2) * 1.73;
const dayStart = (day: number) => (day - 1) * MINUTES_PER_DAY;

export const isArtist = (p: Person) => p.role !== 'producer';
export const personById = (s: IndustryState, id: number) => s.people.find((p) => p.id === id);
export const songById = (s: IndustryState, id: number) => s.songs.find((x) => x.id === id);

// ---------- People ----------

function freeName(s: IndustryState, role: Role): string {
  const { rng } = s;
  const taken = new Set(s.people.map((p) => p.name));
  for (let i = 0; i < 60; i++) {
    let name: string;
    if (role === 'rapper') {
      const base = pick(rng, RAPPER_NAMES);
      const prefix = base.includes(' ') ? '' : pick(rng, RAPPER_PREFIXES);
      name = prefix ? `${prefix} ${base}` : base;
    } else if (role === 'singer') name = `${pick(rng, SINGER_FIRST)} ${pick(rng, SINGER_LAST)}`;
    else name = `${pick(rng, PRODUCER_FIRST)} ${pick(rng, PRODUCER_LAST)}`;
    // Early tries also avoid near-twins ("Lil Dex" and "King Dex", "Jade Hart" and "Jade Sky").
    const key = (n: string) => (role === 'rapper' ? n.split(' ').at(-1)! : n.split(' ')[0]!);
    const alike = i < 40 && s.people.some((p) => p.active && p.role === role && key(p.name) === key(name));
    if (!alike && !taken.has(name) && !LANDMARKS.some((l) => l.name === name)) return name;
  }
  return `${pick(rng, SINGER_FIRST)} ${pick(rng, RAPPER_NAMES)} ${s.nextPersonId}`;
}

function rollGenre(rng: RngState): GenreId {
  let roll = nextFloat(rng);
  return GENRE_IDS.find((g) => (roll -= INDUSTRY.genreShare[g]) < 0) ?? 'trap';
}

/** Most people are average; a few are special. */
const rollTalent = (rng: RngState) => Math.round(clamp(20 + 68 * Math.pow(nextFloat(rng), 2.1) + bell(rng) * 4, 12, 97));

function addPerson(s: IndustryState, day: number, role: 'artist' | 'producer', newcomer: boolean): Person {
  const { rng } = s;
  const genre = rollGenre(rng);
  const kind: Role = role === 'producer' ? 'producer' : genre === 'trap' || genre === 'drill' ? 'rapper' : 'singer';
  const talent = rollTalent(rng);
  const primeWeeks = Math.round(between(rng, INDUSTRY.career.primeWeeks));
  const careerWeeks = newcomer ? 0 : nextInt(rng, 5, primeWeeks);
  const person: Person = {
    id: s.nextPersonId++, name: freeName(s, kind), role: kind, genre, trait: pick(rng, TRAITS), landmark: false,
    fame: 0, peakFame: 0, talent, stage: 'unknown', label: null, contractUntil: null,
    careerWeeks, primeWeeks, nextRelease: day + nextInt(rng, 1, 40), lastRelease: day, history: [], weekSales: 0, active: true,
  };
  person.fame = newcomer ? 4 + nextFloat(rng) * 12 : clamp(anchor(person) + bell(rng) * 5, 3, 92);
  person.peakFame = person.fame;
  person.stage = stageOf(person);
  s.people.push(person);
  return person;
}

/** Somebody nobody has heard of yet, with at least this much talent. */
export function discover(s: IndustryState, day: number, minTalent: number): Person {
  const p = addPerson(s, day, 'artist', true);
  // Mostly good, now and then special.
  p.talent = Math.max(p.talent, Math.round(clamp(minTalent + Math.abs(bell(s.rng)) * 7, 0, 92)));
  p.history = [p.fame];
  return p;
}

/** The fame someone's talent supports at this point in their career. */
function anchor(p: Person): number {
  const rise = Math.min(1, 0.35 + (0.65 * p.careerWeeks) / INDUSTRY.career.riseWeeks);
  const over = p.careerWeeks - p.primeWeeks;
  const decline = p.landmark || over <= 0 ? 1 : Math.max(0.25, 1 - over / 160);
  return (p.talent * 1.02 - 4) * rise * decline;
}

const currentBeefs = (s: IndustryState, id: number, day: number) => s.beefs.filter((b) => b.untilDay >= day && (b.a === id || b.b === id));

// ---------- Songs ----------

function chooseProducer(s: IndustryState, artist: Person): Person {
  const pool = s.people.filter((p) => p.active && p.role === 'producer');
  // Similar level, same genre preferred.
  const weights = pool.map((p) => (p.genre === artist.genre ? 4 : 1) * Math.exp(-Math.abs(p.fame - artist.fame) / 14));
  let roll = nextFloat(s.rng) * weights.reduce((a, b) => a + b, 0);
  return pool.find((_, i) => (roll -= weights[i]!) < 0) ?? pool[0]!;
}

/** How big a song should get, on the fame scale and before luck. */
export function appealOf(
  s: IndustryState, artist: Person, day: number, song: { genre: GenreId; quality: number; feat: Person | null; push: number }, popularity: Popularity,
): number {
  const cfg = INDUSTRY.song;
  const { feat } = song;
  return artist.fame + (song.quality - 60) * 0.22 + (popularity[song.genre] - 1) * cfg.trendPush
    + (labelOf(s, artist.label)?.prestige ?? 0) * cfg.labelPush + (feat ? Math.max(0, feat.fame - artist.fame) * 0.35 + 1 : 0)
    + (currentBeefs(s, artist.id, day).length > 0 ? cfg.beefPush : 0) + song.push;
}

export function release(s: IndustryState, artist: Person, day: number, popularity: Popularity, yours: YourBeat | null = null, made: MadeSong | undefined = yours?.song): Song {
  const { rng } = s;
  const cfg = INDUSTRY.song;
  const producer = yours ? { id: PLAYER_ID, talent: yours.talent } : chooseProducer(s, artist);
  const genre = yours?.genre ?? made?.genre ?? artist.genre;
  const partners = s.people.filter((p) => p.active && isArtist(p) && p.id !== artist.id && Math.abs(p.fame - artist.fame) < 22
    && !currentBeefs(s, artist.id, day).some((b) => b.a === p.id || b.b === p.id));
  const rolled = partners.length > 0 && nextFloat(rng) < cfg.featChance ? pick(rng, partners) : null;
  const feat = made ? (made.featId === null ? null : personById(s, made.featId) ?? null) : rolled;
  const quality = made?.quality ?? Math.round(clamp(0.6 * artist.talent + 0.3 * producer.talent + (feat ? 0.1 * feat.talent : 6) + bell(rng) * 8, 10, 99));
  const appeal = appealOf(s, artist, day, { genre, quality, feat, push: made?.push ?? 0 }, popularity) + bell(rng) * cfg.luck;
  const viral = nextFloat(rng) < cfg.viralChance;
  const song: Song = {
    id: s.nextSongId++, title: made?.title ?? songTitle(genre, () => nextFloat(rng)), genre,
    artistId: artist.id, featId: feat?.id ?? null, producerId: producer.id, day, quality,
    peak: INDUSTRY.listeners(clamp(appeal, 0, 100)) * INDUSTRY.peakShare,
    fade: 10 + quality * 0.3 + nextFloat(rng) * 12,
    viralDay: viral ? nextInt(rng, 5, 40) : null,
    viralPeak: viral ? INDUSTRY.listeners(clamp(appeal + between(rng, cfg.viralBoost), 0, 98)) * INDUSTRY.peakShare : 0,
    streams: 0, weekStreams: 0, bestRank: null, chartWeeks: 0,
  };
  s.songs.push(song);
  artist.lastRelease = day;
  artist.nextRelease = day + nextInt(rng, ...cfg.gap[artist.trait]);
  return song;
}

/** Streams on a given day of a song's life: a quick climb, a long fade, and maybe a viral second wind. */
export function dailyStreams(song: Song, day: number): number {
  const age = day - song.day;
  if (age < 0) return 0;
  const shape = (a: number) => (a < 10 ? 0.55 + 0.045 * a : Math.max(0.02, Math.exp(-(a - 10) / song.fade)));
  const viral = song.viralDay !== null && age >= song.viralDay ? song.viralPeak * shape(age - song.viralDay) : 0;
  return Math.max(song.peak * shape(age), viral);
}

/** The fame a song's current numbers are worth: inverse of `listeners`. */
const fameOfStreams = (daily: number) => (Math.log10(Math.max(1, daily / INDUSTRY.peakShare)) - 2) / 0.06;

// ---------- Chirp ----------

export const handleOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

function fill(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
}

/** Adds a post. The player posts as `PLAYER_ID`. */
export function addChirp(s: IndustryState, by: number, text: string, minute: number, fame: number): void {
  const likes = Math.round(INDUSTRY.listeners(fame) * (0.002 + nextFloat(s.rng) * 0.008) + nextFloat(s.rng) * 6);
  s.chirps.push({ id: s.nextChirpId++, minute, by, text, likes });
}

/** Picks a line in the poster's voice, avoiding anything posted recently. */
export function say(s: IndustryState, person: Person, kind: keyof typeof CHIRPS, minute: number, vars: Record<string, string> = {}): void {
  const lines = CHIRPS[kind];
  const own = lines[person.trait] ?? [];
  const all = [...own, ...own, ...lines.any]; // their own voice comes up more often
  const recent = new Set(s.chirps.slice(-70).map((c) => c.text));
  const full = { genre: GENRES[person.genre].name, me: person.name, ...vars };
  for (let i = 0; i < 10; i++) {
    const text = fill(pick(s.rng, all), full);
    if (recent.has(text) && kind !== 'release') continue;
    addChirp(s, person.id, text, minute, person.fame);
    return;
  }
}

export function report(s: IndustryState, kind: keyof typeof NEWS, minute: number, vars: Record<string, string>): void {
  addChirp(s, OUTLETS.news.id, fill(pick(s.rng, NEWS[kind]), vars), minute, 58);
}

const later = (s: IndustryState, day: number, fromHour: number, toHour: number) =>
  dayStart(day) + nextInt(s.rng, fromHour * 60, toHour * 60 - 1);

// ---------- Daily and weekly steps ----------

/**
 * One day of the industry. `day` is the day that is starting: streams are
 * counted for the day that just ended, then Friday's songs come out.
 * `careers` is off while a new world warms up its back catalogue.
 */
export function stepDay(s: IndustryState, day: number, popularity: Popularity, careers = true, yours?: YourSongs): void {
  const { rng } = s;
  for (const song of s.songs) {
    const n = Math.round(dailyStreams(song, day - 1) * (0.92 + nextFloat(rng) * 0.16));
    song.streams += n;
    song.weekStreams += n;
    if (careers && song.viralDay !== null && day - song.day === song.viralDay) {
      const artist = personById(s, song.artistId);
      if (artist && fameOfStreams(song.viralPeak) > 32) {
        say(s, artist, 'viral', later(s, day, 10, 20), { song: song.title });
        report(s, 'viral', later(s, day, 12, 22), { song: song.title, artist: artist.name });
      }
    }
  }
  const weekday = toCalendar(dayStart(day)).weekdayIndex;
  if (weekday === 1) stepWeek(s, day, popularity, careers, yours?.keep() ?? []);
  if (weekday === 5) {
    for (const p of s.people) {
      if (!p.active || !isArtist(p) || p.nextRelease > day || p.label === YOUR_LABEL) continue; // you plan those
      const beat = yours?.beatFor(p) ?? null;
      const song = release(s, p, day, popularity, beat);
      if (beat) yours!.released(song);
      if (beat?.credited) say(s, p, 'releaseYours', later(s, day, 8, 21), { song: song.title, you: beat.you });
      else if (beat || p.fame > 38 || p.landmark || s.following.includes(p.id)) say(s, p, 'release', later(s, day, 8, 21), { song: song.title });
    }
  }
  for (let hour = 8; hour < 24; hour++) if (nextFloat(rng) < INDUSTRY.chirpsPerHour) everydayChirp(s, dayStart(day) + hour * MINUTES_PER_HOUR + nextInt(rng, 0, 59), day);
  sortChirps(s);
  if (s.chirps.length > INDUSTRY.chirpLimit) s.chirps.splice(0, s.chirps.length - INDUSTRY.chirpLimit);
}

export const sortChirps = (s: IndustryState) => void s.chirps.sort((a, b) => a.minute - b.minute || a.id - b.id);

function everydayChirp(s: IndustryState, minute: number, day: number): void {
  const { rng } = s;
  // Your own beef is handled by the beef system.
  const beefs = s.beefs.filter((b) => b.untilDay >= day && b.b !== PLAYER_ID);
  if (beefs.length > 0 && nextFloat(rng) < 0.18) {
    const beef = pick(rng, beefs);
    const [from, to] = nextFloat(rng) < 0.5 ? [beef.a, beef.b] : [beef.b, beef.a];
    const p = personById(s, from);
    const other = personById(s, to);
    if (p && other) return say(s, p, nextFloat(rng) < 0.5 ? 'diss' : 'dissReply', minute, { other: other.name });
  }
  // Familiar names post more: weight by fame, the fixed cast and people you follow.
  const pool = s.people.filter((p) => p.active);
  const weight = (p: Person) => (p.fame / 40) * (p.landmark ? 2.2 : 1) * (s.following.includes(p.id) ? 4 : 1) + 0.1;
  let roll = nextFloat(rng) * pool.reduce((t, p) => t + weight(p), 0);
  const p = pool.find((x) => (roll -= weight(x)) < 0) ?? pool[0]!;
  say(s, p, p.role === 'producer' ? 'producerLife' : 'life', minute);
}

function stepWeek(s: IndustryState, day: number, popularity: Popularity, careers: boolean, keep: number[]): void {
  const { rng } = s;
  const byId = new Map(s.people.map((p) => [p.id, p]));

  // The Top 50, from last week's streams.
  const before = new Map(s.chart.map((e, i) => [e.songId, i + 1]));
  const ranked = [...s.songs].sort((a, b) => b.weekStreams - a.weekStreams || a.id - b.id).slice(0, INDUSTRY.chartSize);
  s.chart = ranked.map((song, i) => {
    song.chartWeeks += 1;
    song.bestRank = Math.min(song.bestRank ?? 999, i + 1);
    return { songId: song.id, last: before.get(song.id) ?? null, streams: song.weekStreams };
  });
  s.chartDay = day;
  const top = ranked[0];
  if (careers && top && before.get(top.id) !== 1) {
    const artist = byId.get(top.artistId);
    if (artist) {
      say(s, artist, 'numberOne', later(s, day, 9, 14), { song: top.title });
      report(s, 'numberOne', dayStart(day) + 9 * 60 + 5, { song: top.title, artist: artist.name });
    }
  }
  if (careers && ranked.length >= 3) {
    const line = ranked.slice(0, 3).map((x, i) => `${i + 1}. ${x.title} (${byId.get(x.artistId)?.name ?? 'Unknown'})`).join('  ');
    addChirp(s, OUTLETS.charts.id, `This week's Top 3: ${line}`, dayStart(day) + 9 * 60, 60);
  }

  // Producers sell beats, too.
  for (const p of s.people) if (p.active && p.role === 'producer') p.weekSales = Math.round(INDUSTRY.rivalSales(p.fame) * (0.6 + nextFloat(rng) * 0.8));

  if (careers) stepCareers(s, day, popularity);
  for (const p of s.people) {
    p.history.push(Math.round(p.fame * 10) / 10);
    if (p.history.length > INDUSTRY.historyWeeks) p.history.shift();
  }

  // Forget old songs that no longer chart, and people who are gone for good.
  const charting = new Set(s.chart.map((e) => e.songId));
  s.songs = s.songs.filter((x) => day - x.day <= (x.producerId === PLAYER_ID || x.yours ? SONGS.earnDays : INDUSTRY.song.keepDays) || charting.has(x.id));
  for (const x of s.songs) x.weekStreams = 0;
  const needed = new Set([...s.songs.flatMap((x) => [x.artistId, x.featId, x.producerId]), ...s.chirps.map((c) => c.by), ...s.following, ...keep]);
  s.people = s.people.filter((p) => p.active || needed.has(p.id));
}

function stepCareers(s: IndustryState, day: number, popularity: Popularity): void {
  const { rng } = s;
  const cfg = INDUSTRY.career;
  s.beefs = s.beefs.filter((b) => {
    if (b.untilDay >= day) return true;
    const a = personById(s, b.a);
    const other = personById(s, b.b);
    if (a && other && nextFloat(rng) < 0.6) say(s, a, 'peace', later(s, day, 10, 22), { other: other.name });
    return false;
  });

  // Best current song per person (producers count what they produced, a little less).
  const best = new Map<number, number>();
  const credit = (id: number | null, fame: number) => { if (id !== null) best.set(id, Math.max(best.get(id) ?? 0, fame)); };
  for (const song of s.songs) {
    if (day - song.day > 42 && song.viralDay === null) continue;
    const now = fameOfStreams(song.weekStreams / 7);
    credit(song.artistId, now);
    credit(song.featId, now - 6);
    credit(song.producerId, now - 7);
  }

  for (const p of s.people.filter((x) => x.active)) {
    p.careerWeeks += 1;
    const was = p.stage;
    const idle = isArtist(p) && day - p.lastRelease > 60 ? cfg.idle : 0;
    const results = best.get(p.id) ?? p.fame;
    const target = 0.38 * Math.max(results, p.fame - 6) + 0.62 * anchor(p);
    p.fame = clamp(p.fame + cfg.follow * (target - p.fame) + bell(rng) * 0.35 - idle, 1, 98);
    p.peakFame = Math.max(p.peakFame, p.fame);
    const vars = { artist: p.name, genre: GENRES[p.genre].name, listeners: short(INDUSTRY.listeners(p.fame)) };

    // Labels.
    if (isArtist(p) && p.label !== YOUR_LABEL) {
      if (p.label && p.contractUntil !== null && day >= p.contractUntil) {
        const label = labelById(p.label)!;
        if (p.fame >= 45 + label.prestige * 10) p.contractUntil = day + 7 * nextInt(rng, ...cfg.contractWeeks);
        else {
          p.label = null;
          p.contractUntil = null;
          report(s, 'dropped', later(s, day, 9, 18), { ...vars, label: label.name });
        }
      } else if (!p.label && p.fame >= cfg.signAt && nextFloat(rng) < cfg.signChance * (p.landmark ? 0.15 : 1)) {
        const open = LABELS.filter((l) => l.genres.includes(p.genre) && p.fame >= 34 + l.prestige * 26);
        const label = open.sort((a, b) => b.prestige - a.prestige)[0];
        if (label) {
          p.label = label.id;
          p.contractUntil = day + 7 * nextInt(rng, ...cfg.contractWeeks);
          report(s, 'signed', later(s, day, 9, 18), { ...vars, label: label.name });
          say(s, p, 'signed', later(s, day, 10, 22), { label: label.name });
        }
      }
    }

    p.stage = stageOf(p);
    if (p.stage !== was) {
      if (p.stage === 'star') report(s, 'star', later(s, day, 10, 20), vars);
      if (p.stage === 'fading') report(s, 'fading', later(s, day, 10, 20), vars);
      if (p.stage === 'rising' && was === 'unknown' && nextFloat(rng) < 0.35) report(s, 'debut', later(s, day, 10, 20), vars);
    }

    // Some careers end, and someone new shows up.
    if (!p.landmark && p.label !== YOUR_LABEL && p.careerWeeks > p.primeWeeks && p.fame < cfg.quitBelow && nextFloat(rng) < cfg.quitChance) {
      p.active = false;
      p.label = null;
      if (p.peakFame > 45) report(s, 'retired', later(s, day, 9, 18), vars);
      addPerson(s, day, isArtist(p) ? 'artist' : 'producer', true);
    }
  }

  // New beef: usually someone hot-headed, usually in the same genre.
  if (s.beefs.filter((b) => b.b !== PLAYER_ID).length < 2 && nextFloat(rng) < cfg.beefChance) {
    const known = s.people.filter((p) => p.active && isArtist(p) && p.fame > 36);
    const starters = known.filter((p) => p.trait === 'hothead' || p.trait === 'flashy' || p.trait === 'joker');
    const a = starters.length > 0 ? pick(rng, starters) : undefined;
    const rivals = known.filter((p) => a && p.id !== a.id && p.genre === a.genre && Math.abs(p.fame - a.fame) < 25);
    if (a && rivals.length > 0) {
      const b = pick(rng, rivals);
      s.beefs.push({ a: a.id, b: b.id, untilDay: day + 7 * nextInt(rng, ...cfg.beefWeeks) });
      say(s, a, 'diss', later(s, day, 9, 13), { other: b.name });
      say(s, b, 'dissReply', later(s, day, 14, 20), { other: a.name });
      report(s, 'beef', later(s, day, 20, 23), { artist: a.name, other: b.name });
    }
  }

  const hot = GENRE_IDS.reduce((x, g) => (popularity[g] > popularity[x] ? g : x), GENRE_IDS[0]!);
  if (popularity[hot] >= 1.25 && nextFloat(rng) < 0.5) report(s, 'trend', later(s, day, 9, 18), { genre: GENRES[hot].name });
}

/** Share of the Top 50's weight each genre holds (adds up to 1; higher positions count more). */
export function chartShares(s: IndustryState): Popularity {
  const out = Object.fromEntries(GENRE_IDS.map((g) => [g, 0])) as Popularity;
  let total = 0;
  s.chart.forEach((e, i) => {
    const song = songById(s, e.songId);
    if (!song) return;
    const w = 1 / Math.sqrt(i + 1);
    out[song.genre] += w;
    total += w;
  });
  if (total > 0) for (const g of GENRE_IDS) out[g] /= total;
  return out;
}

/** "1.2M", "48K", "950". */
export function short(n: number): string {
  const cut = (v: number, unit: string) => `${v >= 100 ? Math.round(v) : v.toFixed(1).replace('.0', '')}${unit}`;
  return n >= 999_500 ? cut(n / 1_000_000, 'M') : n >= 1000 ? cut(n / 1000, 'K') : String(Math.round(n));
}

/** Builds a world that already has a back catalogue and a chart on the first day. */
export function createIndustry(seed: number, minute: number, popularity: Popularity): IndustryState {
  const s: IndustryState = {
    rng: createRng(seed), people: [], nextPersonId: 1, songs: [], nextSongId: 1, chart: [], chartDay: 1,
    chirps: [], nextChirpId: 1, beefs: [], following: [], yourLabel: null,
  };
  const today = toCalendar(minute).day;
  const start = today - 7 * INDUSTRY.historyWeeks;
  for (const l of LANDMARKS) {
    const label = labelById(l.label);
    s.people.push({
      id: s.nextPersonId++, name: l.name, role: l.role, genre: l.genre, trait: l.trait, landmark: true,
      fame: l.fame, peakFame: l.fame, talent: l.talent, stage: stageOf({ fame: l.fame, peakFame: l.fame, label: l.label }),
      label: label?.id ?? null, contractUntil: label ? today + 7 * nextInt(s.rng, 20, 90) : null,
      careerWeeks: 80, primeWeeks: 9999, nextRelease: start + nextInt(s.rng, 0, 35), lastRelease: start, history: [], weekSales: 0, active: true,
    });
  }
  for (let i = 0; i < INDUSTRY.artists; i++) addPerson(s, start, 'artist', false);
  for (let i = 0; i < INDUSTRY.producers; i++) addPerson(s, start, 'producer', false);
  for (const p of s.people) {
    if (p.landmark || !isArtist(p) || p.fame < 44 || nextFloat(s.rng) > 0.65) continue;
    const label = LABELS.filter((l) => l.genres.includes(p.genre) && p.fame >= 34 + l.prestige * 26).sort((a, b) => b.prestige - a.prestige)[0];
    if (!label) continue;
    p.label = label.id;
    p.contractUntil = today + 7 * nextInt(s.rng, 5, 90);
    p.stage = stageOf(p);
  }
  for (let day = start; day <= today; day++) stepDay(s, day, popularity, false);
  return s;
}
