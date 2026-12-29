import { describe, expect, it } from 'vitest';
import { randomBeatName } from '../src/content/beatNames';
import { createRng, nextFloat } from '../src/sim/core/rng';
import type { GenreId } from '../src/content/music';

describe('random beat names', () => {
  it('never repeats a name you already used and always fits the limit', () => {
    const rng = createRng(7);
    for (const genre of ['trap', 'drill', 'rnb', 'pop'] as GenreId[]) {
      const used: string[] = [];
      for (let i = 0; i < 500; i++) {
        const name = randomBeatName({ genre, bpm: 140 }, used, () => nextFloat(rng));
        expect(name.length).toBeGreaterThan(0);
        expect(name.length).toBeLessThanOrEqual(40);
        expect(used.map((u) => u.toLowerCase())).not.toContain(name.toLowerCase());
        used.push(name);
      }
    }
  });
});
