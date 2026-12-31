import type { AreaLayout, Interactable, PropDef, ShowDef, Spot } from './layouts';
import type { Rect } from '../pathfinding';
import type { Simulation } from '../../sim/Simulation';
import type { RigSlot } from '../../content/empire';
import { FACADE_BOTTOM, STREET_H, STREET_W } from '../art/cityArt';
import { PIER, registerEmpireStreetArt } from '../art/empireStreetArt';
import { BAR, CLUB_ROOM, SPEAKER, registerClubArt, registerCrowdArt, type ClubKey } from '../art/clubArt';
import { OFFICE, registerOfficeArt } from '../art/officeArt';
import { LANES, WALK_BOTTOM, WALK_TOP, busColliders, busProps, busStop, doorSpawn, lamp, lampCollider, lampLight, streetColliders, streetDoor } from './streetParts';

/**
 * Downtown and The Strip: the two streets, your floor in Harbor Tower, and
 * the three clubs. Sound, lights and bar follow what you bought, and a show
 * fills the room (or the pier) while it's on.
 */

const grow = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: r.w + by * 2, h: r.h + by * 2 });
const walkWest = (id: string, label: string): Interactable => ({
  id, label, zone: { x: 0, y: WALK_TOP, w: 44, h: WALK_BOTTOM - WALK_TOP }, tapAreas: [{ x: 0, y: WALK_TOP - 4, w: 56, h: 40 }],
});

/** Places to stand in a block, nearest to the middle of the front row first, a little out of line. */
function crowdIn(area: Rect, front: { x: number; y: number }, dx: number, dy: number, keepClear: Rect[] = []): { x: number; y: number }[] {
  const spots: { x: number; y: number; d: number }[] = [];
  for (let row = 0, y = area.y; y <= area.y + area.h; y += dy, row++) {
    for (let i = 0, x = area.x + (row % 2) * (dx / 2); x <= area.x + area.w; x += dx, i++) {
      const n = (Math.imul(row * 57 + i * 131 + 7, 2654435761) >>> 0) % 97;
      const at = { x: Math.round(x + (n % 7) - 3), y: Math.round(y + (n % 5) - 2) };
      if (keepClear.some((r) => at.x > r.x && at.x < r.x + r.w && at.y > r.y && at.y < r.y + r.h)) continue;
      spots.push({ ...at, d: Math.hypot((at.x - front.x) * 0.7, at.y - front.y) + (n % 13) });
    }
  }
  return spots.sort((a, b) => a.d - b.d).map(({ x, y }) => ({ x, y }));
}

// ---------- Downtown ----------

const steelLamp = (x: number): PropDef => ({ ...lamp(x), key: 'steel-lamp' });
const downtownLamps = [84, 236, 312, 392, 556];
const BUS_X_DOWNTOWN = 456;
const planters = [150, 268, 422];

export const downtown: AreaLayout = {
  width: STREET_W,
  height: STREET_H,
  register: registerEmpireStreetArt,
  background: 'street-downtown',
  props: [
    ...downtownLamps.map(steelLamp),
    ...busProps(BUS_X_DOWNTOWN),
    { key: 'sign-to-arts-west', x: 12, y: WALK_TOP - 4 },
    { key: 'sign-to-strip', x: 592, y: WALK_TOP - 4 },
    ...planters.map((x) => ({ key: 'planter', x, y: WALK_BOTTOM - 22 })),
    { key: 'steel-bench', x: 212, y: WALK_TOP + 2 },
    { key: 'trash', x: 540, y: WALK_BOTTOM - 14 },
  ],
  colliders: streetColliders([
    ...downtownLamps.map(lampCollider),
    ...busColliders(BUS_X_DOWNTOWN),
    ...planters.map((x) => ({ x, y: WALK_BOTTOM - 9, w: 30, h: 9 })),
    { x: 212, y: WALK_TOP + 6, w: 30, h: 8 },
    { x: 540, y: WALK_BOTTOM - 5, w: 10, h: 5 },
  ]),
  interactables: [
    streetDoor('officeDoor', 'Harbor Tower', 344),
    busStop(BUS_X_DOWNTOWN),
    walkWest('toArts', 'Walk to the Arts District'),
    { id: 'toStrip', label: 'Walk to The Strip', zone: { x: 598, y: WALK_TOP, w: 42, h: WALK_BOTTOM - WALK_TOP }, tapAreas: [{ x: 590, y: WALK_TOP - 4, w: 50, h: 40 }] },
  ],
  spawns: {
    office: doorSpawn(344),
    busStop: { x: BUS_X_DOWNTOWN + 50, y: WALK_TOP + 22, facing: 'left' },
    curb: { x: 352, y: WALK_BOTTOM - 4, facing: 'up' },
    edge: { x: 60, y: WALK_TOP + 20, facing: 'right' },
    edgeEast: { x: 586, y: WALK_TOP + 26, facing: 'left' },
  },
  defaultSpawn: 'busStop',
  lighting: 'street',
  lights: [
    { key: 'lit-downtown', x: STREET_W / 2, y: FACADE_BOTTOM / 2, scale: 1 },
    ...downtownLamps.map((x) => ({ ...lampLight(x), tint: 0xcfe4ff })),
    { x: 352, y: 78, scale: 1.8, tint: 0xffd890 },
  ],
  npcs: [],
  street: { lanes: LANES, walkY: [WALK_TOP + 4, WALK_BOTTOM - 4] },
};

