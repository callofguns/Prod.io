import type Phaser from 'phaser';
import { BRANDS } from '../../content/brands';
import { CLUBS, FESTIVAL } from '../../content/empire';
import type { Painter } from './painter';
import { P } from './palette';
import { drawText, drawTextCentered } from './pixelFont';
import {
  C, CURB_Y, FACADE_BOTTOM, STREET_H, STREET_W, awning, brickWall, cornice, door, ground, paintSignpost, register, registerCityArt,
  roofline, shopWindow, sidingWall, stringLights,
} from './cityArt';

/**
 * Code-painted art for Downtown (cold glass, stone banks, Harbor Tower) and
 * The Strip (clubs, neon, palms and the old pier). Each street also has a
 * "lit" picture that fades in over the dark at night: windows and neon.
 */

/** The pier at the east end of The Strip: planks you can walk on, out into the bay. */
export const PIER = { x: 540, w: 100, top: 44, stageFront: 58 } as const;

const G = {
  sky: '#6d8ba6',
  far: '#7f9bb3',
  far2: '#64819b',
  steel: '#34485c',
  glass: '#4d7393',
  glassMid: '#5f88a8',
  glassLight: '#9cc3da',
  stone: '#c6cbd0',
  stoneDark: '#9ba3ab',
  stoneLight: '#dde1e4',
  gold: '#d9b45a',
  water: '#2f7088',
  waterDark: '#285f75',
  waterLight: '#5fa3b5',
  plank: '#8d6b4c',
  plankDark: '#6c4f37',
  plankLight: '#a5815e',
};

type Pane = (col: number, row: number) => string;

/** A wall of glass: panes in a steel grid, with reflections running across it. */
function curtainWall(p: Painter, x: number, y: number, w: number, h: number, cw: number, ch: number, frame: string, pane: Pane) {
  p.r(x, y, w, h, frame);
  for (let yy = y, row = 0; yy < y + h; yy += ch, row++) {
    for (let xx = x + 1, col = 0; xx < x + w - 1; xx += cw, col++) {
      p.r(xx, yy, Math.min(cw - 1, x + w - 1 - xx), Math.min(ch - 1, y + h - yy), pane(col, row));
    }
  }
}
const reflect = (a: string, b: string, c: string, slope = 1): Pane => (col, row) => {
  const k = (col * 2 + row * slope + 24) % 13;
  return k < 2 ? c : k < 5 ? b : a;
};
/** Which windows are on at night. The same for every visit. */
const isLit = (col: number, row: number, seed: number) => (Math.imul(col * 31 + row * 17 + seed, 2654435761) >>> 0) % 10 < 3;

const TOWERS = [
  { x: 176, w: 88, top: 0, bottom: 70, cw: 8, ch: 9, seed: 3 },
  { x: 278, w: 148, top: 0, bottom: 40, cw: 7, ch: 8, seed: 11 },
  { x: 526, w: 78, top: 0, bottom: 66, cw: 9, ch: 7, seed: 29 },
] as const;

