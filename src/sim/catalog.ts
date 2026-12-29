import { mixFor, PLATFORM_IDS, PLATFORMS, SONGS, STREAM_LIMITS, type PlatformMix, type SongTier } from '../content/royalties';
import type { Cents } from './core/money';
import { nextFloat, nextInt, type RngState } from './core/rng';
import { dailyStreams, personById, type IndustryState, type Song } from './industry';

/** A beat someone bought and the song they made with it. */
export interface Placement {
  id: number;
  beatId: number;
  artistId: number;
  /** Kept here too, so old songs still have a name after an artist is gone. */
  artist: string;
  /** Working on it, out, or taken down. */
  status: 'planned' | 'out' | 'down';
  /** The license they use the beat under, and your share of what the song earns. */
  tier: SongTier;
  royalty: number;
  /** Day they bought the beat. */
  boughtDay: number;
  /** Set when it comes out. */
  songId: number | null;
  title: string;
  day: number;
  mix: PlatformMix;
  /** All platforms together, and the last seven days (oldest first). */
  streams: number;
  recent: number[];
  /** What the song made on Streamly so far, to work out each day's gain. */
  counted: number;
  /** What the whole song made, and your royalties from it (fractional cents). */
  made: number;
  earned: number;
  bestRank: number | null;
  /** The lease ran out: answer before this minute. */
  overLimit: { until: number; reminded: boolean; tier: SongTier } | null;
  /** 'missing': they left your name off, so BeeMI can't pay you. */
  credit: 'ok' | 'missing';
  /** Royalties waiting for the credit to be fixed (fractional cents). */
  held: number;
  /** They won't talk about it any more. */
  refused: boolean;
  /** Minute your claim at BeeMI goes through. */
  claimAt: number | null;
}

export interface Statement {
  /** Month the streams happened: year × 12 + month index. */
  month: number;
  amount: Cents;
  paidAt: number;
}

export interface CatalogState {
  joinedAt: number | null;
  placements: Placement[];
  nextPlacementId: number;
  /** Royalties not paid out yet, by month (fractional cents). */
  accrued: { month: number; amount: number }[];
  /** Newest last. */
  statements: Statement[];
  paidTotal: Cents;
  /** Royalties nobody collected because you hadn't joined (fractional cents). */
  missed: number;
  /** Streams on every song you produced, including forgotten ones. */
  totalStreams: number;
  /** Songs that came out since you last looked. */
  unseen: number;
}

export function emptyCatalog(): CatalogState {
  return {
    joinedAt: null, placements: [], nextPlacementId: 1, accrued: [], statements: [], paidTotal: 0, missed: 0, totalStreams: 0, unseen: 0,
  };
}

/** A sale may turn into a song. Uses the industry's dice, so it never changes the player's own luck. */
export function planSong(
  c: CatalogState, industry: IndustryState, sale: { beatId: number; artistId: number; tier: SongTier; royalty: number }, day: number, forget = 0,
): Placement | null {
  const artist = personById(industry, sale.artistId);
  if (!artist?.active) return null;
  // Someone who buys the same beat again just gets better terms.
  const same = c.placements.find((p) => p.beatId === sale.beatId && p.artistId === sale.artistId && p.status !== 'down' && p.tier !== 'collab');
  if (same) {
    if (betterThan(sale.tier, same.tier)) relicense(same, sale.tier, sale.royalty);
    return same;
  }
  const rng: RngState = industry.rng;
  // Your very first buyer always follows through.
  if (c.placements.length > 0 && nextFloat(rng) >= SONGS.releaseChance[sale.tier] * SONGS.seriousness(artist.fame)) return null;
  const placement: Placement = {
    id: c.nextPlacementId++, beatId: sale.beatId, artistId: artist.id, artist: artist.name, status: 'planned', tier: sale.tier, royalty: sale.royalty,
    boughtDay: day, songId: null, title: '', day: 0, mix: mixFor(artist.fame, () => nextFloat(rng)),
    streams: 0, recent: [], counted: 0, made: 0, earned: 0, bestRank: null, overLimit: null,
    credit: c.placements.length > 0 && sale.tier !== 'exclusive' && forget > 0 && nextFloat(rng) < forget ? 'missing' : 'ok',
    held: 0, refused: false, claimAt: null,
  };
  c.placements.push(placement);
  artist.nextRelease = Math.min(artist.nextRelease, day + nextInt(rng, ...SONGS.readyDays));
  return placement;
}

const ORDER: SongTier[] = ['mp3', 'wav', 'trackout', 'unlimited', 'exclusive', 'collab'];
export const betterThan = (a: SongTier, b: SongTier) => ORDER.indexOf(a) > ORDER.indexOf(b);

export function relicense(p: Placement, tier: SongTier, royalty: number): void {
  p.tier = tier;
  p.royalty = royalty;
  p.overLimit = null;
}

export const limitOf = (p: Placement) => STREAM_LIMITS[p.tier];
/** A song you made in a session goes straight into the catalog when it comes out. */
export function addCollab(c: CatalogState, industry: IndustryState, collab: { beatId: number; artistId: number; artist: string; share: number; madeDay: number }): Placement {
  const fame = personById(industry, collab.artistId)?.fame ?? 20;
  const p: Placement = {
    id: c.nextPlacementId++, beatId: collab.beatId, artistId: collab.artistId, artist: collab.artist, status: 'planned', tier: 'collab', royalty: collab.share,
    boughtDay: collab.madeDay, songId: null, title: '', day: 0, mix: mixFor(fame, () => nextFloat(industry.rng)),
    streams: 0, recent: [], counted: 0, made: 0, earned: 0, bestRank: null, overLimit: null, credit: 'ok', held: 0, refused: false, claimAt: null,
  };
  c.placements.push(p);
  return p;
}

export const weekOf = (p: Placement) => p.recent.reduce((a, b) => a + b, 0);

/** Plays on all platforms for every Streamly stream, on average. */
export const mixTotal = (fame: number) => Object.values(mixFor(fame, () => 0.5)).reduce((a, b) => a + b, 0);

/** Splits Streamly streams over all platforms; `made` is what they paid, in fractional cents. */
export function spread(mix: PlatformMix, streams: number): { plays: PlatformMix; total: number; made: number } {
  const plays = {} as PlatformMix;
  let total = 0;
  let made = 0;
  for (const id of PLATFORM_IDS) {
    plays[id] = Math.round(streams * mix[id]);
    total += plays[id];
    made += plays[id] * PLATFORMS[id].perStream;
  }
  return { plays, total, made };
}

/** What a song should earn over the coming days (fractional cents), going by how it's doing now. */
export function outlook(song: Song, mix: PlatformMix, fromDay: number, days: number): number {
  let streams = 0;
  // A viral moment that hasn't happened yet is nobody's to know.
  const known = song.viralDay !== null && fromDay - song.day < song.viralDay ? { ...song, viralDay: null } : song;
  for (let d = fromDay; d < fromDay + days; d++) streams += dailyStreams(known, d);
  return spread(mix, streams).made;
}