// ---------- The Strip ----------

const stripLamps = [70, 232, 396, 520];
const palms = [128, 334, 478];
const BUS_X_STRIP = 174;
const pierCrowd = crowdIn({ x: 508, y: 92, w: 122, h: 47 }, { x: 590, y: 88 }, 15, 11);

export const strip: AreaLayout = {
  width: STREET_W,
  height: STREET_H,
  register: (scene) => {
    registerEmpireStreetArt(scene);
    registerCrowdArt(scene);
  },
  background: 'street-strip',
  props: [
    ...stripLamps.map(lamp),
    ...busProps(BUS_X_STRIP),
    { key: 'sign-to-downtown-west', x: 12, y: WALK_TOP - 4 },
    ...palms.map((x) => ({ key: 'palm', x, y: WALK_BOTTOM - 58 })),
    { key: 'hydrant', x: 262, y: WALK_BOTTOM - 10 },
    { key: 'trash', x: 378, y: WALK_BOTTOM - 14 },
  ],
  colliders: streetColliders([
    ...stripLamps.map(lampCollider),
    ...busColliders(BUS_X_STRIP),
    ...palms.map((x) => ({ x: x + 11, y: WALK_BOTTOM - 5, w: 16, h: 6 })),
    { x: 262, y: WALK_BOTTOM - 4, w: 8, h: 4 },
    { x: 378, y: WALK_BOTTOM - 5, w: 10, h: 5 },
    { x: PIER.x, y: 0, w: PIER.w, h: PIER.stageFront + 4 }, // the end of the pier: a stage goes here
  ], PIER.x + 3),
  interactables: [
    streetDoor('backRoomDoor', 'The Back Room', 108),
    streetDoor('velvetDoor', 'Velvet Hall', 280),
    streetDoor('grandDoor', 'The Grand', 452),
    busStop(BUS_X_STRIP),
    walkWest('toDowntown', 'Walk to Downtown'),
    { id: 'pier', label: 'The old pier', zone: { x: PIER.x + 6, y: PIER.stageFront + 4, w: PIER.w - 8, h: 34 }, tapAreas: [{ x: PIER.x, y: 0, w: PIER.w, h: 62 }] },
  ],
  spawns: {
    backRoom: doorSpawn(108),
    velvet: doorSpawn(280),
    grand: doorSpawn(452),
    busStop: { x: BUS_X_STRIP + 50, y: WALK_TOP + 22, facing: 'left' },
    curb: { x: 310, y: WALK_BOTTOM - 4, facing: 'up' },
    edge: { x: 60, y: WALK_TOP + 20, facing: 'right' },
  },
  defaultSpawn: 'busStop',
  lighting: 'street',
  lights: [
    { key: 'lit-strip', x: STREET_W / 2, y: FACADE_BOTTOM / 2, scale: 1 },
    ...stripLamps.map(lampLight),
    { x: 116, y: 56, scale: 1, tint: 0xff4030 },
    { x: 196, y: 74, scale: 1, tint: 0xffc060 },
    { x: 262, y: 42, scale: 1.3, tint: 0xff50b0 },
    { x: 314, y: 42, scale: 1.3, tint: 0xff50b0 },
    { x: 376, y: 60, scale: 1, tint: 0x40c8ff },
    { x: 460, y: 78, scale: 2.2, tint: 0xffb050 },
  ],
  npcs: [],
  siteSigns: [{ site: 'backRoom', x: 116, y: 54 }, { site: 'velvet', x: 288, y: 54 }, { site: 'grand', x: 461, y: 49 }],
  street: { lanes: LANES, walkY: [WALK_TOP + 4, WALK_BOTTOM - 4] },
  show: {
    act: { x: 590, y: 53, facing: 'down' },
    crowd: pierCrowd,
    props: [{ key: 'festival-stage', x: PIER.x, y: PIER.stageFront + 4 - 64, depth: 50 }, { key: 'stage-mic', x: 585, y: 38, depth: 54 }],
    beams: { key: 'festival-beams', x: PIER.x - 40, y: 0 },
  },
};