function paintDowntown(p: Painter) {
  // Haze and a far skyline.
  p.r(0, 0, STREET_W, FACADE_BOTTOM, G.sky);
  for (let i = 0; i < 22; i++) p.r(i * 30 - 6, 14 + ((i * 37) % 34), 22, 80, i % 2 ? G.far : G.far2);

  // A clipped hedge and a steel sculpture, toward the Arts District.
  p.r(0, 78, 62, 18, '#3f6b4c');
  p.r(0, 78, 62, 3, '#558a62');
  for (let x = 3; x < 62; x += 9) p.r(x, 84, 2, 8, '#345a40');
  p.r(0, 92, 62, 4, G.stoneDark);
  p.r(27, 40, 5, 38, '#c9d2da');
  p.r(27, 40, 2, 38, '#eef2f5');
  p.r(18, 40, 23, 5, '#c9d2da');
  p.r(18, 28, 5, 17, '#c9d2da');
  p.r(36, 45, 5, 14, '#a9b5bf');

  // Bayport Savings: columns, a pediment and a door nobody holds for you.
  p.r(62, 20, 114, 76, G.stone);
  for (let i = 0; i < 9; i++) p.r(66 + i * 5, 19 - i, 106 - i * 10, 1, G.stoneLight);
  p.r(60, 20, 118, 4, G.stoneLight);
  p.r(60, 24, 118, 1, G.stoneDark);
  p.r(62, 26, 114, 11, G.stoneDark);
  drawTextCentered(p, 119, 29, BRANDS.bank, '#38434e');
  p.r(62, 37, 114, 2, G.stoneLight);
  p.r(66, 39, 106, 50, '#7d8791');
  for (const x of [80, 142]) { p.box(x, 46, 16, 34, '#3b556c', '#5b6771'); p.r(x + 2, 48, 3, 28, '#6f97b2'); p.r(x + 8, 46, 1, 34, '#5b6771'); }
  p.box(108, 48, 22, 41, '#5a4a30', '#3a3020'); // bronze doors
  p.r(119, 49, 1, 40, '#3a3020');
  for (let y = 52; y < 84; y += 10) { p.r(110, y, 7, 7, '#7a6540'); p.r(121, y, 7, 7, '#7a6540'); }
  for (const x of [66, 98, 132, 164]) { p.r(x, 39, 8, 50, G.stoneLight); p.r(x + 5, 39, 3, 50, G.stoneDark); p.r(x + 2, 39, 1, 50, '#ffffff'); p.r(x - 1, 39, 10, 3, G.stone); p.r(x - 1, 86, 10, 3, G.stone); }
  for (let i = 0; i < 3; i++) p.r(64 - i * 2, 89 + i * 2 + (i ? 1 : 0), 110 + i * 4, 3, i % 2 ? G.stoneDark : G.stoneLight);

  // A plain glass tower.
  curtainWall(p, 176, 0, 88, 72, 8, 9, '#3a5064', reflect('#577f9d', '#6993b1', '#a6cde2'));
  p.r(176, 70, 88, 26, '#46586a');
  p.r(176, 70, 88, 2, G.stoneLight);
  for (let x = 180; x < 258; x += 20) { p.box(x, 74, 17, 22, '#2c4257', '#22313f'); p.r(x + 2, 76, 3, 16, '#6f97b2'); }
  p.box(200, 74, 40, 22, '#263747', '#1b2630');
  p.r(219, 75, 1, 21, G.stoneLight);
  p.r(216, 84, 2, 5, G.stoneLight);
  p.r(222, 84, 2, 5, G.stoneLight);

  // A narrow lane between the towers.
  p.r(264, 0, 14, 96, '#3c4c5c');
  p.r(267, 30, 8, 66, '#2e3b48');

  // Harbor Tower, the biggest one. Door at x 344-360.
  curtainWall(p, 278, 0, 148, 42, 7, 8, '#2b4660', reflect('#3f7390', '#5490ad', '#b4e0ee', 2));
  for (const x of [278, 326, 374, 422]) { p.r(x, 0, 4, 42, G.stoneLight); p.r(x + 3, 0, 1, 42, G.stoneDark); }
  p.r(272, 40, 160, 56, '#dfe3e6');
  p.r(272, 40, 160, 2, '#ffffff');
  p.r(272, 58, 160, 1, G.stoneDark);
  // A wave, then the name.
  p.r(287, 47, 5, 2, '#2f7fa0'); p.r(285, 49, 9, 2, '#2f7fa0'); p.r(291, 51, 7, 2, '#2f7fa0'); p.r(283, 53, 15, 2, '#2f7fa0');
  drawTextCentered(p, 358, 45, BRANDS.tower, '#1f3346', 2);
  p.box(280, 61, 144, 35, '#2a3f52', '#1b2b39'); // the lobby
  p.r(281, 62, 142, 27, '#8d7a52');
  p.r(281, 62, 142, 8, '#c9b27a');
  p.r(281, 87, 142, 9, '#5d5138');
  for (const x of [296, 396]) { p.r(x, 74, 14, 13, '#3d6b48'); p.r(x + 3, 71, 8, 6, '#4f8a5c'); p.r(x + 2, 87, 10, 5, G.stoneLight); }
  p.r(372, 78, 20, 10, '#e8e2d0'); // reception
  p.r(372, 78, 20, 2, '#b8954e');
  for (let x = 292; x < 424; x += 16) p.r(x, 62, 1, 34, '#1b2b39');
  p.r(284, 62, 2, 24, '#ffffff50');
  p.r(287, 62, 1, 20, '#ffffff40');
  p.r(412, 62, 2, 24, '#ffffff50');
  p.r(328, 57, 48, 4, G.gold);
  p.r(328, 61, 48, 1, '#6e5a28');
  p.box(338, 62, 28, 34, '#22333f', '#141e27');
  door(p, 344, 68, '#3f6a80');
  p.r(341, 66, 1, 30, G.gold);
  p.r(362, 66, 1, 30, G.gold);
  p.r(342, 94, 20, 2, '#8a2f3a'); // a strip of carpet

  // The exchange: concrete fins and a ticker.
  p.r(432, 10, 94, 86, '#a9b0b7');
  p.r(432, 10, 94, 3, G.stoneLight);
  for (let x = 436; x < 524; x += 10) { p.r(x, 14, 6, 40, '#35495b'); p.r(x + 1, 14, 2, 40, '#64899f'); p.r(x + 6, 14, 1, 40, '#8b939b'); }
  for (const y of [27, 41]) p.r(432, y, 94, 2, '#a9b0b7');
  p.r(436, 57, 86, 11, '#15191f');
  ticker(p, false);
  p.r(436, 72, 86, 24, '#2f4254');
  for (let x = 438; x < 520; x += 14) { p.r(x, 74, 11, 22, '#4b6f8a'); p.r(x + 2, 75, 2, 17, '#86aec6'); }
  p.r(466, 72, 26, 24, '#1f2c38');
  p.r(478, 74, 1, 22, G.stoneLight);

  // Another tower, then the gap where you can see the bay.
  curtainWall(p, 526, 0, 78, 68, 9, 7, '#465a6c', reflect('#6a8ba3', '#7c9db5', '#c0dbe8', 3));
  p.r(526, 66, 78, 30, '#5b6e80');
  p.r(526, 66, 78, 2, G.stoneLight);
  p.r(530, 72, 70, 24, '#2b3d4e');
  for (let x = 532; x < 598; x += 11) { p.r(x, 74, 9, 22, '#43647d'); p.r(x + 1, 75, 2, 16, '#7ba3bb'); }
  p.r(604, 0, 36, 96, '#86a6bd');
  p.r(604, 48, 36, 30, G.water);
  for (let i = 0; i < 9; i++) p.r(606 + ((i * 13) % 30), 51 + i * 3, 5, 1, G.waterLight);
  p.r(604, 44, 36, 4, '#5d7a78');
  p.r(604, 74, 36, 2, '#d5dbe0');
  for (let x = 606; x < 640; x += 6) p.r(x, 76, 1, 16, '#b4bdc5');
  p.r(604, 92, 36, 4, G.stoneDark);

  ground(p, '#b4b9be', '#a0a6ac', '#c3c8cc', 32);
  for (let y = CURB_Y + 4; y < STREET_H - 2; y += 6) { p.r(16, y, 24, 3, C.white); p.r(596, y, 24, 3, C.white); }
}

