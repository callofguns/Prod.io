import type Phaser from 'phaser';
import { paintCanvas, type Painter } from './painter';
import { P } from './palette';
import { paintCharacterSheet, CHAR_W } from './characterArt';
import { lookOf } from '../../content/looks';
import { bricks, planks, rug, shell, speckled, registerOwnStudioArt } from './ownStudioArt';
import { register } from './cityArt';

/**
 * Code-painted art for the three clubs on The Strip. The sound system, the
 * lights and the bar come in four versions that follow what you bought. The
 * crowd is one small sprite sheet shared by everyone in it.
 */

/** Room sizes, where the front door starts (32 wide), the back wall, and the stage. */
export const CLUB_ROOM = {
  backRoom: { w: 288, h: 192, door: 128, wall: 40, stage: { x: 46, w: 112, front: 76 } },
  velvet: { w: 400, h: 232, door: 184, wall: 50, stage: { x: 124, w: 152, front: 90 } },
  grand: { w: 480, h: 280, door: 224, wall: 62, stage: { x: 126, w: 228, front: 108 } },
} as const;
export type ClubKey = keyof typeof CLUB_ROOM;
export const CLUB_KEYS = Object.keys(CLUB_ROOM) as ClubKey[];

/** Sprite sizes the layouts need. */
export const SPEAKER = { w: 26, h: 60 } as const;
export const BAR = { w: 78, h: 22, shelf: 34 } as const;
export const CROWD = { w: 16, h: 28, people: 10 } as const;

// ---------- Rooms ----------

function stage(p: Painter, k: ClubKey, top: string, line: string, face: string, trim: string) {
  const { wall, stage: { x, w, front } } = CLUB_ROOM[k];
  p.r(x, wall, w, front - wall, top);
  for (let y = wall + 5; y < front - 10; y += 6) p.r(x, y, w, 1, line);
  p.r(x, wall, w, 3, '#00000040');
  p.r(x, front - 11, w, 1, trim);
  p.r(x, front - 10, w, 10, face);
  for (let xx = x + 6; xx < x + w - 6; xx += 14) p.r(xx, front - 7, 8, 4, '#00000030');
  p.r(x, front, w, 3, '#00000040');
  p.r(x, wall, 1, front - wall, P.ink);
  p.r(x + w - 1, wall, 1, front - wall, P.ink);
  // Monitors at the lip, tape for where to stand.
  for (const mx of [x + 14, x + w - 28]) { p.box(mx, front - 17, 14, 7, '#1d1c22', P.ink); p.r(mx + 2, front - 15, 10, 2, '#3a3a44'); }
  const c = x + Math.floor(w / 2);
  p.r(c - 3, front - 16, 7, 1, '#d8d4c8');
  p.r(c, front - 18, 1, 5, '#d8d4c8');
}

function paintBackRoom(p: Painter) {
  const { w, h, door, wall } = CLUB_ROOM.backRoom;
  speckled(p, w, h, '#4a4648', '#3e3a3c', '#575254');
  for (let x = 16; x < w; x += 44) p.r(x, wall, 1, h, '#3f3b3d');
  for (let y = wall + 22; y < h; y += 44) p.r(0, y, w, 1, '#3f3b3d');
  for (const [x, y] of [[70, 120], [150, 150], [210, 96], [102, 98]] as const) { p.r(x, y, 9, 3, '#403c3e'); p.r(x + 2, y - 1, 5, 5, '#403c3e'); } // old spills
  rug(p, 204, 110, 68, 60, '#4a2c34', '#8a5a48');
  bricks(p, 0, 0, w, wall, '#3c343c', '#2e272e');
  p.r(0, wall - 3, w, 3, '#1f1b20');
  // Stickers and an old exit sign.
  for (const [x, y, c] of [[20, 12, '#d8c89a'], [28, 18, '#c2503c'], [168, 10, '#4a8a8a'], [176, 16, '#e0b040'], [172, 24, '#d8d4c8']] as const) { p.r(x, y, 7, 6, c); p.r(x + 1, y + 2, 5, 1, P.ink); }
  stage(p, 'backRoom', '#6b5038', '#553e2b', '#2a2226', '#8a6a4a');
  shell(p, w, h, door);
}

function drapes(p: Painter, x: number, w: number, h: number, a: string, b: string, hi: string) {
  for (let xx = x; xx < x + w; xx += 6) {
    p.r(xx, 5, Math.min(6, x + w - xx), h, a);
    p.r(xx + 4, 5, 2, h, b);
    p.r(xx + 1, 5, 1, h, hi);
  }
}