// ---------- The office ----------

const YOUR_DESK = { x: 154, y: 80 };
/** Two on each side of you, and one by the door. */
const DIRECTOR_DESKS = [{ x: 90, y: 86 }, { x: 246, y: 86 }, { x: 28, y: 86 }, { x: 308, y: 86 }, { x: 308, y: 150 }];
const COUCH = { x: 32, y: 158 };

export const office: AreaLayout = (() => {
  const { w, h, door, wall, view } = OFFICE;
  const bottom = h - 16;
  const deskBody: Rect = { x: YOUR_DESK.x, y: YOUR_DESK.y + 16, w: 76, h: 19 };
  const couchBody: Rect = { x: COUCH.x, y: COUCH.y + 10, w: 70, h: 18 };
  return {
    width: w,
    height: h,
    register: registerOfficeArt,
    background: 'room-office',
    props: [
      { key: 'exec-chair', x: YOUR_DESK.x + 28, y: YOUR_DESK.y - 8, depth: YOUR_DESK.y + 10 },
      { key: 'empire-desk', ...YOUR_DESK },
      ...DIRECTOR_DESKS.map((d, i): PropDef => ({ key: 'director-desk', ...d, level: (sim) => (sim.state.empire.directors[i] ? 1 : 0) })),
      { key: 'own-couch-3', ...COUCH },
      { key: 'own-table-3', x: COUCH.x + 78, y: COUCH.y + 2 },
      { key: 'fig', x: 18, y: 176 },
      { key: 'fig', x: 224, y: 176 },
    ],
    colliders: [
      { x: 0, y: 0, w, h: wall + 2 },
      { x: 0, y: 0, w: 16, h },
      { x: w - 16, y: 0, w: 16, h },
      { x: 0, y: bottom, w: door, h: 16 },
      { x: door + 32, y: bottom, w: w - door - 32, h: 16 },
      { x: door, y: h - 4, w: 32, h: 4 },
      deskBody,
      { x: YOUR_DESK.x + 20, y: YOUR_DESK.y - 4, w: 36, h: 20 }, // your chair
      ...DIRECTOR_DESKS.flatMap((d): Rect[] => [{ x: d.x, y: d.y + 14, w: 48, h: 17 }, { x: d.x + 6, y: d.y - 6, w: 36, h: 20 }]),
      couchBody,
      { x: COUCH.x + 78, y: COUCH.y + 14, w: 34, h: 9 },
      { x: 20, y: 204, w: 14, h: 8 },
      { x: 226, y: 204, w: 14, h: 8 },
    ],
    interactables: [
      { id: 'exit', label: 'Go outside', zone: { x: door - 4, y: bottom - 14, w: 40, h: 20 }, tapAreas: [{ x: door, y: bottom - 10, w: 32, h: 26 }] },
      { id: 'empireDesk', label: 'Run your companies', zone: grow(deskBody, 12), tapAreas: [{ ...YOUR_DESK, w: 76, h: 36 }] },
      { id: 'sofa', label: 'Take a nap', zone: grow(couchBody, 11), tapAreas: [{ ...COUCH, w: 70, h: 30 }] },
    ],
    spawns: { door: { x: door + 16, y: bottom - 6, facing: 'up' } },
    defaultSpawn: 'door',
    lighting: 'shop',
    lights: [],
    afterDark: [{ key: 'office-night', x: view.x, y: view.y }],
    npcs: [],
    directors: DIRECTOR_DESKS.map((d): Spot => ({ x: d.x + 24, y: d.y + 12, facing: 'down' })),
  };
})();

// ---------- The clubs ----------

const rig = (slot: RigSlot) => (sim: Simulation) => sim.state.empire.club.rig[slot];

interface ClubPlan {
  bar: number;
  /** A second bar on the other side, in the bigger places. */
  bar2?: number;
  desk: { x: number; y: number };
  floor: Rect;
  spacing: [number, number];
  booths?: { key: string; x: number; y: number }[];
}