function ticker(p: Painter, lit: boolean) {
  const up = lit ? '#7dff9a' : '#4fae68';
  const down = lit ? '#ff7a5a' : '#c2503c';
  const text = lit ? '#ffd98a' : '#c89a4a';
  drawText(p, 440, 60, 'BPT', text);
  for (let i = 0; i < 3; i++) p.r(455 - i, 61 + i, 1 + i * 2, 1, up);
  drawText(p, 461, 60, '2.4', up);
  drawText(p, 477, 60, 'WAX', text);
  for (let i = 0; i < 3; i++) p.r(490 + i, 61 + i, 5 - i * 2, 1, down);
  drawText(p, 498, 60, '0.8', down);
  p.r(514, 62, 4, 1, text);
}

/** Downtown after dark: offices where someone is still working, the lobby, the ticker. */
function paintDowntownLit(p: Painter) {
  for (const t of TOWERS) {
    for (let yy = t.top, row = 0; yy + t.ch <= t.bottom; yy += t.ch, row++) {
      for (let xx = t.x + 1, col = 0; xx + t.cw <= t.x + t.w; xx += t.cw, col++) {
        if (isLit(col, row, t.seed)) p.r(xx, yy, t.cw - 1, t.ch - 1, (col + row) % 4 ? '#8a7038' : '#4a7088');
      }
    }
  }
  p.r(281, 62, 57, 25, '#5a4a26');
  p.r(367, 62, 56, 25, '#5a4a26');
  p.r(328, 57, 48, 4, '#c8a040');
  drawTextCentered(p, 358, 45, BRANDS.tower, '#5fc8e8', 2);
  p.r(283, 53, 15, 2, '#5fc8e8'); p.r(291, 51, 7, 2, '#5fc8e8'); p.r(285, 49, 9, 2, '#5fc8e8'); p.r(287, 47, 5, 2, '#5fc8e8');
  ticker(p, true);
  for (const x of [68, 100, 134, 166]) p.r(x, 60, 4, 28, '#4a4430'); // uplights on the columns
}