function paintVelvet(p: Painter) {
  const { w, h, door, wall, stage: s } = CLUB_ROOM.velvet;
  planks(p, w, h, '#3a2c3e', '#2f2333', '#453549');
  // A dance floor of lit squares.
  const fx = 104;
  const fy = 106;
  p.box(fx - 2, fy - 2, 196, 84, '#2a1f30', P.ink);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 12; x++) {
    p.r(fx + x * 16, fy + y * 16, 15, 15, ['#4a2f58', '#5e3a5e', '#3f3560'][(x * 2 + y * 5) % 3]!);
    p.r(fx + x * 16, fy + y * 16, 15, 1, '#ffffff18');
  }
  rug(p, 20, 122, 72, 90, '#5a2438', '#c8849a');
  p.r(0, 0, w, wall, '#4a2a4e');
  drapes(p, 0, s.x - 2, wall - 6, '#5a2a50', '#441e3c', '#6e3a62');
  drapes(p, s.x + s.w + 2, w, wall - 6, '#5a2a50', '#441e3c', '#6e3a62');
  p.r(s.x, 5, s.w, wall - 5, '#241a2a');
  p.r(0, wall - 3, w, 3, '#c89ac0');
  p.r(0, wall - 1, w, 1, '#2a1634');
  stage(p, 'velvet', '#2f2a38', '#24202c', '#5a2438', '#c89ac0');
  shell(p, w, h, door);
}

function paintGrand(p: Painter) {
  const { w, h, door, wall, stage: s } = CLUB_ROOM.grand;
  // Old parquet.
  p.r(0, 0, w, h, '#6b4a34');
  for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 16) {
    const o = (y / 8) % 2 ? 8 : 0;
    p.r(x + o, y, 8, 7, '#775540');
    p.r(x + o, y + 7, 16, 1, '#563a28');
    p.r(x + o + 8, y, 1, 7, '#563a28');
  }
  // A red carpet from the doors to the stage.
  p.r(door - 6, s.front + 3, 44, h, '#7a2430');
  p.r(door - 3, s.front + 3, 1, h, '#d9b45a');
  p.r(door + 34, s.front + 3, 1, h, '#d9b45a');
  rug(p, 22, 176, 84, 86, '#5a2430', '#d9b45a');
  // Plaster, gold and boxes nobody has sat in for years.
  p.r(0, 0, w, wall, '#8a6a52');
  p.r(0, wall - 8, w, 8, '#5a3a30');
  p.r(0, wall - 9, w, 1, '#d9b45a');
  for (const x of [18, 62, 380, 424]) {
    p.box(x, 10, 38, 40, '#4a2a2e', '#d9b45a');
    p.r(x + 4, 7, 30, 4, '#d9b45a');
    p.r(x + 2, 12, 7, 26, '#a83a44'); p.r(x + 29, 12, 7, 26, '#a83a44');
    p.r(x + 5, 12, 1, 26, '#7a2430'); p.r(x + 32, 12, 1, 26, '#7a2430');
  }
  // The arch and its curtain.
  p.r(s.x - 8, 0, s.w + 16, wall, '#b08a4a');
  p.r(s.x - 6, 0, 2, wall, '#e8cf8a');
  p.r(s.x + s.w + 5, 0, 2, wall, '#e8cf8a');
  p.r(s.x, 5, s.w, wall - 5, '#1f161e');
  drapes(p, s.x, 24, wall - 5, '#a02c38', '#7a1e2a', '#c04a54');
  drapes(p, s.x + s.w - 24, 24, wall - 5, '#a02c38', '#7a1e2a', '#c04a54');
  for (let x = s.x; x < s.x + s.w; x += 19) { p.r(x, 5, 19, 7, '#a02c38'); p.r(x + 2, 12, 15, 3, '#a02c38'); p.r(x + 5, 15, 9, 1, '#d9b45a'); p.r(x, 5, 1, 9, '#7a1e2a'); }
  stage(p, 'grand', '#8a6242', '#6f4c33', '#5a2430', '#d9b45a');
  shell(p, w, h, door);
}

// ---------- Sound, one stack each side of the stage ----------

