import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/sim/Simulation';
import { createNewGameState, DEFAULT_SETUP, STATE_VERSION } from '../src/sim/core/state';
import { createRng } from '../src/sim/core/rng';
import { MINUTES_PER_DAY, START_MINUTE, toCalendar } from '../src/sim/core/time';
import { GENRES, type GenreId } from '../src/content/music';
import { CHIRPS, INDUSTRY, LANDMARKS, NEWS, stageOf } from '../src/content/industry';
import {
  chartShares, createIndustry, dailyStreams, isArtist, short, stepDay, type IndustryState,
} from '../src/sim/industry';
import { advanceTrends, initialTrends, popularityOf, pullTrends } from '../src/sim/trends';
import { migrate } from '../src/save/migrations';

const EVEN = { trap: 1, drill: 1, rnb: 1, pop: 1 };
const newSim = (seed = 5) => new Simulation(createNewGameState(seed, DEFAULT_SETUP));

describe('a new world', () => {
  const s = createIndustry(9, START_MINUTE, EVEN);

  it('has about 120 people, the whole fixed cast, and unique names', () => {
    expect(s.people).toHaveLength(LANDMARKS.length + INDUSTRY.artists + INDUSTRY.producers);
    expect(new Set(s.people.map((p) => p.name)).size).toBe(s.people.length);
    for (const l of LANDMARKS) expect(s.people.find((p) => p.name === l.name)?.landmark).toBe(true);
    for (const g of Object.keys(GENRES)) expect(s.people.filter((p) => p.genre === g && isArtist(p)).length).toBeGreaterThan(5);
  });

  it('already has a full Top 50 with movement, in order', () => {
    expect(s.chart).toHaveLength(INDUSTRY.chartSize);
    expect(s.chart.some((e) => e.last !== null)).toBe(true);
    for (let i = 1; i < s.chart.length; i++) expect(s.chart[i]!.streams).toBeLessThanOrEqual(s.chart[i - 1]!.streams);
  });

  it('is the same for the same seed and different for another', () => {
    expect(createIndustry(9, START_MINUTE, EVEN)).toEqual(s);
    expect(createIndustry(10, START_MINUTE, EVEN).people.map((p) => p.name)).not.toEqual(s.people.map((p) => p.name));
  });
});

describe('songs', () => {
  it('come out on Fridays, climb, then fade', () => {
    const s = createIndustry(3, START_MINUTE, EVEN);
    for (const song of s.songs) expect(toCalendar((song.day - 1) * MINUTES_PER_DAY).weekday).toBe('Fri');
    const song = { ...s.songs[0]!, day: 10, viralDay: null };
    expect(dailyStreams(song, 9)).toBe(0);
    expect(dailyStreams(song, 20)).toBeGreaterThan(dailyStreams(song, 10));
    expect(dailyStreams(song, 90)).toBeLessThan(dailyStreams(song, 20) / 4);
  });

  it('can blow up weeks later', () => {
    const s = createIndustry(3, START_MINUTE, EVEN);
    const song = { ...s.songs[0]!, day: 10, peak: 1000, viralDay: 30, viralPeak: 50_000 };
    expect(dailyStreams(song, 50)).toBeGreaterThan(20 * dailyStreams(song, 39));
  });
});

/** Runs the industry with moving trends, checking it every week. */
function run(seed: number, years: number, weekly: (s: IndustryState, day: number) => void = () => {}): IndustryState {
  const rng = createRng(seed);
  const trends = initialTrends(rng);
  const s = createIndustry(seed, START_MINUTE, popularityOf(trends));
  for (let day = 2; day <= 365 * years; day++) {
    const monday = day % 7 === 1;
    if (monday) advanceTrends(trends, rng);
    stepDay(s, day, popularityOf(trends));
    if (monday) {
      pullTrends(trends, chartShares(s), INDUSTRY.chartTrendPull);
      weekly(s, day);
    }
  }
  return s;
}

describe('four years without you', () => {
  it('stays the same size, turns over, and keeps every reference valid', { timeout: 30_000 }, () => {
    for (const seed of [1, 2, 3]) {
      const first = new Set(createIndustry(seed, START_MINUTE, EVEN).people.map((p) => p.id));
      const numberOnes: number[] = [];
      const s = run(seed, 4, (w) => {
        numberOnes.push(w.chart[0]!.songId);
        const people = new Set(w.people.map((p) => p.id));
        const songs = new Set(w.songs.map((x) => x.id));
        const lost = w.songs.flatMap((x) => [x.artistId, x.producerId, ...(x.featId ? [x.featId] : [])]).filter((p) => !people.has(p));
        expect(lost).toEqual([]);
        expect(w.chart.filter((e) => !songs.has(e.songId))).toEqual([]);
      });
      const active = s.people.filter((p) => p.active);
      expect(active).toHaveLength(LANDMARKS.length + INDUSTRY.artists + INDUSTRY.producers);
      for (const l of LANDMARKS) expect(active.some((p) => p.name === l.name)).toBe(true);
      for (const p of active) {
        expect(p.fame).toBeGreaterThan(0);
        expect(p.fame).toBeLessThanOrEqual(98);
      }
      // New faces, some stars but not everybody, and number ones that change hands without changing weekly.
      expect(active.filter((p) => !first.has(p.id)).length).toBeGreaterThan(15);
      const stars = active.filter((p) => isArtist(p) && p.stage === 'star').length;
      expect(stars).toBeGreaterThanOrEqual(3);
      expect(stars).toBeLessThanOrEqual(18);
      const reign = numberOnes.length / new Set(numberOnes).size;
      expect(reign).toBeGreaterThan(1.3);
      expect(reign).toBeLessThan(5);
      expect(JSON.stringify(s).length).toBeLessThan(220_000);
    }
  });

  it('fills Chirp without leaving a blank in any post', () => {
    const texts: string[] = [];
    let last = 0;
    run(4, 1, (s) => { for (const c of s.chirps) if (c.id > last) { texts.push(c.text); last = c.id; } });
    expect(texts.length / 365).toBeGreaterThan(4);
    for (const t of texts) expect(t).not.toMatch(/[{}]|undefined|NaN/);
  });
});