// ---------- The Strip ----------

/** Neon tubes: dull by day, bright on their own layer at night. */
function neon(p: Painter, lit: boolean) {
  const c = (on: string, off: string) => (lit ? on : off);
  const red = c('#ff4a4a', '#a84848');
  const pink = c('#ff5ac8', '#b0608f');
  const cyan = c('#4ae8ff', '#5a9aa8');
  const amber = c('#ffc04a', '#c0924a');
  const green = c('#6aff8a', '#5fa870');

  // The Back Room.
  drawTextCentered(p, 116, 37, CLUBS.backRoom.name.replace('The ', ''), red);
  p.r(94, 45, 45, 1, red);
  p.box(114, 48, 5, 4, c('#ff6a4a', '#8a3a30'), P.ink); // the bulb over the door

  // Tacos.
  drawTextCentered(p, 196, 50, 'TACOS', amber);
  p.r(182, 57, 29, 1, green);

  // Velvet Hall: a big name in a double frame.
  drawTextCentered(p, 288, 25, CLUBS.velvet.name, pink, 2);
  for (const [x, y, w, h] of [[238, 20, 100, 1], [238, 39, 100, 1], [238, 20, 1, 20], [337, 20, 1, 20]] as const) p.r(x, y, w, h, cyan);
  for (const x of [230, 345]) p.r(x, 20, 2, 70, pink);

  // Ink.
  drawTextCentered(p, 376, 46, 'INK', cyan, 2);

  // The Grand: the name, the blade sign, and bulbs all round the marquee.
  drawTextCentered(p, 466, 14, CLUBS.grand.name, amber, 2);
  'GRAND'.split('').forEach((ch, i) => drawTextCentered(p, 408, 8 + i * 7, ch, red));
  for (let i = 0; i < 15; i++) { p.r(405 + i * 8, 43, 2, 2, i % 2 ? amber : c('#fff0c0', '#d8c89a')); p.r(405 + i * 8, 63, 2, 2, i % 2 ? c('#fff0c0', '#d8c89a') : amber); }
  for (let y = 47; y < 62; y += 5) { p.r(401, y, 2, 2, amber); p.r(519, y, 2, 2, amber); }

  // The pier.
  drawTextCentered(p, 532, 58, 'PIER', cyan);
}

/** A tall theater window with a rounded top. */
function archWindow(p: Painter, x: number, y: number, w: number, h: number) {
  p.box(x, y + 2, w, h - 2, '#3a2c44', '#8a6a3a');
  p.r(x + 2, y, w - 4, 3, '#8a6a3a');
  p.r(x + 3, y + 1, w - 6, 2, '#3a2c44');
  p.r(x + 2, y + 4, 2, h - 7, '#7a6a9a');
  p.r(x + Math.floor(w / 2), y + 2, 1, h - 3, '#8a6a3a');
}

function bay(p: Painter, x: number, top: number, w: number, bottom: number) {
  p.r(x, top, w, bottom - top, G.water);
  p.r(x, top, w, 2, G.waterLight);
  for (let y = top + 5, i = 0; y < bottom; y += 4, i++) for (let xx = (i * 23) % 31; xx < w; xx += 31) {
    p.r(x + xx, y, Math.min(9, w - xx), 1, i % 2 ? G.waterLight : G.waterDark);
  }
}

