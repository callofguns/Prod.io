import { describe, expect, it } from 'vitest';
import { LAYOUTS } from '../src/game/areas/layouts';
import { buildNavGrid, cellPoint, findPath, isWalkable } from '../src/game/pathfinding';
import { AREAS, ARRIVAL_SPAWN, DISTRICT_ORDER, DOORS, type AreaId } from '../src/content/city';
import { SITES, SITE_IDS } from '../src/content/business';

const feet = { w: 10, h: 5 };

describe('every area', () => {
  for (const id of Object.keys(LAYOUTS) as AreaId[]) {
    const L = LAYOUTS[id];
    const grid = buildNavGrid(L.width, L.height, L.colliders, feet);
    const cells = Array.from({ length: grid.rows * grid.cols }, (_, i) => ({ c: i % grid.cols, r: Math.floor(i / grid.cols) }))
      .filter(({ c, r }) => isWalkable(grid, c, r)).map(({ c, r }) => cellPoint(grid, c, r));
    const people = [L.guest, L.lounge, ...(L.rooms ?? []).map((r) => r.client)].filter((x) => x !== undefined)
      .map(({ x, y }, i) => ({ id: `visitor ${i + 1}`, zone: { x: x - 22, y: y - 18, w: 44, h: 36 } }));

    it(`${id}: you can walk to everything from every way in`, () => {
      for (const [name, spawn] of Object.entries(L.spawns)) {
        for (const { id: thing, zone } of [...L.interactables, ...people]) {
          const spots = cells.filter((p) => p.x >= zone.x && p.x <= zone.x + zone.w && p.y >= zone.y && p.y <= zone.y + zone.h);
          expect(spots.some((p) => findPath(grid, spawn, p) !== null), `${name} to ${thing}`).toBe(true);
        }
      }
    });

    it.runIf(L.rooms)(`${id}: you can sit down at every console and walk away again`, () => {
      const door = L.spawns[L.defaultSpawn]!;
      for (const { engineer } of L.rooms!) {
        const box = { x: engineer.x - feet.w / 2, y: engineer.y - feet.h, ...feet };
        expect(L.colliders.some((c) => box.x < c.x + c.w && box.x + box.w > c.x && box.y < c.y + c.h && box.y + box.h > c.y)).toBe(false);
        expect(findPath(grid, engineer, door)).not.toBeNull();
      }
    });

    it(`${id}: every way in is somewhere you can stand`, () => {
      for (const [name, s] of Object.entries(L.spawns)) {
        const box = { x: s.x - feet.w / 2, y: s.y - feet.h, ...feet };
        expect(L.colliders.some((c) => box.x < c.x + c.w && box.x + box.w > c.x && box.y < c.y + c.h && box.y + box.h > c.y), name).toBe(false);
      }
    });
  }

  it('shows put nobody in your way, or in front of the stage you tap', () => {
    for (const [id, { show, interactables }] of Object.entries(LAYOUTS)) {
      if (!show) continue;
      const stage = interactables.find((i) => i.id === 'stage' || i.id === 'pier')!;
      expect(show.crowd.length, id).toBeGreaterThan(20);
      for (const p of show.crowd) for (const t of stage.tapAreas) expect(p.y - 26 >= t.y + t.h || Math.abs(p.x - t.x - t.w / 2) > t.w / 2 + 8, `${id} ${p.x},${p.y}`).toBe(true);
    }
  });

  it('has a room in every studio for each one you can book out', () => {
    for (const id of SITE_IDS) expect(LAYOUTS[id].rooms).toHaveLength(SITES[id].rooms);
  });

  it('has every street door and every way in the city sends you to', () => {
    for (const [door, area] of Object.entries(DOORS)) {
      const exit = AREAS[area].exitTo!;
      expect(LAYOUTS[exit.area].interactables.some((i) => i.id === door), door).toBe(true);
      expect(LAYOUTS[exit.area].spawns[exit.spawn], exit.spawn).toBeDefined();
    }
    for (const d of DISTRICT_ORDER) for (const spawn of Object.values(ARRIVAL_SPAWN)) expect(LAYOUTS[d].spawns[spawn], `${d} ${spawn}`).toBeDefined();
    // Walking west brings you in from the east, everywhere except the last street.
    for (const d of DISTRICT_ORDER.slice(1, -1)) expect(LAYOUTS[d].spawns.edgeEast, d).toBeDefined();
  });
});