function club(key: ClubKey, plan: ClubPlan): AreaLayout {
  const { w, h, door, wall, stage } = CLUB_ROOM[key];
  const bottom = h - 16;
  const shelfY = wall - 6;
  const counterY = shelfY + BAR.shelf + 10;
  const speakers = [stage.x - SPEAKER.w - 2, stage.x + stage.w + 2];
  const middle = stage.x + stage.w / 2;
  const deskBody: Rect = { x: plan.desk.x, y: plan.desk.y + 14, w: 48, h: 17 };
  const booths = plan.booths ?? [];
  const bars = [{ x: plan.bar, second: '' }, ...(plan.bar2 === undefined ? [] : [{ x: plan.bar2, second: '2' }])];
  const show: ShowDef = {
    act: { x: middle, y: stage.front - 13, facing: 'down' },
    // Nobody stands right at the stage: that gap is yours, and the stage stays easy to tap.
    crowd: crowdIn(plan.floor, { x: middle, y: stage.front + 28 }, ...plan.spacing, [grow(deskBody, 26)]),
    staff: [{ x: plan.bar + 39, y: counterY + 4, facing: 'down' }],
    beams: { key: `club-beams-${key}`, x: stage.x - 40, y: 6, level: rig('lights') },
    dim: 0.42,
  };
  return {
    width: w,
    height: h,
    register: registerClubArt,
    background: `room-${key}`,
    props: [
      { key: `club-lights-${key}`, x: stage.x, y: 6, depth: -1, level: rig('lights') },
      ...speakers.map((x, i): PropDef => ({ key: 'club-sound', x, y: stage.front + 6 - SPEAKER.h, flipX: i === 1, level: rig('sound') })),
      { key: 'stage-mic', x: Math.round(middle) - 5, y: stage.front - 28, depth: stage.front - 12 },
      ...bars.flatMap(({ x, second }): PropDef[] => [
        { key: `club-shelf${second}`, x, y: shelfY, level: rig('bar') },
        { key: `club-bar${second}`, x, y: counterY - 6, level: rig('bar') },
      ]),
      { key: 'office-desk', ...plan.desk },
      ...booths,
    ],
    colliders: [
      { x: 0, y: 0, w, h: wall + 2 },
      { x: 0, y: 0, w: 16, h },
      { x: w - 16, y: 0, w: 16, h },
      { x: 0, y: bottom, w: door, h: 16 },
      { x: door + 32, y: bottom, w: w - door - 32, h: 16 },
      { x: door, y: h - 4, w: 32, h: 4 },
      { x: stage.x, y: wall, w: stage.w, h: stage.front - wall },
      ...speakers.map((x) => ({ x, y: wall, w: SPEAKER.w, h: stage.front + 5 - wall })),
      ...bars.map(({ x }) => ({ x, y: wall, w: BAR.w, h: counterY + 15 - wall })),
      deskBody,
      ...booths.map((b) => ({ x: b.x, y: b.y + 10, w: 60, h: 22 })),
    ],
    interactables: [
      { id: 'exit', label: 'Go outside', zone: { x: door - 4, y: bottom - 14, w: 40, h: 20 }, tapAreas: [{ x: door, y: bottom - 10, w: 32, h: 26 }] },
      { id: 'clubDesk', label: 'Run your club', zone: grow(deskBody, 11), tapAreas: [{ ...plan.desk, w: 48, h: 32 }] },
      { id: 'stage', label: 'Run the show', zone: { x: stage.x, y: stage.front, w: stage.w, h: 26 }, tapAreas: [{ x: stage.x, y: 6, w: stage.w, h: stage.front - 4 }] },
    ],
    spawns: { door: { x: door + 16, y: bottom - 6, facing: 'up' } },
    defaultSpawn: 'door',
    lighting: 'shop',
    lights: [],
    npcs: [],
    show,
  };
}

export const backRoom = club('backRoom', {
  bar: 192,
  desk: { x: 214, y: 120 },
  floor: { x: 28, y: 106, w: 152, h: 48 },
  spacing: [17, 12],
});

export const velvet = club('velvet', {
  bar: 306,
  bar2: 16,
  desk: { x: 332, y: 164 },
  floor: { x: 100, y: 120, w: 204, h: 68 },
  spacing: [18, 13],
  booths: [{ key: 'booth-plum', x: 26, y: 130 }, { key: 'booth-plum', x: 26, y: 174 }],
});

export const grand = club('grand', {
  bar: 386,
  bar2: 16,
  desk: { x: 412, y: 212 },
  floor: { x: 112, y: 138, w: 262, h: 96 },
  spacing: [19, 14],
  booths: [{ key: 'booth-red', x: 34, y: 182 }, { key: 'booth-red', x: 34, y: 224 }],
});