function paintStrip(p: Painter) {
  p.r(0, 0, STREET_W, FACADE_BOTTOM, '#5f8fb0');
  p.r(0, 40, STREET_W, 14, '#7fa6bb');
  p.r(0, 54, STREET_W, 12, '#a8bdbb');

  // A low wall with cactus and a postcard mural, toward Downtown.
  sidingWall(p, 0, 58, 64, 38, '#d8a07a', '#c08a66');
  p.r(0, 55, 64, 3, '#efe0c0');
  p.r(8, 63, 48, 26, '#2a6a80');
  p.r(8, 63, 48, 9, '#f0a060');
  p.r(26, 66, 12, 6, '#ffe0a0');
  drawTextCentered(p, 32, 77, 'THE STRIP', '#ffe8c0');
  for (const x of [3, 58]) { p.r(x, 42, 3, 13, P.leafDark); p.r(x - 2, 46, 2, 4, P.leafDark); p.r(x + 3, 44, 2, 5, P.leafDark); }

  // The Back Room: black brick, one bulb, posters on posters. Door at x 108-124.
  roofline(p, 64, 104, 32);
  brickWall(p, 64, 32, 104, 64, '#453a44', '#342b34');
  cornice(p, 64, 104, 32, '#2a2430');
  p.box(68, 58, 30, 30, '#5a4e58', '#2a2430');
  for (const [x, y, c, d] of [[70, 60, '#d8c89a', '#8a3a30'], [80, 63, '#c2503c', '#f0e0b0'], [88, 60, '#4a8a8a', '#e8e4d8'], [72, 73, '#e0b040', '#3a2a4a'], [84, 75, '#d8d4c8', '#5a4a7a']] as const) { p.r(x, y, 9, 12, c); p.r(x + 2, y + 2, 5, 4, d); p.r(x + 2, y + 8, 5, 1, d); }
  p.r(136, 60, 28, 34, '#2a2430'); // a fire-stair cage
  for (let x = 138; x < 164; x += 4) p.r(x, 62, 1, 32, '#5a5560');
  for (let i = 0; i < 6; i++) p.r(139 + i * 4, 90 - i * 5, 6, 1, '#8a8590');
  door(p, 108, 68, '#6e2430', false);
  p.r(112, 73, 8, 3, P.ink); // a slot to look through

  // A taco stand squeezed in between.
  roofline(p, 168, 56, 47);
  sidingWall(p, 168, 47, 56, 49, '#3f7f78', '#336a64');
  awning(p, 170, 52, 60, '#e8c050', '#d8562e');
  p.box(174, 72, 44, 14, '#f0d8a0', P.ink);
  p.r(178, 78, 8, 5, '#c08040'); p.r(190, 76, 5, 7, '#d8432b'); p.r(199, 78, 12, 5, '#5f9a4a');
  p.box(172, 86, 48, 8, '#8a5a3a', P.ink);

  // Velvet Hall: plum tiles and curtains behind tall windows. Door at x 280-296.
  roofline(p, 224, 128, 10);
  p.r(224, 10, 128, 86, '#54305e');
  for (let x = 224; x < 352; x += 8) for (let y = 14; y < 96; y += 8) p.r(x, y, 7, 7, (x + y) % 3 ? '#5c3668' : '#4c2a56');
  cornice(p, 224, 128, 10, '#c89ac0');
  p.r(236, 18, 104, 24, '#2a1634');
  for (const x of [236, 316]) {
    p.box(x, 50, 24, 36, '#2a1634', '#c89ac0');
    for (let i = 0; i < 5; i++) p.r(x + 2 + i * 4, 52, 3, 32, i % 2 ? '#a83a5a' : '#8a2a4a');
    p.r(x + 10, 52, 4, 32, '#ffb0b8');
  }
  p.r(266, 48, 44, 5, '#a83a5a');
  p.r(264, 53, 48, 1, P.ink);
  p.r(272, 64, 32, 32, '#2a1634');
  door(p, 280, 68, '#8a2a4a');
  for (const x of [266, 306]) { p.r(x, 84, 3, 11, '#d9b45a'); p.r(x - 1, 94, 5, 2, '#8a6a2a'); }
  p.r(259, 87, 7, 2, '#a83a5a'); p.r(309, 87, 7, 2, '#a83a5a');

  // A tattoo shop.
  roofline(p, 352, 48, 38);
  sidingWall(p, 352, 38, 48, 58, '#2f3f4a', '#26333c');
  p.r(355, 42, 42, 18, '#1b242b');
  shopWindow(p, 356, 64, 24, 22, (pp) => { pp.r(360, 68, 6, 8, '#e8e4d8'); pp.r(370, 68, 6, 8, '#e8e4d8'); pp.r(361, 70, 4, 3, '#d8432b'); pp.r(371, 71, 4, 3, '#4a8ad8'); });
  p.box(383, 68, 13, 28, '#5a2a2a', P.ink);
  p.r(385, 71, 9, 10, C.glass);

  // The Grand: an old theater with a marquee. Door at x 452-468.
  p.r(400, 2, 122, 94, '#d9c39a');
  p.r(400, 2, 122, 3, '#f0e0ba');
  p.r(398, 5, 126, 3, '#b08a4a');
  for (const x of [418, 506]) { p.r(x, 8, 8, 36, '#e8d6ae'); p.r(x + 6, 8, 2, 36, '#b89c6c'); p.r(x - 1, 8, 10, 3, '#b08a4a'); }
  p.r(428, 10, 76, 18, '#5a2430');
  p.r(428, 10, 76, 1, '#b08a4a');
  p.r(428, 27, 76, 1, '#b08a4a');
  for (const x of [432, 450, 468, 486]) archWindow(p, x, 30, 14, 14);
  p.box(403, 5, 11, 40, '#7a2430', '#b08a4a'); // the blade sign
  p.box(400, 42, 122, 24, '#8a2a34', P.ink);
  p.box(405, 46, 112, 16, '#f2ead0', '#b08a4a');
  p.r(404, 66, 114, 30, '#4a1e28'); // under the marquee
  for (const x of [408, 428, 478, 498]) { p.box(x, 70, 16, 24, '#6e2a34', '#b08a4a'); p.r(x + 3, 73, 10, 13, '#e8d6ae'); p.r(x + 4, 74, 8, 7, ['#4a6a9a', '#c2703c', '#5a8a5a', '#8a4a8a'][(x >> 2) % 4]!); p.r(x + 5, 83, 6, 1, '#6e2a34'); }
  p.r(446, 66, 28, 30, '#2a1218');
  door(p, 452, 68, '#a8823a');

  // The bay and the old pier.
  bay(p, 522, 40, 118, FACADE_BOTTOM);
  p.r(522, 37, 118, 3, '#5f7f7c'); // the far shore
  for (let i = 0; i < 9; i++) p.r(526 + i * 13, 32 + ((i * 7) % 5), 7, 6, '#6f8f8c');
  const { x: px, w: pw, top } = PIER;
  p.r(px - 3, top + 6, 3, FACADE_BOTTOM - top - 6, '#1d4a5c'); // its shadow on the water
  p.r(px, top, pw, FACADE_BOTTOM - top, G.plank);
  for (let y = top; y < FACADE_BOTTOM; y += 5) {
    p.r(px, y + 4, pw, 1, G.plankDark);
    p.r(px, y, pw, 1, y % 3 ? G.plank : G.plankLight);
    for (let x = px + ((y * 7) % 40); x < px + pw; x += 40) p.r(x, y, 1, 4, G.plankDark);
  }
  // The rail along the side and the end, and an old ticket booth.
  for (let y = top; y < 92; y += 9) { p.r(px, y - 8, 3, 13, '#e8e0cc'); p.r(px + 2, y - 8, 1, 13, '#b8ae96'); }
  p.r(px, top - 7, 2, 50, '#f4eedd');
  for (let x = px; x < px + pw; x += 12) p.r(x, top - 10, 2, 13, '#e8e0cc');
  p.r(px, top - 10, pw, 2, '#f4eedd');
  p.r(px, top - 4, pw, 1, '#cfc6b0');
  p.box(606, 24, 28, 32, '#c65a48', P.ink);
  for (let x = 610; x < 634; x += 8) p.r(x, 25, 4, 30, '#efe3c2');
  p.r(603, 19, 34, 6, '#2f6a78');
  p.r(607, 14, 26, 5, '#3a7f8e');
  p.r(618, 9, 3, 5, '#e8c050');
  p.box(612, 34, 16, 12, '#26323a', P.ink);
  p.r(610, 46, 20, 2, '#efe3c2');
  // A coin telescope, looking out.
  p.r(570, 40, 2, 16, P.metalDark);
  p.box(565, 34, 12, 7, '#4a7a8a', P.ink);
  p.r(568, 56, 6, 2, P.metalDark);
  p.box(524, 55, 17, 11, '#1f3a48', '#e8e0cc');
  p.r(531, 66, 2, 30, '#8a8270');

  neon(p, false);
  stringLights(p, 168, 56, 60);

  ground(p, '#b3a797', '#9c9081', '#c4b9a9');
  for (const [x, y] of [[250, 118], [330, 126], [420, 116], [150, 130]] as const) p.r(x, y, 3, 1, '#e8dcc8'); // flyers and confetti
  for (const [x, y, c] of [[206, 124, '#ff7ac0'], [300, 114, '#5ac8d8'], [480, 128, '#e8b83a'], [392, 122, '#d8562e']] as const) p.r(x, y, 2, 2, c);
  for (let y = CURB_Y + 4; y < STREET_H - 2; y += 6) p.r(16, y, 24, 3, C.white);
}

