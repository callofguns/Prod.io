import { dollars } from '../sim/core/money';
import type { Trait } from './industry';

/**
 * How people in the industry feel about you: what moves it, what it opens up,
 * and how beef works. The words people say are in `dms.ts`.
 * See docs/GAME_DESIGN.md §7.2.
 */

/** Five ways to say something. What works depends on who you're talking to. */
export const TONES = ['real', 'hype', 'funny', 'direct', 'chill'] as const;
export type Tone = (typeof TONES)[number];

/** -2 (hates it) to 2 (loves it). */
export const TASTE: Record<Trait, Record<Tone, number>> = {
  humble: { real: 2, hype: -1, funny: 1, direct: 0, chill: 1 },
  flashy: { real: -1, hype: 2, funny: 0, direct: 1, chill: -2 },
  hothead: { real: 0, hype: 1, funny: -2, direct: 2, chill: -1 },
  joker: { real: 0, hype: 0, funny: 2, direct: -2, chill: 1 },
  workaholic: { real: 1, hype: -1, funny: -2, direct: 2, chill: 0 },
  mysterious: { real: 0, hype: -2, funny: -1, direct: 1, chill: 2 },
};

export type Level = 'beef' | 'cold' | 'stranger' | 'warm' | 'friend' | 'close';
export const LEVEL_NAMES: Record<Level, string> = { beef: 'Beef', cold: 'Cold', stranger: 'Stranger', warm: 'Warm', friend: 'Friend', close: 'Close' };

export const BOND = {
  /** Where everyone starts, and how much each beat they bought from you adds (up to `boughtMax`). */
  start: 20,
  perPurchase: 4,
  boughtMax: 12,
  /** Lowest bond of each level. */
  warm: 35,
  friend: 60,
  close: 80,
  cold: 15,
  /** What a line does, from hated (-2) to loved (2). */
  talk: [-5, -2, 1, 3, 5] as const,
  /** Gains shrink as you get closer: Warm takes days, Friend takes weeks. */
  talkGain: (bond: number) => 1.2 - bond / 55,
  /** After this many quiet days a friendship cools a little every week, down to `fadeTo`. */
  fadeAfterDays: 21,
  fadePerWeek: 1,
  fadeTo: 35,
  /** Reasons other than talking. */
  ignored: -4,
  youNoShow: -14,
  cancel: -3,
  lateCancel: -8,
  introTo: 34,
  meet: 8,
  gift: 6,
  shoutOut: 4,
  freeBeat: 9,
  songOut: 3,
  songCharts: 5,
  slowRelease: -5,
  claim: -14,
} as const;

export const DM = {
  /** Chance that a stranger of your own standing answers, and how it falls with every point of fame above you. */
  replyBase: 0.76,
  perFame: 1 / 40,
  /** Extra chance if they bought from you, met you in person, or were introduced. */
  bought: 0.25,
  met: 0.4,
  perTaste: 0.07,
  floor: 0.02,
  /** Artists this many points above your own name don't make songs with you yet, unless you're close. */
  workReach: 25,
  /** Minutes until they answer. Big names take longer. */
  delay: [4, 35] as [number, number],
  bigNameDelay: [40, 240] as [number, number],
  /** Days you have to wait after being left on read. */
  coolDown: 3,
  /** Hours between small talk with the same person. */
  talkEvery: 20,
  giftEveryDays: 21,
  shoutOutEveryDays: 14,
  introEveryDays: 21,
  adviceEveryDays: 6,
  /** Days they wait for your answer. */
  answerDays: 3,
  /** People texting you first: average per day, and the most open questions at once. */
  inboundPerDay: 0.3,
  /** Notes about a beat they just bought: average per week, however well the store does. */
  boughtPerWeek: 1.2,
  maxOpen: 3,
  keepLines: 40,
  gift: dollars(45),
  halfPrice: dollars(15),
  adviceXp: 1.6,
} as const;

/** How big a name you are, on the same 0-100 scale as an artist's fame. */
export const standing = (v: { audience: number; streams: number; leases: number; bestRank: number | null; opinion: number }) =>
  Math.min(90, 4 + 9 * Math.log10(1 + v.audience / 100) + 11 * Math.log10(1 + v.streams / 10_000) + 4 * Math.log10(1 + v.leases)
    + (v.bestRank === null ? 0 : 4 + (50 - v.bestRank) / 8) + v.opinion / 10);

// ---------- Missing credits ----------

export const CREDITS = {
  /** Chance that an artist "forgets" to credit you on a lease. Exclusives and your own sessions are always credited. */
  forget: { humble: 0.03, workaholic: 0.04, joker: 0.1, mysterious: 0.12, hothead: 0.17, flashy: 0.2 } as Record<Trait, number>,
  /** Asking in a DM. */
  askBase: 0.5,
  /** A claim at BeeMI always works, but it takes a while and nobody likes getting one. */
  claimFee: dollars(40),
  claimDays: [7, 12] as [number, number],
  claimBeef: { hothead: 0.45, flashy: 0.3, joker: 0.15, mysterious: 0.05, workaholic: 0.05, humble: 0 } as Record<Trait, number>,
  /** Calling them out in public usually gets it fixed on the spot. */
  callOutFixes: 0.8,
} as const;

// ---------- Beef ----------

export const BEEF = {
  /** Chance a cold, provoked artist takes it to Chirp. */
  provoked: { hothead: 0.8, flashy: 0.5, joker: 0.5, mysterious: 0.15, workaholic: 0.1, humble: 0.03 } as Record<Trait, number>,
  /** Days you have to answer a post before it counts as staying quiet. */
  answerDays: 2,
  /** Hours until they post again. */
  replyHours: [3, 14] as [number, number],
  maxRounds: 3,
  /** Days before people take another call-out from you seriously. */
  startEveryDays: 21,
  /** What the crowd thinks of you: -50 to 50. Fades every day, and moves store traffic by up to a fifth. */
  opinion: { limit: 50, fade: 0.95, store: 1 / 250 },
  win: 9,
  lose: -10,
  quiet: -2,
  ignored: -5,
  /** New InstaSnap followers from one round against someone this famous. */
  attention: (fame: number) => 9 * Math.pow(10, fame / 42),
  bondCap: 8,
  settled: 24,
} as const;
export const opinionFactor = (opinion: number) => 1 + opinion * BEEF.opinion.store;
