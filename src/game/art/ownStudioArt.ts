import type Phaser from 'phaser';
import type { EquipmentSlot } from '../../content/business';
import { paintCanvas, type Painter } from './painter';
import { P } from './palette';
import { drawTextCentered } from './pixelFont';

/**
 * Code-painted art for the Arts District interiors: Keystone Realty and the
 * three studios you can own. Mixing desk, microphones, wall panels and couch
 * come in four versions that follow your equipment.
 */

/** Room sizes in pixels, and where the front door starts (it is 32 wide). */
export const STUDIO_SIZE = {
  dock: { w: 288, h: 192, door: 128 },
  brickhouse: { w: 368, h: 208, door: 168 },
  foundry: { w: 464, h: 240, door: 216 },
} as const;
export type StudioKey = keyof typeof STUDIO_SIZE;

/** Recording rooms along the back wall: left edge, width, and how far down the dividing walls run. */
export const LIVE_ROOMS: Record<StudioKey, { x: number; w: number }[]> = {
  dock: [{ x: 16, w: 126 }],
  brickhouse: [{ x: 16, w: 126 }, { x: 226, w: 126 }],
  foundry: [{ x: 16, w: 138 }, { x: 163, w: 138 }, { x: 310, w: 138 }],
};
export const DIVIDER_W = 9;
export const DIVIDER_BOTTOM: Record<StudioKey, number> = { dock: 84, brickhouse: 92, foundry: 108 };
/** Left edges of the dividing walls. */
export const dividers = (k: StudioKey): number[] => (k === 'brickhouse' ? [142, 217] : k === 'dock' ? [142] : [154, 301]);

const WALL_H = 32;

function register(scene: Phaser.Scene, key: string, w: number, h: number, paint: (p: Painter) => void) {
  if (scene.textures.exists(key)) return;
  scene.textures.addCanvas(key, paintCanvas(w, h, paint));
}

export function bricks(p: Painter, x: number, y: number, w: number, h: number, base: string, dark: string) {
  p.r(x, y, w, h, base);
  for (let yy = y, row = 0; yy < y + h; yy += 4, row++) {
    p.r(x, yy + 3, w, 1, dark);
    for (let xx = x + (row % 2) * 4; xx < x + w; xx += 8) p.r(xx, yy, 1, 3, dark);
  }
}

export function planks(p: Painter, w: number, h: number, base: string, dark: string, light: string) {
  p.r(0, 0, w, h, base);
  for (let y = 0, i = 0; y < h; y += 6, i++) {
    p.r(0, y + 5, w, 1, dark);
    if (i % 5 === 2) p.r(0, y, w, 1, light);
    for (let x = (i % 4) * 17; x < w; x += 70) p.r(x, y, 1, 5, dark);
  }
}

export function speckled(p: Painter, w: number, h: number, base: string, dark: string, light: string) {
  p.r(0, 0, w, h, base);
  for (let i = 0; i < (w * h) / 190; i++) p.r((i * 97) % w, (i * 53 + ((i * 7) % 11)) % h, 1, 1, i % 2 ? dark : light);
}

export function rug(p: Painter, x: number, y: number, w: number, h: number, base: string, trim: string) {
  p.box(x, y, w, h, base, P.ink);
  p.r(x + 3, y + 3, w - 6, 1, trim);
  p.r(x + 3, y + h - 4, w - 6, 1, trim);
  p.r(x + 3, y + 3, 1, h - 6, trim);
  p.r(x + w - 4, y + 3, 1, h - 6, trim);
}