function paintStripLit(p: Painter) {
  neon(p, true);
  // Windows, the taco counter, and light under the marquee.
  p.r(176, 74, 40, 10, '#6a4a1a');
  for (const x of [238, 318]) p.r(x, 52, 20, 32, '#5a1a30');
  p.r(406, 47, 110, 14, '#5a4a20');
  p.r(404, 66, 114, 28, '#4a2a10');
  p.r(357, 65, 22, 20, '#1a3a44');
  // Neon on the water.
  for (const [x, c] of [[526, '#5a1a40'], [532, '#1a4a5a'], [536, '#5a3a10']] as const) for (let y = 68; y < 95; y += 4) p.r(x, y, 4, 1, c);
}

function paintPalm(p: Painter) {
  // 36 × 62, in a square planter.
  for (let y = 14; y < 54; y += 3) { const x = 17 + Math.round((54 - y) / 22); p.r(x, y, 3, 3, '#9a7650'); p.r(x, y + 2, 3, 1, '#7a5a3a'); }
  const frond = (dx: number, dy: number, len: number, c: string) => {
    for (let i = 0; i < len; i++) p.r(20 + Math.round(dx * i), 12 + Math.round(dy * i + (i * i) / 26), 3, 2, c);
  };
  frond(-1, -0.45, 17, P.leafDark);
  frond(0.9, -0.45, 15, P.leafDark);
  frond(-1, 0.05, 16, P.leaf);
  frond(0.95, 0.1, 15, P.leaf);
  frond(-0.55, -0.7, 13, '#58a868');
  frond(0.45, -0.7, 14, '#58a868');
  p.r(18, 13, 3, 3, '#8a5a2a');
  p.r(22, 14, 2, 3, '#8a5a2a');
  p.box(11, 52, 16, 10, '#d8b890', P.ink);
  p.r(12, 53, 14, 2, '#4a3a2a');
}