function paintSound(level: number) {
  return (p: Painter) => {
    const { h } = SPEAKER;
    const cone = (x: number, y: number, d: number, ring = '#4a4d56') => { p.r(x + 1, y, d - 2, d, ring); p.r(x, y + 1, d, d - 2, ring); p.r(x + 2, y + 2, d - 4, d - 4, '#26262e'); p.r(x + (d >> 1) - 1, y + (d >> 1) - 1, 2, 2, '#8f959e'); };
    if (level === 0) {
      // A tired speaker on a stand, held together with tape.
      p.r(12, 34, 2, 22, P.metalDark);
      p.r(7, 56, 12, 2, P.metalDark);
      p.r(5, 58, 3, 2, P.metalDark); p.r(18, 58, 3, 2, P.metalDark);
      p.box(5, 14, 16, 22, '#3a3438', P.ink);
      cone(8, 23, 10, '#54494c');
      p.r(9, 17, 8, 3, '#54494c');
      p.r(5, 21, 16, 2, '#b8b2a2');
      p.r(18, 15, 2, 5, '#6b6468');
      return;
    }
    if (level === 1) {
      p.box(3, 38, 20, 22, '#1d1c22', P.ink);
      cone(6, 42, 14);
      p.box(5, 16, 16, 22, '#26262e', P.ink);
      cone(8, 26, 10);
      p.r(8, 19, 10, 4, '#4a4d56');
      p.r(4, 39, 18, 1, '#3a3a44');
      return;
    }
    if (level === 2) {
      // A curved line of cabinets hanging from the roof, over two subs.
      p.r(9, 0, 1, 6, P.metal); p.r(16, 0, 1, 6, P.metal);
      for (let i = 0; i < 5; i++) { const o = [0, 0, 1, 2, 4][i]!; p.box(4 - o + 1, 5 + i * 6, 17, 7, '#26262e', P.ink); p.r(8 - o, 7 + i * 6, 11, 1, '#5b616a'); p.r(8 - o, 9 + i * 6, 11, 1, '#4a4d56'); }
      p.box(1, 40, 24, 20, '#17161c', P.ink);
      cone(4, 43, 9); cone(14, 43, 9);
      p.r(3, 55, 20, 2, '#3a3a44');
      return;
    }
    for (let i = 0; i < 6; i++) { p.box(1, i * 6, 24, 7, '#22222a', P.ink); p.r(4, 2 + i * 6, 18, 1, '#8f959e'); p.r(4, 4 + i * 6, 18, 1, '#4a4d56'); }
    p.r(1, 0, 24, 1, P.amber);
    p.box(0, 36, 26, h - 36, '#101014', P.ink);
    cone(2, 38, 11, '#d9a441'); cone(13, 38, 11, '#d9a441');
    cone(2, 48, 11, '#d9a441'); cone(13, 48, 11, '#d9a441');
  };
}

// ---------- Lights, over and behind the stage ----------

const BEAM_COLORS = ['#ff5ac8', '#4ae8ff', '#ffc04a', '#8a6aff', '#6aff8a'];

function truss(p: Painter, w: number) {
  p.r(2, 0, w - 4, 1, '#a9afb8');
  p.r(2, 5, w - 4, 1, '#8f959e');
  for (let x = 2; x < w - 4; x += 6) { p.r(x, 1, 1, 4, '#6b7078'); p.r(x + 2, 3, 1, 1, '#6b7078'); p.r(x + 3, 2, 1, 1, '#6b7078'); }
}
const heads = (w: number) => { const n = Math.max(4, Math.round(w / 34)); return Array.from({ length: n }, (_, i) => Math.round(10 + (i * (w - 26)) / (n - 1))); };