/** The dark wall tops around a room, the glass front door, and its mat. */
export function shell(p: Painter, w: number, h: number, door: number) {
  const { r } = p;
  r(0, 0, w, 4, P.capDark);
  r(0, 4, w, 1, P.capLight);
  r(0, 0, 16, h, P.capDark);
  r(w - 16, 0, 16, h, P.capDark);
  r(15, 4, 1, h - 20, P.capLight);
  r(w - 16, 4, 1, h - 20, P.capLight);
  r(0, h - 16, door, 16, P.capDark);
  r(door + 32, h - 16, w - door - 32, 16, P.capDark);
  r(16, h - 16, door - 16, 1, P.capLight);
  r(door + 32, h - 16, w - door - 48, 1, P.capLight);
  r(door, h - 16, 32, 16, '#38506a');
  r(door + 2, h - 14, 28, 12, '#6d8fb0');
  r(door + 16, h - 16, 1, 16, P.ink);
  r(door + 2, h - 26, 28, 9, '#3a3a40');
}

/** A wall between two rooms, seen from above: dark top, lit face at the near end. */
function divider(p: Painter, x: number, bottom: number, face: string, shade: string) {
  p.r(x, 0, DIVIDER_W, bottom - 14, P.capDark);
  p.r(x, 4, 1, bottom - 18, P.capLight);
  p.r(x + DIVIDER_W - 1, 4, 1, bottom - 18, P.capLight);
  p.r(x, bottom - 14, DIVIDER_W, 14, face);
  p.r(x, bottom - 14, DIVIDER_W, 1, P.capLight);
  p.r(x, bottom - 3, DIVIDER_W, 3, shade);
  p.r(x, bottom, DIVIDER_W, 2, '#00000038');
}

function tallWindow(p: Painter, x: number, w: number) {
  p.box(x, 7, w, 18, '#8fb6cc', P.ink);
  p.r(x + 1, 8, w - 2, 5, '#a9cbdc');
  for (let xx = x + 8; xx < x + w - 2; xx += 8) p.r(xx, 7, 1, 18, P.ink);
  p.r(x, 15, w, 1, P.ink);
  p.r(x - 1, 25, w + 2, 2, '#8f897b');
}

const roomNumber = (p: Painter, x: number, n: number, bg: string, fg: string) => {
  p.box(x, 8, 11, 11, bg, P.ink);
  drawTextCentered(p, x + 6, 11, String(n), fg);
};

// ---------- The Loading Dock: one raw room ----------

function paintDock(p: Painter) {
  const { w, h, door } = STUDIO_SIZE.dock;
  speckled(p, w, h, '#6a6862', '#5d5b56', '#787670');
  for (let x = 16; x < w; x += 68) p.r(x, WALL_H, 1, h, '#5d5b56');
  p.r(0, 112, w, 1, '#5d5b56');
  // Worn safety stripes toward the old loading door.
  for (let y = 88; y < 176; y += 10) {
    p.r(262, y, 8, 5, '#a88a3a');
    p.r(262, y + 5, 8, 5, '#45443f');
  }
  rug(p, 20, 66, 116, 42, '#5a3a3a', '#8a5a48');
  rug(p, 20, 128, 92, 44, '#44505a', '#66757f');
  bricks(p, 0, 0, w, WALL_H, '#8a5646', '#70463a');
  p.r(0, WALL_H - 3, w, 3, '#4a3630');
  // A roller door nobody opens any more.
  p.box(224, 5, 46, 27, '#8a8d94', P.ink);
  for (let y = 8; y < 32; y += 3) p.r(225, y, 44, 1, '#6d7077');
  p.r(225, 28, 44, 3, '#a88a3a');
  for (let x = 226; x < 268; x += 8) p.r(x, 28, 4, 3, P.ink);
  p.r(214, 5, 3, 27, '#6d7077'); // a pipe
  shell(p, w, h, door);
  for (const x of dividers('dock')) divider(p, x, DIVIDER_BOTTOM.dock, '#8a5646', '#4a3630');
}

// ---------- The Brickhouse: two rooms and high windows ----------