it('every written line only uses placeholders the game fills in', () => {
  const known = ['song', 'other', 'label', 'genre', 'me', 'you', 'artist', 'listeners'];
  const lines = [...Object.values(CHIRPS).flatMap((l) => Object.values(l).flat()), ...Object.values(NEWS).flat()];
  for (const line of lines) for (const [, k] of line.matchAll(/\{(\w+)\}/g)) expect(known).toContain(k);
});

it('career stages follow the numbers', () => {
  expect(stageOf({ fame: 10, peakFame: 10, label: null })).toBe('unknown');
  expect(stageOf({ fame: 50, peakFame: 55, label: null })).toBe('buzzing');
  expect(stageOf({ fame: 50, peakFame: 55, label: 'lowtide' })).toBe('signed');
  expect(stageOf({ fame: 50, peakFame: 70, label: 'lowtide' })).toBe('fading');
  expect(stageOf({ fame: 80, peakFame: 99, label: null })).toBe('star');
  expect([short(950), short(48_200), short(1_250_000), short(999_600)]).toEqual(['950', '48.2K', '1.3M', '1M']);
});

describe('in the game', () => {
  it('moves on by itself: a new chart every Monday and new songs on Friday', () => {
    const sim = newSim();
    const chartDay = sim.state.industry.chartDay;
    const songs = sim.state.industry.nextSongId;
    sim.dispatch('debugSkipMinutes', { minutes: 7 * MINUTES_PER_DAY });
    expect(sim.state.industry.chartDay).toBe(chartDay + 7);
    expect(sim.state.industry.nextSongId).toBeGreaterThan(songs);
    expect(sim.industry.newReleases().length).toBeGreaterThan(0);
  });

  it('never shows posts from the future, and the Following feed only has who you follow', () => {
    const sim = newSim();
    sim.dispatch('debugSkipMinutes', { minutes: 3 * MINUTES_PER_DAY });
    const now = sim.state.clock.totalMinutes;
    expect(sim.industry.feed().length).toBeGreaterThan(5);
    for (const c of sim.industry.feed()) expect(c.minute).toBeLessThanOrEqual(now);
    expect(sim.industry.feed(true)).toEqual([]);
    const id = sim.industry.feed().find((c) => c.by > 0)!.by;
    expect(sim.dispatch('followPerson', { personId: id, follow: true }).ok).toBe(true);
    expect(sim.industry.feed(true).every((c) => c.by === id)).toBe(true);
    expect(sim.industry.feed(true).length).toBeGreaterThan(0);
    sim.dispatch('followPerson', { personId: id, follow: false });
    expect(sim.state.industry.following).toEqual([]);
    expect(sim.dispatch('followPerson', { personId: 99999, follow: true }).ok).toBe(false);
  });

  it('your BeatHub buyers are real artists from the right genre', () => {
    const sim = newSim();
    for (const g of Object.keys(GENRES) as GenreId[]) {
      const buyer = sim.industry.buyer(g, false);
      expect(buyer.genre).toBe(g);
      expect(isArtist(buyer)).toBe(true);
      expect(buyer.stage).not.toBe('star');
    }
  });

  it('ranks you against rival producers and keeps crowding close to neutral', () => {
    const sim = newSim();
    const ranks = sim.industry.producerRanks();
    expect(ranks.filter((r) => r.person === null)).toHaveLength(1);
    expect(ranks.map((r) => r.rank)).toEqual(ranks.map((_, i) => i + 1));
    for (const g of Object.keys(GENRES) as GenreId[]) {
      expect(sim.industry.crowding(g)).toBeGreaterThanOrEqual(0.9);
      expect(sim.industry.crowding(g)).toBeLessThanOrEqual(1.1);
    }
  });

  it('type-beat tags are the biggest artists of each genre', () => {
    const sim = newSim();
    const tags = sim.social.tags();
    expect(tags).toHaveLength(12);
    expect(tags.some((t) => t.name === 'Lil Vexx')).toBe(true);
    for (const t of tags) expect(t.heat).toBeGreaterThan(0.3);
  });
});

it('saves from v1-beta.9 get an industry that starts on their current day', () => {
  const state = createNewGameState(1, DEFAULT_SETUP) as unknown as Record<string, unknown>;
  const v9: Record<string, unknown> = { ...state, version: 9, clock: { totalMinutes: START_MINUTE + 40 * MINUTES_PER_DAY, speed: 1, paused: false } };
  delete v9.industry;
  const m = migrate(structuredClone(v9));
  expect(m.version).toBe(STATE_VERSION);
  expect(m.industry.people.length).toBeGreaterThan(100);
  expect(Math.max(...m.industry.songs.map((x) => x.day))).toBeGreaterThan(30);
  const sim = new Simulation(m);
  sim.dispatch('debugSkipMinutes', { minutes: 2 * MINUTES_PER_DAY });
  expect(sim.industry.feed().length).toBeGreaterThan(0);
});