function paintLights(k: ClubKey, level: number) {
  const { wall, stage: { w } } = CLUB_ROOM[k];
  const h = wall - 6;
  return (p: Painter) => {
    const c = Math.floor(w / 2);
    if (level === 0) {
      p.r(c, 0, 1, 12, P.ink);
      p.r(c - 2, 11, 5, 3, '#3a3a44');
      p.r(c - 2, 14, 5, 4, '#ff5a4a');
      p.r(c - 1, 15, 2, 2, '#ffc0a0');
      return;
    }
    if (level >= 2) {
      // The LED wall: a pattern of big soft pixels.
      const x0 = k === 'grand' ? 30 : 10;
      const lw = w - x0 * 2;
      p.box(x0, 9, lw, h - 10, '#0e0e18', '#4a4d56');
      for (let x = 0; x < lw - 6; x += 4) for (let y = 0; y < h - 16; y += 4) {
        const wave = Math.sin(x / 11) * 0.5 + Math.sin(x / 5 + 1) * 0.25 + 0.5;
        const on = 1 - y / (h - 16) < wave;
        p.r(x0 + 3 + x, 11 + y, 3, 3, on ? (level === 3 ? ['#ff8a4a', '#ff5a8a', '#b04ae8'] : ['#4ae8ff', '#4a8aff', '#6a4ae8'])[Math.min(2, Math.floor((y / (h - 16)) * 3))]! : '#1a1a2a');
      }
    }
    truss(p, w);
    heads(w).forEach((x, i) => {
      p.box(x, 5, 6, 6, P.ink, '#4a4d56');
      p.r(x + 1, 10, 4, 2, BEAM_COLORS[i % 5]!);
    });
    if (level === 3) for (const x of [2, w - 8]) { p.box(x, h - 9, 7, 9, '#22222a', P.ink); p.r(x + 2, h - 7, 3, 2, '#6aff8a'); p.r(x + 2, h - 3, 3, 1, '#c9ced6'); } // lasers and smoke machines
  };
}

/** What the lights throw over the room while a show is on. Drawn on top, added to the picture. */
function paintBeams(k: ClubKey, level: number) {
  const { h, wall, stage: { w, front } } = CLUB_ROOM[k];
  const reach = h - 16 - 8;
  return (p: Painter) => {
    // The canvas covers the stage and 40 px either side.
    const c = 40 + w / 2;
    const cone = (sx: number, tx: number, bottom: number, from: number, to: number, color: string) => {
      for (let y = 0; y < bottom; y += 2) {
        const t = y / bottom;
        const half = from + (to - from) * t;
        p.r(Math.round(sx + (tx - sx) * t - half), y, Math.round(half * 2), 2, color);
      }
    };
    cone(c, c, front - 14, level ? 2 : 3, level ? 13 : 24, level ? '#2e2a20' : '#341010'); // on whoever is performing
    p.r(c - (level ? 13 : 24), front - 16, level ? 26 : 48, 6, level ? '#2e2a20' : '#341010');
    if (!level) { for (const [a, b] of [[40, 8], [30, 5], [18, 4]] as const) p.r(c - a - 20, front + 6 + b, (a + 20) * 2, 26 - b * 2, '#1c0806'); return; }
    const dim = ['', '#2a1026', '#0c262c', '#2c220e', '#1a1434', '#10281a'];
    heads(w).forEach((hx, i, all) => {
      const from = 40 + hx + 3;
      const spread = i < all.length / 2 ? -1 : 1;
      cone(from, from + spread * (18 + (i * 13) % 30), reach - (i % 3) * 14, 1, 11, dim[1 + (i % 5)]!);
    });
    if (level === 3) {
      for (let i = 0; i < 7; i++) for (const side of [-1, 1]) {
        const sx = side < 0 ? 44 : 36 + w;
        const angle = 0.25 + i * 0.18; // a fan of thin lines
        for (let s = 0; s < 150; s++) p.r(Math.round(sx - side * s * Math.cos(angle)), Math.round(wall - 10 + s * Math.sin(angle)), 1, 1, i % 2 ? '#1a6a30' : '#6a1a48');
      }
      for (let i = 0; i < 26; i++) p.r((i * 47) % (w + 60), front - 6 + ((i * 29) % 30), 26, 5, '#14141c'); // smoke
    }
  };
}

// ---------- The bar ----------

const BOTTLES = ['#3f8a4f', '#b8582e', '#c9ced6', '#e0b040', '#5a4a7a', '#d8432b', '#4a8ad8'];
const bottle = (p: Painter, x: number, y: number, i: number, h = 7) => { p.r(x, y - h, 3, h, BOTTLES[i % 7]!); p.r(x + 1, y - h - 2, 1, 2, P.white); p.r(x, y - Math.ceil(h / 2), 3, 2, '#ffffff50'); };