function paintBrickhouse(p: Painter) {
  const { w, h, door } = STUDIO_SIZE.brickhouse;
  planks(p, w, h, '#8a6244', '#6f4c33', '#9a7050');
  rug(p, 22, 70, 114, 42, '#2f5a5a', '#5fae9a');
  rug(p, 232, 70, 114, 42, '#6a3444', '#c08a58');
  rug(p, 24, 136, 112, 50, '#3f4a5e', '#6a7a94');
  bricks(p, 0, 0, w, WALL_H, '#a05a44', '#824636');
  p.r(0, WALL_H - 3, w, 3, '#4a3024');
  for (const x of [156, 186]) tallWindow(p, x, 25);
  roomNumber(p, 124, 1, '#2f5a5a', P.white);
  roomNumber(p, 334, 2, '#6a3444', P.white);
  shell(p, w, h, door);
  for (const x of dividers('brickhouse')) divider(p, x, DIVIDER_BOTTOM.brickhouse, '#a05a44', '#4a3024');
}

// ---------- The Foundry: three rooms and a real lounge ----------

function paintFoundry(p: Painter) {
  const { w, h, door } = STUDIO_SIZE.foundry;
  // Dark herringbone floor.
  p.r(0, 0, w, h, '#4e3c36');
  for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 16) {
    const o = (y / 8) % 2 ? 8 : 0;
    p.r(x + o, y, 8, 7, '#59453d');
    p.r(x + o, y + 7, 16, 1, '#40302b');
    p.r(x + o + 8, y, 1, 7, '#40302b');
  }
  rug(p, 24, 74, 122, 48, '#3a3560', P.amber);
  rug(p, 171, 74, 122, 48, '#1f4f4c', '#7fd1c4');
  rug(p, 318, 74, 122, 48, '#6a2a30', '#e0a060');
  rug(p, 24, 146, 164, 72, '#2a2c38', P.amber);
  for (let x = 36; x < 180; x += 16) p.r(x, 182, 6, 1, '#4a4d60');
  // Dark panelled wall with brass strips.
  p.r(0, 0, w, WALL_H, '#33394a');
  for (let x = 4; x < w; x += 12) p.r(x, 5, 1, 24, '#282d3c');
  p.r(0, WALL_H - 4, w, 1, '#c89a4a');
  p.r(0, WALL_H - 3, w, 3, '#1f222c');
  roomNumber(p, 138, 1, '#c89a4a', P.ink);
  roomNumber(p, 285, 2, '#c89a4a', P.ink);
  roomNumber(p, 432, 3, '#c89a4a', P.ink);
  shell(p, w, h, door);
  for (const x of dividers('foundry')) divider(p, x, DIVIDER_BOTTOM.foundry, '#3f4659', '#1f222c');
}

// ---------- Keystone Realty ----------

function paintRealty(p: Painter) {
  const w = 288;
  const h = 192;
  for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) {
    p.r(x, y, 16, 16, ((x + y) / 16) % 2 ? '#c9b48e' : '#bea882');
    p.r(x, y + 15, 16, 1, '#a8936f');
  }
  rug(p, 84, 112, 120, 40, '#24504a', '#c89a4a');
  p.r(0, 0, w, WALL_H, '#3f6a5e');
  for (let x = 6; x < w; x += 12) p.r(x, 5, 1, 24, '#365c51');
  p.r(0, WALL_H - 3, w, 3, '#2a3f3a');
  // Photos of the three buildings.
  const frame = (x: number, sky: string, paint: (px: number) => void) => {
    p.box(x, 7, 34, 20, '#d9c08a', P.ink);
    p.r(x + 2, 9, 30, 16, sky);
    paint(x + 2);
    p.r(x + 2, 24, 30, 1, '#55555c');
  };
  frame(24, '#8fb6cc', (x) => { p.r(x + 7, 16, 16, 8, '#8a5646'); p.r(x + 10, 18, 8, 6, '#8a8d94'); p.r(x + 7, 15, 16, 1, P.ink); });
  frame(66, '#e0b080', (x) => { p.r(x + 4, 12, 22, 12, '#a05a44'); for (let i = 0; i < 4; i++) p.r(x + 6 + i * 5, 14, 3, 5, '#38506a'); p.r(x + 13, 20, 4, 4, P.ink); });
  frame(188, '#6a7aa8', (x) => { p.r(x + 2, 11, 26, 13, '#4a5168'); p.r(x + 22, 9, 3, 4, '#4a5168'); for (let i = 0; i < 5; i++) p.r(x + 4 + i * 5, 13, 3, 6, '#e8c46a'); p.r(x + 12, 20, 6, 4, P.ink); });
  p.box(110, 8, 68, 15, '#24504a', '#d9c08a');
  drawTextCentered(p, 144, 13, 'KEYSTONE REALTY', '#f2e2b8');
  // A map of Bayport with pins.
  p.box(230, 7, 34, 20, '#e8e0c8', P.ink);
  p.r(232, 16, 30, 1, '#b8ad8e');
  p.r(246, 9, 1, 16, '#b8ad8e');
  p.r(232, 21, 12, 3, '#8fb6cc');
  for (const [x, y] of [[237, 12], [252, 19], [257, 11]]) p.r(x!, y!, 2, 2, P.red);
  shell(p, w, h, 128);
}

