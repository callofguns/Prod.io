import type { AreaLayout, Interactable, PropDef, Spot } from './layouts';
import type { Rect } from '../pathfinding';
import type { Simulation } from '../../sim/Simulation';
import type { EquipmentSlot } from '../../content/business';
import { DIVIDER_BOTTOM, DIVIDER_W, LIVE_ROOMS, STUDIO_SIZE, dividers, registerOwnStudioArt, type StudioKey } from '../art/ownStudioArt';

/**
 * The three studios you can rent or buy in the Arts District. Each has one to
 * three recording rooms along the back wall (console, microphone, wall
 * panels), a lounge and your two desks. The furniture follows your equipment.
 */

const grow = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: r.w + by * 2, h: r.h + by * 2 });

const owned = (slot: EquipmentSlot) => (sim: Simulation) => sim.state.business.equipment[slot];

interface Plan {
  workstation: { x: number; y: number };
  office: { x: number; y: number };
  couch: { x: number; y: number };
  guest: Spot;
  manager: Spot;
  props?: PropDef[];
  solid?: Rect[];
}

function build(key: StudioKey, plan: Plan): AreaLayout {
  const { w, h, door } = STUDIO_SIZE[key];
  const bottom = h - 16;
  const { workstation: ws, office, couch } = plan;
  const wsBody: Rect = { x: ws.x, y: ws.y + 22, w: 64, h: 16 };
  const officeBody: Rect = { x: office.x, y: office.y + 14, w: 48, h: 17 };
  const couchBody: Rect = { x: couch.x, y: couch.y + 10, w: 70, h: 18 };
  const tableBody: Rect = { x: couch.x + 78, y: couch.y + 14, w: 34, h: 9 };
  const live = LIVE_ROOMS[key].map(({ x, w: rw }) => ({
    console: { x: x + 6, y: 40 },
    mic: { x: x + 88, y: 48 },
    engineer: { x: x + 45, y: 90, facing: 'up' } as Spot,
    client: { x: x + Math.min(112, rw - 14), y: 80, facing: 'left' } as Spot,
    panels: { x: x + 4, y: 5 },
  }));
  const interactables: Interactable[] = [
    { id: 'exit', label: 'Go outside', zone: { x: door - 4, y: bottom - 14, w: 40, h: 20 }, tapAreas: [{ x: door, y: bottom - 10, w: 32, h: 26 }] },
    { id: 'officeDesk', label: 'Run your studio', zone: grow(officeBody, 11), tapAreas: [{ x: office.x, y: office.y, w: 48, h: 32 }] },
    { id: 'workstation', label: 'Make a beat', zone: grow(wsBody, 11), tapAreas: [{ x: ws.x, y: ws.y, w: 64, h: 40 }, { x: ws.x + 24, y: ws.y + 36, w: 16, h: 20 }] },
    { id: 'sofa', label: 'Take a nap', zone: grow(couchBody, 11), tapAreas: [{ x: couch.x, y: couch.y, w: 70, h: 30 }] },
  ];
  return {
    width: w,
    height: h,
    register: registerOwnStudioArt,
    background: `room-${key}`,
    props: [
      ...live.flatMap((r): PropDef[] => [
        { key: 'own-acoustics', level: owned('acoustics'), ...r.panels, depth: -1 },
        { key: 'own-console', level: owned('desk'), ...r.console },
        { key: 'own-mic', level: owned('mics'), ...r.mic },
      ]),
      { key: 'desk', x: ws.x, y: ws.y },
      { key: 'chair', x: ws.x + 24, y: ws.y + 36, depth: ws.y + 46 },
      { key: 'office-desk', x: office.x, y: office.y },
      { key: 'own-couch', level: owned('lounge'), x: couch.x, y: couch.y },
      { key: 'own-table', level: owned('lounge'), x: couch.x + 78, y: couch.y + 2 },
      ...(plan.props ?? []),
    ],
    colliders: [
      { x: 0, y: 0, w, h: 34 },
      { x: 0, y: 0, w: 16, h },
      { x: w - 16, y: 0, w: 16, h },
      { x: 0, y: bottom, w: door, h: 16 },
      { x: door + 32, y: bottom, w: w - door - 32, h: 16 },
      { x: door, y: h - 4, w: 32, h: 4 },
      ...dividers(key).map((x) => ({ x, y: 0, w: DIVIDER_W, h: DIVIDER_BOTTOM[key] })),
      ...live.flatMap((r): Rect[] => [
        { x: r.console.x, y: r.console.y + 10, w: 78, h: 22 },
        { x: r.mic.x + 2, y: r.mic.y + 27, w: 10, h: 5 },
      ]),
      wsBody, officeBody, couchBody, tableBody,
      { x: office.x + 6, y: office.y - 8, w: 36, h: 24 }, // your manager's side of the desk
      { x: ws.x + 26, y: ws.y + 48, w: 12, h: 7 }, // chair
      ...(plan.solid ?? []),
    ],
    interactables,
    spawns: { door: { x: door + 16, y: bottom - 6, facing: 'up' } },
    defaultSpawn: 'door',
    lighting: 'shop',
    lights: [],
    npcs: [],
    guest: plan.guest,
    rooms: live.map(({ client, engineer }) => ({ client, engineer })),
    manager: plan.manager,
  };
}

export const dock = build('dock', {
  workstation: { x: 158, y: 24 },
  office: { x: 208, y: 112 },
  couch: { x: 24, y: 138 },
  guest: { x: 122, y: 132, facing: 'left' },
  manager: { x: 232, y: 124, facing: 'down' },
});

export const brickhouse = build('brickhouse', {
  workstation: { x: 153, y: 24 },
  office: { x: 288, y: 128 },
  couch: { x: 28, y: 146 },
  guest: { x: 150, y: 146, facing: 'left' },
  manager: { x: 312, y: 140, facing: 'down' },
  props: [{ key: 'plant', x: 336, y: 164 }, { key: 'plant', x: 208, y: 164 }],
  solid: [{ x: 338, y: 182, w: 10, h: 6 }, { x: 210, y: 182, w: 10, h: 6 }],
});

export const foundry = build('foundry', {
  workstation: { x: 288, y: 142 },
  office: { x: 384, y: 150 },
  couch: { x: 34, y: 172 },
  guest: { x: 168, y: 176, facing: 'left' },
  manager: { x: 408, y: 162, facing: 'down' },
  props: [
    { key: 'record-shelf', x: 38, y: 150 },
    { key: 'arcade', x: 18, y: 128 },
    { key: 'plant', x: 196, y: 198 },
    { key: 'plant', x: 432, y: 198 },
    { key: 'plant', x: 256, y: 198 },
  ],
  solid: [
    { x: 38, y: 156, w: 60, h: 10 },
    { x: 18, y: 152, w: 24, h: 14 },
    { x: 198, y: 216, w: 10, h: 6 },
    { x: 434, y: 216, w: 10, h: 6 },
    { x: 258, y: 216, w: 10, h: 6 },
  ],
});