/** What stands against the wall behind the bar. 78 × 34. */
function paintShelf(level: number) {
  return (p: Painter) => {
    const { w, shelf: h } = BAR;
    if (level === 0) {
      p.box(6, 18, 24, 16, '#c0392b', P.ink); // a cool box and some crates
      p.r(7, 19, 22, 4, P.white);
      for (const [x, y] of [[40, 22], [54, 22], [47, 11]] as const) { p.box(x, y, 14, 12, '#a87c4a', P.ink); p.r(x + 2, y + 5, 10, 1, '#7a5530'); p.r(x + 2, y + 8, 10, 1, '#7a5530'); }
      return;
    }
    const wood = level === 1 ? '#5a3a26' : level === 2 ? '#4a2e22' : '#16161e';
    p.box(0, 2, w, h - 2, wood, P.ink);
    const rows = level === 1 ? [18, 31] : [14, 23, 32];
    for (const y of rows) {
      if (level === 3) p.r(2, y - 9, w - 4, 9, y === 14 ? '#3a2c5a' : '#2a2440');
      for (let x = 4, i = y; x < w - 5; x += level === 1 ? 7 : 5, i += 3) bottle(p, x, y, i, level === 1 ? 7 : 5);
      p.r(1, y, w - 2, 1, level === 3 ? P.amber : level === 2 ? '#c89a4a' : '#8a5d3f');
    }
    if (level >= 2) { p.r(0, 0, w, 2, level === 3 ? P.amber : '#c89a4a'); }
  };
}

/** The counter you stand at. 78 × 22. */
function paintBar(level: number) {
  return (p: Painter) => {
    const { w, h } = BAR;
    if (level === 0) {
      p.box(4, 4, w - 8, 6, '#d8d4c8', P.ink);
      p.r(9, 10, 2, 12, P.metalDark); p.r(w - 11, 10, 2, 12, P.metalDark);
      p.r(11, 15, w - 22, 1, P.metalDark);
      for (let i = 0; i < 4; i++) bottle(p, 14 + i * 5, 7, i, 5);
      for (let i = 0; i < 3; i++) p.r(42 + i * 5, 3, 3, 4, '#d8432b'); // red cups
      p.box(59, 1, 10, 6, '#7d8088', P.ink); // the cash box
      return;
    }
    const front = level === 1 ? '#7a5238' : level === 2 ? '#5a3524' : '#1d1c26';
    const top = level === 1 ? '#a3734f' : level === 2 ? '#8a5a3c' : '#e8e2d0';
    p.box(0, 4, w, h - 4, front, P.ink);
    p.box(0, 2, w, 5, top, P.ink);
    for (let x = 5; x < w - 8; x += 12) { p.r(x, 10, 9, 8, level === 1 ? '#6b4630' : level === 2 ? '#4a2a1c' : '#2a2836'); if (level === 3) p.r(x, 10, 9, 1, P.amber); }
    if (level >= 2) p.r(2, h - 3, w - 4, 1, '#d9b45a'); // a foot rail
    for (let i = 0; i < 3; i++) p.r(12 + i * 6, 0, 3, 4, ['#e0b040', '#c8d8e0', '#c2703c'][i]!);
    if (level >= 2) { p.r(36, 0, 12, 2, '#d9b45a'); p.r(38, 0, 2, 5, '#d9b45a'); p.r(44, 0, 2, 5, '#d9b45a'); } // taps
    if (level === 3) for (const x of [54, 65]) { p.r(x, 0, 8, 5, '#c9ced6'); p.r(x + 2, 0, 2, 2, '#3f8a4f'); p.r(x + 5, 0, 2, 2, '#d9b45a'); } // bottles on ice
    else { p.box(58, 0, 11, 6, '#2c2a33', P.ink); p.r(60, 1, 5, 2, P.screenGlow); }
  };
}

/** Where the second bar goes: stacked chairs and crates until you buy it. */
function paintSpareCorner(p: Painter) {
  const { w, h } = BAR;
  for (const x of [8, 26]) { for (let i = 0; i < 3; i++) { p.box(x, 9 - i * 4, 14, 5, i % 2 ? '#7a4a4a' : '#8a5656', P.ink); } p.r(x + 1, 13, 2, 9, P.metalDark); p.r(x + 11, 13, 2, 9, P.metalDark); }
  for (const x of [46, 60]) { p.box(x, h - 12, 14, 12, '#a87c4a', P.ink); p.r(x + 2, h - 7, 10, 1, '#7a5530'); }
  p.r(w - 4, h - 1, 2, 1, P.ink);
}

// ---------- Furniture ----------