function paintRealtyDesk(p: Painter) {
  // 76 × 28
  p.box(0, 8, 76, 20, '#6b4630', P.ink);
  p.box(0, 6, 76, 7, '#a3734f', P.ink);
  for (let x = 6; x < 72; x += 16) p.box(x, 16, 12, 9, '#7a5238', '#553725');
  p.box(8, 0, 14, 9, '#2c2a33', P.ink);
  p.r(10, 2, 10, 4, '#7fd1c4');
  p.r(46, 7, 14, 4, P.white); // a contract
  p.r(48, 8, 9, 1, '#8a8a92');
  for (let i = 0; i < 3; i++) p.r(64 + i * 3, 4 + (i % 2), 2, 5, '#d9b04a'); // keys
}

function paintModelTable(p: Painter) {
  // 52 × 28: a model of the block under glass.
  p.box(0, 8, 52, 18, '#4a3226', P.ink);
  p.box(0, 6, 52, 10, '#7a9a6a', P.ink);
  p.r(1, 12, 50, 2, '#55555c');
  p.box(6, 2, 8, 9, '#8a5646', P.ink);
  p.box(18, 0, 11, 11, '#a05a44', P.ink);
  p.box(33, 0, 14, 11, '#4a5168', P.ink);
  for (let i = 0; i < 3; i++) p.r(35 + i * 4, 3, 2, 3, '#e8c46a');
  p.r(3, 26, 3, 2, P.ink);
  p.r(46, 26, 3, 2, P.ink);
}

// ---------- Equipment, one version per level ----------

