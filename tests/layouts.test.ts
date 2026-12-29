import { describe, expect, it } from 'vitest';
import { LAYOUTS } from '../src/game/areas/layouts';
import { buildNavGrid, cellPoint, findPath, isWalkable } from '../src/game/pathfinding';
import type { AreaId } from '../src/content/city';

const feet = { w: 10, h: 5 };

describe('every area', () => {
  for (const id of Object.keys(LAYOUTS) as AreaId[]) {
    const L = LAYOUTS[id];
    const grid = buildNavGrid(L.width, L.height, L.colliders, feet);
    const cells = Array.from({ length: grid.rows * grid.cols }, (_, i) => ({ c: i % grid.cols, r: Math.floor(i / grid.cols) }))
      .filter(({ c, r }) => isWalkable(grid, c, r)).map(({ c, r }) => cellPoint(grid, c, r));
    const people = [L.guest, L.lounge].filter((x) => x !== undefined)
      .map(({ x, y }, i) => ({ id: `visitor ${i + 1}`, zone: { x: x - 22, y: y - 18, w: 44, h: 36 } }));

    it(`${id}: you can walk to everything from every way in`, () => {
      for (const [name, spawn] of Object.entries(L.spawns)) {
        for (const { id: thing, zone } of [...L.interactables, ...people]) {
          const spots = cells.filter((p) => p.x >= zone.x && p.x <= zone.x + zone.w && p.y >= zone.y && p.y <= zone.y + zone.h);
          expect(spots.some((p) => findPath(grid, spawn, p) !== null), `${name} to ${thing}`).toBe(true);
        }
      }
    });
  }
});
