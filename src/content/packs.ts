import { dollars, type Cents } from '../sim/core/money';

/** Drum kits and sample packs you cut from your own beats and sell on BeatHub. See docs/GAME_DESIGN.md §4.4 and §5. */

export type PackKind = 'drums' | 'samples';

export const PACK_KINDS: Record<PackKind, { name: string; what: string }> = {
  drums: { name: 'Drum kit', what: 'Kicks, snares and hats from your beats' },
  samples: { name: 'Sample pack', what: 'Melodies and 808s from your beats' },
};

export const PACKS = {
  minBeats: 3,
  maxBeats: 8,
  minutes: 4 * 60,
  minEnergy: 20,
  energyFactor: 1.2,
  /** Quality: the beats, your Sound Design, and how much is in there. */
  quality: { beats: 0.5, soundDesign: 0.42, perBeat: 1.6, luck: 4 },
  prices: [9.99, 14.99, 19.99, 24.99, 29.99, 39.99, 49.99].map(dollars) as Cents[],
  /** What producers expect to pay for a pack this good. */
  fair: (quality: number): Cents => dollars(9 + quality * 0.3),
  priceFactor: (price: Cents, fair: Cents) => Math.min(2, Math.exp(1 - price / fair)),
  /** Sales per day of a fresh, average pack (quality 60) with no audience. */
  base: 0.32,
  qualityPivot: 60,
  qualityExponent: 2.6,
  /** Attention fades from full to this share. */
  freshness: (ageDays: number) => 0.18 + 0.82 * Math.exp(-ageDays / 18),
  /** More packs share the same buyers. */
  catalogExponent: 0.65,
  xp: { soundDesign: 3, marketing: 0.4 },
  timeScale: 80,
  historyDays: 60,
} as const;

const KIT_FIRST = ['Concrete', 'Velvet', 'Midnight', 'Rust', 'Neon', 'Static', 'Golden', 'Basement', 'Harbor', 'Ghost', 'Paper', 'Chrome'];
const KIT_LAST: Record<PackKind, string[]> = {
  drums: ['Drums', 'Kit', 'Knock', 'Percs', 'Hits', 'Drum Room'],
  samples: ['Melodies', 'Loops', 'Keys', 'Textures', 'Tapes', 'Chords'],
};

/** A pack name you haven't used yet. */
export function randomPackName(kind: PackKind, used: readonly string[], roll: () => number = Math.random): string {
  const any = (list: readonly string[]) => list[Math.floor(roll() * list.length)]!;
  const taken = new Set(used.map((t) => t.toLowerCase()));
  let name = '';
  for (let i = 0; i < 40 && (!name || taken.has(name.toLowerCase())); i++) name = `${any(KIT_FIRST)} ${any(KIT_LAST[kind])}`;
  for (let n = 2, base = name; taken.has(name.toLowerCase()); n++) name = `${base} Vol. ${n}`;
  return name;
}