function paintConsole(level: number) {
  return (p: Painter) => {
    // 78 × 32
    const wood = level === 3;
    if (level === 0) {
      // A folding table, a laptop and a small mixer.
      p.box(2, 12, 74, 9, '#a8a496', P.ink);
      p.r(6, 21, 2, 10, P.metalDark);
      p.r(70, 21, 2, 10, P.metalDark);
      p.box(18, 2, 20, 13, '#2c2a33', P.ink);
      p.r(20, 4, 16, 8, P.screen);
      p.r(21, 6, 9, 1, P.screenGlow);
      p.r(21, 8, 12, 1, '#4f7fa8');
      p.box(44, 9, 18, 9, '#3a3a44', P.ink);
      for (let i = 0; i < 4; i++) p.r(46 + i * 4, 11, 2, 1, i % 2 ? P.amber : '#7fd1c4');
      for (let i = 0; i < 4; i++) p.r(46 + i * 4, 13, 1, 4, P.ink);
      for (const x of [4, 64]) { p.box(x, 4, 9, 12, '#2c2a33', P.ink); p.r(x + 3, 9, 3, 3, '#555a64'); }
      return;
    }
    const body = wood ? '#5a3524' : '#3a3a44';
    p.box(0, 9, 78, 23, body, P.ink);
    p.r(wood ? 5 : 1, 10, wood ? 68 : 76, 17, level === 1 ? '#50505c' : '#474a58');
    const from = level === 1 ? 20 : 8;
    const to = level === 1 ? 58 : 70;
    for (let x = from; x < to; x += level === 1 ? 5 : 4) {
      p.r(x, 12, 2, 1, ['#d8432b', '#e0b040', '#7fd1c4', '#e8e4d8'][x % 4]!);
      if (level > 1) p.r(x, 14, 2, 1, ['#7fd1c4', '#e8e4d8', '#e0b040'][x % 3]!);
      p.r(x, 16, 1, 10, '#22222a');
      p.r(x - 1, 17 + ((x * 7) % 7), 3, 2, '#e8e4d8');
    }
    if (level >= 2) for (let i = 0; i < 5; i++) { p.box(17 + i * 9, 4, 8, 7, '#ead9a0', P.ink); p.r(20 + i * 9, 6, 1, 3, P.red); } // VU meters
    else { p.box(26, 0, 26, 11, '#2c2a33', P.ink); p.r(28, 2, 22, 7, P.screen); for (let i = 0; i < 7; i++) p.r(29 + i * 3, 6 - ((i * 5) % 3), 2, 1 + ((i * 5) % 3) * 2, P.screenGlow); }
    const big = level >= 2;
    for (const x of big ? [0, 63] : [3, 64]) {
      p.box(x, 0, big ? 15 : 11, big ? 18 : 14, '#1d1c22', P.ink);
      p.r(x + 4, 3, big ? 6 : 3, 3, '#555a64');
      p.r(x + 3, 8, big ? 9 : 5, big ? 7 : 4, level === 3 ? '#d9a441' : '#555a64');
    }
    if (wood) { p.r(1, 10, 4, 21, '#7a4a30'); p.r(73, 10, 4, 21, '#7a4a30'); p.r(6, 28, 66, 2, '#c89a4a'); }
  };
}

function paintMic(level: number) {
  return (p: Painter) => {
    // 14 × 32: a microphone on a stand.
    const metal = level === 3 ? '#d9b04a' : '#8f959e';
    p.r(6, 12, 2, 18, metal);
    p.r(2, 30, 10, 2, level === 3 ? '#a8823a' : P.metalDark);
    if (level === 0) {
      p.box(4, 4, 6, 6, '#6b7078', P.ink);
      p.r(6, 9, 2, 6, P.ink);
      return;
    }
    p.box(3, 1, 8, 13, ['', '#4a4a56', '#c9ced6', '#e0c070'][level]!, P.ink);
    p.r(4, 2, 6, 6, ['', '#6b7078', '#8f959e', '#a8823a'][level]!);
    for (let x = 5; x < 10; x += 2) p.r(x, 2, 1, 6, ['', '#8f959e', '#e6eaf0', '#f0dca0'][level]!);
    p.r(4, 8, 6, 1, level === 2 ? P.red : P.ink);
    if (level >= 2) { p.r(1, 4, 1, 9, metal); p.r(12, 4, 1, 9, metal); p.r(1, 13, 12, 1, metal); } // shock mount
  };
}

function paintAcoustics(level: number) {
  return (p: Painter) => {
    // 100 × 24, hung on the back wall of a room.
    if (level === 0) {
      // Moving blankets on nails.
      for (const [x, c, d] of [[4, '#4f6a8a', '#41587a'], [38, '#7a6a54', '#665844'], [70, '#4f6a8a', '#41587a']] as const) {
        p.box(x, 3, 27, 19, c, P.ink);
        for (let i = 4; i < 25; i += 5) p.r(x + i, 4, 1, 17, d);
      }
      return;
    }
    if (level === 1) {
      for (let x = 4; x < 94; x += 13) for (const y of [2, 13]) {
        const on = ((x - 4) / 13 + (y === 2 ? 0 : 1)) % 2;
        p.box(x, y, 11, 10, on ? '#3a3a44' : '#7a3a34', P.ink);
        for (let i = 2; i < 10; i += 2) p.r(x + i, y + 1, 1, 8, on ? '#2c2a33' : '#5f2c28');
      }
      return;
    }
    const wood = level === 3 ? ['#b07a44', '#8a5a30', '#d9a060'] : ['#5a7068', '#465a52', '#728a80'];
    p.box(2, 1, 96, 23, wood[1]!, P.ink);
    for (let x = 4; x < 96; x += level === 3 ? 4 : 11) {
      const w = level === 3 ? 3 : 9;
      p.r(x, 3 + (level === 3 ? (x * 3) % 5 : 0), w, 19 - (level === 3 ? (x * 3) % 5 : 0), wood[0]!);
      p.r(x, 3 + (level === 3 ? (x * 3) % 5 : 0), w, 1, wood[2]!);
    }
    if (level === 3) p.r(4, 23, 92, 1, P.amber); // light strip
  };
}