function paintPlanter(p: Painter) {
  // 30 × 24: a clipped hedge in a steel box.
  p.box(1, 0, 28, 13, '#3f6b4c', P.ink);
  p.r(2, 1, 26, 3, '#558a62');
  for (let x = 5; x < 28; x += 6) p.r(x, 6, 2, 3, '#345a40');
  p.box(0, 11, 30, 13, '#8b959e', P.ink);
  p.r(1, 12, 28, 2, '#b4bdc5');
}

function paintSteelLamp(p: Painter) {
  // 10 × 56, like the other lamps but slimmer.
  p.r(1, 0, 8, 3, '#c9d2da');
  p.r(2, 3, 6, 1, '#e8f4ff');
  p.r(4, 3, 2, 50, '#8b959e');
  p.r(5, 3, 1, 50, '#b4bdc5');
  p.r(3, 52, 4, 4, '#6b757e');
}

function paintSteelBench(p: Painter) {
  p.box(0, 3, 30, 5, G.stoneLight, '#6b757e');
  p.r(1, 6, 28, 1, G.stoneDark);
  p.r(3, 8, 3, 5, '#6b757e');
  p.r(24, 8, 3, 5, '#6b757e');
}

/** The festival stage at the end of the pier. 100 × 64, and its bottom edge is the front of the stage. */
function paintFestivalStage(p: Painter) {
  // Back wall with a sunrise, under a roof on two towers.
  p.r(12, 12, 76, 38, '#1f1a34');
  for (let i = 0; i < 5; i++) p.r(24 + i * 5, 18 + i * 5, 52 - i * 10, 5, ['#ffc04a', '#ff8a4a', '#e85a7a', '#9a4ac8', '#4a6ad8'][i]!);
  for (let x = 14; x < 86; x += 6) p.r(x, 42 + ((x >> 1) % 2), 4, 2, '#4ae8ff');
  for (const x of [6, 88]) { p.r(x, 4, 6, 52, '#8f959e'); for (let y = 6; y < 54; y += 6) { p.r(x + 1, y, 4, 1, '#5b616a'); p.r(x + 1 + (y % 4), y + 2, 1, 2, '#5b616a'); } }
  p.box(2, 2, 96, 9, '#2a2838', P.ink);
  p.r(3, 3, 94, 1, '#5a5670');
  drawTextCentered(p, 50, 4, FESTIVAL.name, '#ffd98a');
  for (let x = 14; x < 88; x += 10) { p.box(x, 11, 5, 5, P.ink, '#4a4a56'); p.r(x + 1, 14, 3, 2, ['#ff5ac8', '#4ae8ff', '#ffc04a'][(x / 10 | 0) % 3]!); }
  // Speakers.
  for (const x of [0, 86]) for (let i = 0; i < 4; i++) { p.box(x, 18 + i * 8, 14, 9, '#17161c', '#3a3a44'); p.r(x + 3, 20 + i * 8, 3, 4, '#555a64'); p.r(x + 8, 20 + i * 8, 3, 4, '#555a64'); }
  // The deck.
  p.r(0, 48, 100, 8, '#4a4458');
  for (let y = 50; y < 56; y += 3) p.r(0, y, 100, 1, '#3a3548');
  p.box(0, 55, 100, 9, '#17161c', P.ink);
  p.r(1, 56, 98, 1, '#ffc04a');
  for (let x = 4; x < 98; x += 8) p.r(x, 59, 4, 3, '#2c2a36');
}