function paintBooth(color: string, shade: string, trim: string) {
  return (p: Painter) => {
    // 60 × 34: a curved seat round a small table.
    p.box(0, 0, 60, 13, shade, P.ink);
    for (let x = 6; x < 56; x += 8) p.r(x, 2, 1, 9, color);
    p.r(1, 1, 58, 1, trim);
    p.box(0, 8, 12, 24, color, P.ink);
    p.box(48, 8, 12, 24, color, P.ink);
    p.box(11, 11, 38, 8, color, P.ink);
    p.box(19, 17, 22, 10, '#2c2a33', P.ink);
    p.r(20, 18, 20, 1, trim);
    p.r(24, 15, 2, 5, '#e0b040'); p.r(33, 16, 2, 4, '#c8d8e0');
    p.r(29, 27, 2, 5, P.ink);
  };
}

function paintStageMic(p: Painter) {
  // 10 × 17: low enough that you still see who is singing.
  p.r(4, 6, 1, 10, P.metal);
  p.r(1, 15, 7, 2, P.metalDark);
  p.box(3, 0, 5, 6, '#2c2a33', P.ink);
  p.r(4, 1, 3, 2, '#c9ced6');
}

// ---------- The crowd ----------

/** Ten people seen from behind, standing (row one) and with their hands up (row two). */
function paintCrowd(): HTMLCanvasElement {
  const { w, h, people } = CROWD;
  return paintCanvas(w * people, h * 2, (p) => {
    for (let i = 0; i < people; i++) {
      const look = lookOf(7_000 + i * 3);
      const sheet = paintCharacterSheet(look);
      for (const up of [0, 1]) {
        const x = i * w;
        const y = up * h;
        p.r(x + 3, y + h - 3, 10, 3, '#00000045');
        p.ctx.drawImage(sheet, 3 * CHAR_W, 0, CHAR_W, 24, x, y + 3, CHAR_W, 24);
        if (up) {
          // Raise both arms: skin sampled from the hands.
          const [r, g, b] = p.ctx.getImageData(x + 2, y + 3 + 18, 1, 1).data;
          const skin = `rgb(${r},${g},${b})`;
          p.ctx.clearRect(x + 2, y + 3 + 12, 2, 7);
          p.ctx.clearRect(x + 12, y + 3 + 12, 2, 7);
          p.r(x + 1, y + 3, 2, 12, skin);
          p.r(x + 13, y + 3, 2, 12, skin);
        }
      }
    }
  });
}

export function registerClubArt(scene: Phaser.Scene): void {
  registerOwnStudioArt(scene); // your desk
  const rooms = { backRoom: paintBackRoom, velvet: paintVelvet, grand: paintGrand };
  for (const k of CLUB_KEYS) {
    const { w, h, wall, stage: s } = CLUB_ROOM[k];
    register(scene, `room-${k}`, w, h, rooms[k]);
    for (let l = 0; l < 4; l++) {
      register(scene, `club-lights-${k}-${l}`, s.w, wall - 6, paintLights(k, l));
      register(scene, `club-beams-${k}-${l}`, s.w + 80, h - 16, paintBeams(k, l));
    }
  }
  for (let l = 0; l < 4; l++) {
    register(scene, `club-sound-${l}`, SPEAKER.w, SPEAKER.h, paintSound(l));
    register(scene, `club-shelf-${l}`, BAR.w, BAR.shelf, paintShelf(l));
    register(scene, `club-bar-${l}`, BAR.w, BAR.h, paintBar(l));
    register(scene, `club-shelf2-${l}`, BAR.w, BAR.shelf, l < 2 ? () => {} : paintShelf(l));
    register(scene, `club-bar2-${l}`, BAR.w, BAR.h, l < 2 ? paintSpareCorner : paintBar(l));
  }
  register(scene, 'booth-plum', 60, 34, paintBooth('#8a2a4a', '#6a2038', '#d88aa0'));
  register(scene, 'booth-red', 60, 34, paintBooth('#a02c38', '#7a1e2a', '#d9b45a'));
  register(scene, 'stage-mic', 10, 17, paintStageMic);
  registerCrowdArt(scene);
}

/** The crowd and the act's microphone, for shows outside the clubs too. */
export function registerCrowdArt(scene: Phaser.Scene): void {
  register(scene, 'stage-mic', 10, 17, paintStageMic);
  if (scene.textures.exists('crowd')) return;
  const t = scene.textures.addCanvas('crowd', paintCrowd());
  if (!t) throw new Error('Could not create the crowd texture');
  for (let i = 0; i < CROWD.people; i++) for (const up of [0, 1]) t.add(`${i}-${up}`, 0, i * CROWD.w, up * CROWD.h, CROWD.w, CROWD.h);
}