function paintLounge(level: number) {
  return (p: Painter) => {
    // 70 × 30
    if (level === 0) {
      for (const x of [8, 38]) {
        p.box(x, 0, 18, 11, '#6d7077', P.ink);
        p.box(x, 11, 18, 8, '#8a8d94', P.ink);
        p.r(x + 1, 19, 2, 9, P.metalDark);
        p.r(x + 15, 19, 2, 9, P.metalDark);
      }
      return;
    }
    const [back, seat, edge, light] = [['', '', '', ''], ['#4f6a7a', '#5f7d8f', '#41586a', '#7a98aa'], ['#7a4a30', '#8f5a3c', '#5f3824', '#a9714e'], ['#2c3040', '#3a4054', '#1d2030', P.amber]][level] as [string, string, string, string];
    p.box(0, 2, 70, 16, back, P.ink);
    p.box(0, 11, 70, 16, seat, P.ink);
    p.r(24, 12, 1, 12, edge);
    p.r(46, 12, 1, 12, edge);
    p.box(0, 7, 7, 20, edge, P.ink);
    p.box(63, 7, 7, 20, edge, P.ink);
    p.r(8, 13, 15, 1, light);
    p.r(26, 13, 19, 1, light);
    p.r(48, 13, 14, 1, light);
    p.r(4, 27, 3, 3, P.ink);
    p.r(63, 27, 3, 3, P.ink);
    if (level >= 2) { p.box(10, 6, 10, 8, '#d9a441', P.ink); p.box(50, 6, 10, 8, '#d8432b', P.ink); }
  };
}

function paintLoungeTable(level: number) {
  return (p: Painter) => {
    // 34 × 26: what stands next to the couch grows with it.
    if (level === 0) {
      p.box(8, 8, 18, 14, '#b08a5a', P.ink); // a cardboard box
      p.r(9, 13, 16, 1, '#8a6a42');
      p.r(16, 9, 2, 12, '#d9c08a');
      return;
    }
    p.box(0, 8, 34, 11, level === 3 ? '#22242e' : '#6b4630', P.ink);
    p.r(1, 9, 32, 1, level === 3 ? '#c89a4a' : '#8a5d3f');
    p.r(3, 19, 3, 6, P.ink);
    p.r(28, 19, 3, 6, P.ink);
    if (level < 3) { p.box(4, 0, 11, 11, '#2c2a33', P.ink); p.r(6, 2, 4, 2, P.red); p.r(7, 6, 5, 4, P.white); p.r(20, 9, 5, 4, P.white); p.r(27, 10, 3, 3, '#d8432b'); }
    if (level === 2) { p.r(19, 2, 3, 7, P.leafDark); p.r(17, 0, 7, 5, P.leaf); }
    if (level === 3) for (let i = 0; i < 6; i++) { p.r(4 + i * 5, 3, 3, 7, ['#3f8a4f', '#b8582e', '#c9ced6', '#e0b040', '#5a4a7a', '#d8432b'][i]!); p.r(5 + i * 5, 0, 1, 3, P.white); }
  };
}