/** Light from the festival stage, over the pier and the pavement. Covers 40 px either side of the stage. */
function paintFestivalBeams(p: Painter) {
  for (let i = 0; i < 8; i++) {
    const from = 57 + i * 10;
    const to = from + (i < 4 ? -1 : 1) * (14 + ((i * 11) % 26));
    const bottom = 128 - (i % 3) * 12;
    for (let y = 12; y < bottom; y += 2) {
      const t = (y - 12) / (bottom - 12);
      const half = 1 + 11 * t;
      p.r(Math.round(from + (to - from) * t - half), y, Math.round(half * 2), 2, ['#2a1026', '#0c262c', '#2c220e'][i % 3]!);
    }
  }
  for (let y = 10; y < 54; y += 2) p.r(90 - 4 - (y >> 2), y, 8 + (y >> 1), 2, '#2e2a20');
}

export function registerEmpireStreetArt(scene: Phaser.Scene): void {
  registerCityArt(scene);
  register(scene, 'street-downtown', STREET_W, STREET_H, paintDowntown);
  register(scene, 'lit-downtown', STREET_W, FACADE_BOTTOM, paintDowntownLit);
  register(scene, 'street-strip', STREET_W, STREET_H, paintStrip);
  register(scene, 'lit-strip', STREET_W, FACADE_BOTTOM, paintStripLit);
  register(scene, 'palm', 40, 62, paintPalm);
  register(scene, 'planter', 30, 24, paintPlanter);
  register(scene, 'steel-lamp', 10, 56, paintSteelLamp);
  register(scene, 'steel-bench', 30, 13, paintSteelBench);
  register(scene, 'festival-stage', 100, 64, paintFestivalStage);
  register(scene, 'festival-beams', 180, 144, paintFestivalBeams);
  register(scene, 'sign-to-arts-west', 44, 40, paintSignpost('ARTS', true));
  register(scene, 'sign-to-strip', 44, 40, paintSignpost('STRIP', false));
  register(scene, 'sign-to-downtown-west', 44, 40, paintSignpost('DOWNTOWN', true));
}
