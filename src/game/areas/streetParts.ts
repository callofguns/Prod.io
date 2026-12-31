import type { Interactable, PropDef, Spawn } from './layouts';
import type { Rect } from '../pathfinding';
import { CURB_Y, FACADE_BOTTOM, STREET_H, STREET_W } from '../art/cityArt';

/** The pieces every street is laid out from: pavement, doors, lamps and bus stops. */

export const WALK_TOP = FACADE_BOTTOM + 5;
export const WALK_BOTTOM = CURB_Y - 4;
export const LANES = [CURB_Y + 16, CURB_Y + 38];

export const streetColliders = (extra: Rect[], fronts = STREET_W): Rect[] => [
  { x: 0, y: 0, w: fronts, h: FACADE_BOTTOM }, // building fronts
  { x: 0, y: CURB_Y - 2, w: STREET_W, h: STREET_H - CURB_Y + 2 }, // the road
  { x: -4, y: 0, w: 6, h: STREET_H },
  { x: STREET_W - 2, y: 0, w: 6, h: STREET_H },
  ...extra,
];

/** A street door: stand on the step below it. */
export const streetDoor = (id: string, label: string, x: number): Interactable => ({
  id, label, zone: { x: x - 6, y: FACADE_BOTTOM, w: 28, h: 18 },
  tapAreas: [{ x: x - 2, y: FACADE_BOTTOM - 30, w: 20, h: 40 }],
});
export const doorSpawn = (x: number): Spawn => ({ x: x + 8, y: FACADE_BOTTOM + 12, facing: 'down' });

export const busStop = (x: number): Interactable => ({
  id: 'busStop', label: 'Bus stop', zone: { x: x - 6, y: WALK_TOP, w: 54, h: WALK_BOTTOM - WALK_TOP },
  tapAreas: [{ x, y: WALK_TOP + 2, w: 42, h: 40 }],
});
export const busProps = (x: number): PropDef[] => [{ key: 'bus-stop', x, y: WALK_BOTTOM - 44 + 4 }];
export const busColliders = (x: number): Rect[] => [{ x: x, y: WALK_BOTTOM - 14, w: 32, h: 6 }, { x: x + 34, y: WALK_BOTTOM - 4, w: 4, h: 4 }];

export const lamp = (x: number): PropDef => ({ key: 'lamp', x, y: WALK_BOTTOM - 52 });
export const lampCollider = (x: number): Rect => ({ x: x + 3, y: WALK_BOTTOM - 3, w: 4, h: 3 });
export const lampLight = (x: number) => ({ x: x + 5, y: WALK_BOTTOM - 48, scale: 1.3 });