const EQUIPMENT_ART: { slot: EquipmentSlot; key: string; w: number; h: number; paint: (level: number) => (p: Painter) => void }[] = [
  { slot: 'desk', key: 'own-console', w: 78, h: 32, paint: paintConsole },
  { slot: 'mics', key: 'own-mic', w: 14, h: 32, paint: paintMic },
  { slot: 'acoustics', key: 'own-acoustics', w: 100, h: 25, paint: paintAcoustics },
  { slot: 'lounge', key: 'own-couch', w: 70, h: 30, paint: paintLounge },
  { slot: 'lounge', key: 'own-table', w: 34, h: 26, paint: paintLoungeTable },
];

// ---------- Always there ----------

function paintOfficeDesk(p: Painter) {
  // 48 × 32: your desk: booking calendar, lamp, laptop.
  p.box(0, 12, 48, 11, '#7a5238', P.ink);
  p.r(1, 13, 46, 1, '#a3734f');
  p.box(0, 22, 48, 9, '#5f3f2a', P.ink);
  p.box(30, 24, 14, 5, '#7a5238', '#4a3020');
  p.box(16, 2, 18, 12, '#2c2a33', P.ink);
  p.r(18, 4, 14, 7, P.screen);
  for (let i = 0; i < 3; i++) p.r(19 + i * 5, 5, 3, 2, [P.amber, P.screenGlow, '#4f7fa8'][i]!);
  p.r(19, 8, 10, 1, P.screenGlow);
  p.r(4, 14, 9, 6, P.white);
  p.r(5, 16, 7, 1, '#8a8a92');
  p.r(5, 18, 5, 1, '#8a8a92');
  p.r(39, 5, 6, 3, P.amber);
  p.r(41, 8, 1, 7, P.metalDark);
  p.r(39, 15, 5, 1, P.metalDark);
}

function paintRecords(p: Painter) {
  // 60 × 16: framed records for the Foundry's lounge wall. Hangs on the front of nothing: a low shelf of vinyl.
  p.box(0, 2, 60, 14, '#3a2a22', P.ink);
  for (let x = 2; x < 58; x += 3) p.r(x, 4, 2, 10, ['#d8432b', '#e0b040', '#4a8ad8', '#e8e4d8', '#5fae9a', '#5a4a7a'][(x * 5) % 6]!);
}

function paintArcade(p: Painter) {
  // 24 × 38
  p.box(0, 0, 24, 36, '#5a2a5a', P.ink);
  p.r(2, 2, 20, 5, P.amber);
  p.box(3, 9, 18, 12, P.screen, P.ink);
  p.r(6, 12, 3, 2, P.screenGlow);
  p.r(14, 16, 3, 2, P.red);
  p.box(1, 22, 22, 5, '#2c2a33', P.ink);
  p.r(5, 23, 2, 2, P.red);
  p.r(14, 23, 2, 2, '#7fd1c4');
  p.r(18, 23, 2, 2, P.amber);
  p.r(2, 36, 4, 2, P.ink);
  p.r(18, 36, 4, 2, P.ink);
}

export function registerOwnStudioArt(scene: Phaser.Scene): void {
  register(scene, 'room-realty', 288, 192, paintRealty);
  register(scene, 'room-dock', STUDIO_SIZE.dock.w, STUDIO_SIZE.dock.h, paintDock);
  register(scene, 'room-brickhouse', STUDIO_SIZE.brickhouse.w, STUDIO_SIZE.brickhouse.h, paintBrickhouse);
  register(scene, 'room-foundry', STUDIO_SIZE.foundry.w, STUDIO_SIZE.foundry.h, paintFoundry);
  register(scene, 'realty-desk', 76, 28, paintRealtyDesk);
  register(scene, 'model-table', 52, 28, paintModelTable);
  register(scene, 'office-desk', 48, 32, paintOfficeDesk);
  register(scene, 'record-shelf', 60, 16, paintRecords);
  register(scene, 'arcade', 24, 38, paintArcade);
  for (const e of EQUIPMENT_ART) for (let level = 0; level < 4; level++) register(scene, `${e.key}-${level}`, e.w, e.h, e.paint(level));
}
