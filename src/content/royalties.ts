import { dollars } from '../sim/core/money';
import type { LeaseTier } from './beathub';

/**
 * Songs artists make with your beats: who releases, what streams pay, your
 * share by deal, and what happens when a lease runs out of streams.
 * See docs/GAME_DESIGN.md §5 and §6.
 */

/** Streaming platforms. `perStream` is in cents; `size` is plays per Streamly stream. */
export const PLATFORMS = {
  streamly: { perStream: 0.4, size: 1 },
  pearMusic: { perStream: 0.8, size: 0.3 },
  video: { perStream: 0.1, size: 0.5 },
  /** Bigger for unknown artists: see `mixFor`. */
  cloudSound: { perStream: 0.3, size: 0.6 },
} as const;
export type PlatformId = keyof typeof PLATFORMS;
export const PLATFORM_IDS = Object.keys(PLATFORMS) as PlatformId[];

export type PlatformMix = Record<PlatformId, number>;

/** How a song's audience spreads over the platforms. `roll` returns floats in [0, 1). */
export function mixFor(fame: number, roll: () => number): PlatformMix {
  const vary = () => 0.75 + roll() * 0.5;
  const round = (v: number) => Math.round(v * 100) / 100;
  const underground = Math.max(0.08, 1 - fame / 70);
  return {
    streamly: 1,
    pearMusic: round(PLATFORMS.pearMusic.size * vary()),
    video: round(PLATFORMS.video.size * vary()),
    cloudSound: round(PLATFORMS.cloudSound.size * underground * vary()),
  };
}

/** 'collab': a song you made together in a session. */
export type SongTier = LeaseTier | 'exclusive' | 'collab';

/** Streams each license covers, over all platforms. Null: no limit. */
export const STREAM_LIMITS: Record<SongTier, number | null> = {
  mp3: 50_000, wav: 250_000, trackout: 500_000, unlimited: null, exclusive: null, collab: null,
};

/** Your share of everything a leased song earns. */
export const LEASE_ROYALTY = 0.02;

/** The three ways to sell an exclusive. `cash` multiplies the offer. */
export const DEALS = {
  cash: { name: 'More cash', cash: 1.25, royalty: 0.02 },
  balanced: { name: 'Balanced', cash: 1, royalty: 0.05 },
  royalty: { name: 'Big royalty', cash: 0.5, royalty: 0.1 },
} as const;
export type DealId = keyof typeof DEALS;
export const DEAL_IDS = Object.keys(DEALS) as DealId[];

export const SONGS = {
  /** Chance that a buyer finishes a song with the beat: the more they paid, the more serious. */
  releaseChance: { mp3: 0.18, wav: 0.28, trackout: 0.45, unlimited: 0.6, exclusive: 0.95, collab: 1 } as Record<SongTier, number>,
  /** Artists with a following follow through more often. */
  seriousness: (fame: number) => 0.6 + fame / 35,
  /** Days from buying the beat until the song is ready (it drops that Friday). */
  readyDays: [4, 24] as [number, number],
  /** Plans for a song are dropped after this long. */
  shelvedDays: 120,
  /** A song keeps earning for this long. */
  earnDays: 365,
  /** Oldest finished songs are forgotten beyond this many. */
  keep: 400,
} as const;

/** What happens when a lease runs out of streams. */
export const OVER_LIMIT = {
  /** Days you have to answer before the song comes down, and when you're reminded. */
  days: 5,
  remindDays: 1,
  /** The bigger license has to cover at least this many times the streams so far. */
  headroom: 2,
  /** Offer for the exclusive: this share of what the song should earn over the next months, but never less than `floor` times what a stranger would offer (they already have a lease). */
  share: 0.15,
  floor: 0.7,
  horizonDays: 120,
  max: dollars(25_000),
} as const;

/** BeeMI, the royalty society you join. */
export const SOCIETY = {
  joinFee: dollars(75),
  /** Royalties from one month are paid on the 1st, this many months later (so 1-2 months after the stream). */
  payAfterMonths: 2,
} as const;

/** Store reputation from credits: 100,000 streams on songs you produced is worth about 6%, 10 million about 19%. */
export const creditReputation = (streams: number) => Math.min(1.25, 1 + Math.log10(1 + streams / 10_000) / 16);

/** Buyers want the beat behind a song they keep hearing: interest from that song's last seven days. */
export const songBuzz = (weekStreams: number) => 1 + 0.35 * Math.log10(1 + weekStreams / 5000);
