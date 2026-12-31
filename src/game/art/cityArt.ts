import type Phaser from 'phaser';
import { paintCanvas, type Painter } from './painter';
import { P } from './palette';
import { drawTextCentered } from './pixelFont';

/**
 * Code-painted placeholder art for Bayport's streets: building fronts,
 * sidewalk, road and street furniture. Real art replaces this later
 * without changing the scenes.
 */
export const STREET_W = 640;
export const STREET_H = 192;
/** Building fronts end here; the sidewalk runs to the curb, then the road. */
export const FACADE_BOTTOM = 96;
export const CURB_Y = 144;

export const C = {
  brick: '#8a4a3a',
  brickDark: '#6e3a2e',
  brickLight: '#a05a48',
  stone: '#b8b2a2',
  stoneDark: '#99937f',
  plaster: '#d9cdb0',
  plasterDark: '#bfb294',
  glass: '#38506a',
  glassLight: '#6d8fb0',
  glassDark: '#26384c',
  frame: '#2b2a30',
  sidewalk: '#a8a69c',
  sidewalkSeam: '#918f85',
  sidewalkLight: '#b9b7ad',
  curb: '#d2d0c6',
  road: '#3c3b42',
  roadDark: '#323137',
  lane: '#e8d27a',
  white: '#ece9dc',
  mint: '#5fae9a',
  teal: '#2f7d78',
  navy: '#24304a',
  plum: '#5d3f6a',
  rust: '#b8582e',
  cream: '#efe3c2',
  black: '#1d1c22',
  shutter: '#7d8088',
  shutterDark: '#666870',
  grass: '#5d8a4a',
};

export function register(scene: Phaser.Scene, key: string, w: number, h: number, paint: (p: Painter) => void) {
  if (scene.textures.exists(key)) return;
  scene.textures.addCanvas(key, paintCanvas(w, h, paint));
}

// ---------- Building parts ----------

export function brickWall(p: Painter, x: number, y: number, w: number, h: number, base = C.brick, dark = C.brickDark) {
  p.r(x, y, w, h, base);
  for (let yy = y; yy < y + h; yy += 4) {
    p.r(x, yy + 3, w, 1, dark);
    const off = ((yy - y) / 4) % 2 ? 4 : 0;
    for (let xx = x + off; xx < x + w; xx += 8) p.r(xx, yy, 1, 3, dark);
  }
}

export function sidingWall(p: Painter, x: number, y: number, w: number, h: number, base: string, dark: string) {
  p.r(x, y, w, h, base);
  for (let yy = y + 3; yy < y + h; yy += 4) p.r(x, yy, w, 1, dark);
}

export function cornice(p: Painter, x: number, w: number, y: number, color: string) {
  p.r(x, y, w, 4, color);
  p.r(x, y + 4, w, 1, P.ink);
  p.r(x, y, w, 1, '#ffffff22');
}

export function window2(p: Painter, x: number, y: number, w = 12, h = 14, lit = false) {
  p.box(x, y, w, h, lit ? '#e8c46a' : C.glass, C.frame);
  if (!lit) {
    p.r(x + 2, y + 2, 2, h - 6, C.glassLight);
    p.r(x + 1, y + Math.floor(h / 2), w - 2, 1, C.frame);
  }
  p.r(x - 1, y + h, w + 2, 2, C.stone);
}

export function door(p: Painter, x: number, y: number, color: string, glass = true) {
  // 16 × 26, bottom at y + 26.
  p.r(x - 2, y - 2, 20, 28, C.stoneDark);
  p.box(x, y, 16, 26, color, P.ink);
  if (glass) {
    p.r(x + 3, y + 3, 10, 10, C.glass);
    p.r(x + 4, y + 4, 2, 6, C.glassLight);
  }
  p.r(x + 12, y + 15, 2, 2, P.amber);
  p.r(x - 2, y + 26, 20, 2, C.stone); // step
}

export function shopWindow(p: Painter, x: number, y: number, w: number, h: number, fill?: (p: Painter) => void) {
  p.box(x, y, w, h, C.glassDark, C.frame);
  p.r(x + 1, y + 1, w - 2, h - 2, C.glass);
  fill?.(p);
  for (let i = 0; i < 3; i++) p.r(x + 4 + i * 3, y + 3 + i * 2, 1, h - 10, '#ffffff30');
  p.r(x, y + h, w, 3, C.stoneDark);
}

export function awning(p: Painter, x: number, w: number, y: number, a: string, b: string) {
  for (let i = 0; i < w; i += 8) p.r(x + i, y, Math.min(8, w - i), 9, (i / 8) % 2 ? b : a);
  p.r(x, y + 9, w, 1, P.ink);
  for (let i = 0; i < w; i += 8) p.r(x + i + 1, y + 10, 6, 2, (i / 8) % 2 ? b : a);
}

export function sign(p: Painter, cx: number, y: number, text: string, bg: string, fg: string, scale = 1) {
  const w = text.length * 4 * scale + 6;
  const h = 5 * scale + 6;
  p.box(Math.round(cx - w / 2), y, w, h, bg, P.ink);
  drawTextCentered(p, cx, y + 3, text, fg, scale);
}

export function roofline(p: Painter, x: number, w: number, top: number) {
  p.r(x, top - 3, w, 3, P.capDark);
}

// ---------- Ground ----------

/** The sidewalk, curb and road. Other streets can bring their own paving. */
export function ground(p: Painter, slab: string = C.sidewalk, seam: string = C.sidewalkSeam, light: string = C.sidewalkLight, step = 16) {
  // Sidewalk slabs.
  p.r(0, FACADE_BOTTOM, STREET_W, CURB_Y - FACADE_BOTTOM, slab);
  for (let y = FACADE_BOTTOM; y < CURB_Y; y += 16) p.r(0, y, STREET_W, 1, seam);
  for (let x = 0; x < STREET_W; x += step) p.r(x, FACADE_BOTTOM, 1, CURB_Y - FACADE_BOTTOM, seam);
  for (let x = 4; x < STREET_W; x += 37) p.r(x, FACADE_BOTTOM + 5 + (x % 3) * 9, 2, 1, light);
  p.r(0, FACADE_BOTTOM, STREET_W, 2, '#00000030'); // shade at the wall
  // Curb and road.
  p.r(0, CURB_Y - 3, STREET_W, 3, C.curb);
  p.r(0, CURB_Y, STREET_W, STREET_H - CURB_Y, C.road);
  for (let x = 0; x < STREET_W; x += 5) p.r(x, CURB_Y + 2 + (x * 7) % 40, 1, 1, C.roadDark);
  p.r(0, CURB_Y, STREET_W, 2, C.roadDark);
  for (let x = 6; x < STREET_W; x += 32) p.r(x, CURB_Y + 23, 16, 2, C.lane);
}

function sky(p: Painter) {
  p.r(0, 0, STREET_W, FACADE_BOTTOM, '#4a6a8a');
}

// ---------- Eastside ----------

function paintEastside(p: Painter) {
  sky(p);
  // Alley fence on the far left.
  p.r(0, 40, 32, 56, '#5a5550');
  for (let x = 2; x < 32; x += 5) p.r(x, 40, 2, 56, '#6b665f');
  p.r(0, 52, 32, 1, '#3e3a36');
  p.r(0, 80, 32, 1, '#3e3a36');

  // Your building: four-storey brick walk-up. Door at x 104-120.
  roofline(p, 32, 160, 8);
  brickWall(p, 32, 8, 160, 88);
  cornice(p, 30, 164, 8, C.stone);
  for (const y of [18, 42]) for (let x = 44; x < 184; x += 24) window2(p, x, y, 12, 14, (x + y) % 3 === 0);
  window2(p, 44, 66);
  window2(p, 164, 66);
  door(p, 104, 68, '#3d5a7a');
  sign(p, 112, 58, 'BAYVIEW', C.cream, P.ink);
  p.r(136, 72, 10, 14, '#c9c3b0'); // mailboxes
  for (let yy = 74; yy < 86; yy += 4) p.r(137, yy, 8, 2, '#9a9480');

  // Laundromat.
  roofline(p, 192, 96, 30);
  sidingWall(p, 192, 30, 96, 66, '#7a9a8a', '#688878');
  cornice(p, 192, 96, 30, '#4e6a5e');
  sign(p, 240, 38, 'WASH N FOLD', C.white, C.teal);
  shopWindow(p, 200, 54, 52, 32, (pp) => {
    for (let i = 0; i < 3; i++) { pp.box(204 + i * 16, 62, 12, 16, C.white, C.frame); pp.r(207 + i * 16, 66, 6, 6, C.glassLight); }
  });
  door(p, 262, 68, '#4e6a5e');

  // Kwik Mart: corner store with a striped awning. Door at x 336-352.
  roofline(p, 288, 112, 26);
  brickWall(p, 288, 26, 112, 70, '#9a6a4a', '#7c5238');
  cornice(p, 288, 112, 26, '#5e3e2a');
  sign(p, 344, 33, 'KWIK MART', '#d8432b', C.white);
  awning(p, 292, 104, 48, '#d8432b', C.white);
  shopWindow(p, 294, 62, 38, 24, (pp) => {
    for (let i = 0; i < 4; i++) pp.r(298 + i * 8, 70, 5, 8, ['#e0b040', '#6ab04c', '#e06040', '#4a8ad8'][i]!);
    drawTextCentered(pp, 313, 64, 'OPEN', '#ff6a4a');
  });
  shopWindow(p, 358, 62, 38, 24, (pp) => {
    pp.r(362, 70, 30, 2, C.cream);
    drawTextCentered(pp, 377, 74, 'ATM', C.white);
  });
  door(p, 336, 68, '#2f2a2a');

  // Empty unit with a shutter, then an apartment block with a mural.
  roofline(p, 400, 80, 34);
  sidingWall(p, 400, 34, 80, 62, C.plaster, C.plasterDark);
  sign(p, 440, 42, 'FOR LEASE', C.white, P.ink);
  p.box(408, 56, 64, 38, C.shutter, P.ink);
  for (let y = 59; y < 94; y += 3) p.r(409, y, 62, 1, C.shutterDark);
  drawTextCentered(p, 440, 72, 'TAG', '#d84a8a', 2);

  roofline(p, 480, 80, 14);
  brickWall(p, 480, 14, 80, 82, '#6e5a6a', '#584656');
  cornice(p, 480, 80, 14, '#3e3242');
  // Mural: a big amber record.
  p.r(492, 30, 56, 52, '#2a2440');
  p.r(504, 38, 32, 36, P.ink);
  p.r(500, 42, 40, 28, P.ink);
  p.r(514, 50, 12, 12, P.amber);
  p.r(518, 54, 4, 4, P.ink);
  drawTextCentered(p, 520, 76, 'EASTSIDE', P.amber);

  // Empty lot to the east, toward Midtown.
  p.r(560, 52, 80, 44, '#6f7a56');
  for (let x = 560; x < 640; x += 6) p.r(x, 52, 1, 44, '#5f6a48');
  p.r(560, 50, 80, 3, '#8a8a8a');
  for (let x = 562; x < 640; x += 10) p.r(x, 44, 2, 52, '#8a8a8a');

  ground(p);
  // Crosswalk toward the east end.
  for (let y = CURB_Y + 4; y < STREET_H - 2; y += 6) p.r(600, y, 24, 3, C.white);
}

// ---------- Midtown ----------

function paintMidtown(p: Painter) {
  sky(p);
  // Pocket park on the west end (toward Eastside).
  p.r(0, 60, 80, 36, C.grass);
  for (let x = 2; x < 80; x += 7) p.r(x, 62 + (x % 5), 2, 2, '#6f9e5a');
  p.r(0, 56, 80, 4, '#3e3a36');
  for (let x = 0; x < 80; x += 6) p.r(x, 50, 2, 8, '#3e3a36');

  // Noise Depot: big glass-fronted music store. Door at x 144-160.
  roofline(p, 80, 144, 20);
  sidingWall(p, 80, 20, 144, 76, '#3a3a46', '#30303a');
  cornice(p, 80, 144, 20, '#22222a');
  sign(p, 152, 28, 'NOISE DEPOT', P.amber, P.ink, 2);
  shopWindow(p, 88, 52, 50, 34, (pp) => {
    // Guitars and a keyboard on display.
    pp.r(96, 58, 3, 18, '#c08040'); pp.r(94, 70, 7, 8, '#c08040');
    pp.r(108, 58, 3, 18, '#d8432b'); pp.r(106, 70, 7, 8, '#d8432b');
    pp.box(116, 74, 18, 6, C.white, P.ink);
  });
  shopWindow(p, 166, 52, 50, 34, (pp) => {
    pp.box(172, 60, 12, 20, P.ink, P.ink); pp.r(175, 64, 6, 6, '#555'); pp.r(175, 72, 6, 6, '#555');
    pp.box(198, 60, 12, 20, P.ink, P.ink); pp.r(201, 64, 6, 6, '#555'); pp.r(201, 72, 6, 6, '#555');
    drawTextCentered(pp, 191, 56, 'SALE', '#ff6a4a');
  });
  door(p, 144, 68, '#1d1c22');

  // Grindhouse Café. Door at x 264-280.
  roofline(p, 224, 96, 28);
  brickWall(p, 224, 28, 96, 68, '#7a5a40', '#634830');
  cornice(p, 224, 96, 28, '#4a3424');
  sign(p, 272, 34, 'GRINDHOUSE', C.cream, '#4a3424');
  awning(p, 228, 88, 48, '#2f6a5a', C.cream);
  shopWindow(p, 230, 62, 30, 24, (pp) => { pp.r(236, 76, 6, 4, C.white); pp.r(248, 76, 6, 4, C.white); pp.r(237, 74, 4, 2, '#7a4a2a'); });
  shopWindow(p, 286, 62, 30, 24, (pp) => drawTextCentered(pp, 301, 70, 'COFFEE', C.cream));
  door(p, 264, 68, '#3a5a4a');

  // Vinyl shop (closed for now).
  roofline(p, 320, 80, 34);
  sidingWall(p, 320, 34, 80, 62, C.plum, '#4c3358');
  sign(p, 360, 42, 'WAX RECORDS', C.cream, C.plum);
  shopWindow(p, 328, 58, 64, 28, (pp) => {
    for (let i = 0; i < 4; i++) { pp.r(334 + i * 14, 64, 11, 11, P.ink); pp.r(338 + i * 14, 68, 3, 3, ['#d8432b', P.amber, C.mint, C.white][i]!); }
    drawTextCentered(pp, 360, 78, 'CLOSED', '#ff6a4a');
  });

  // Glass office block.
  roofline(p, 400, 112, 2);
  p.r(400, 2, 112, 94, '#5a7088');
  for (let y = 6; y < 90; y += 12) for (let x = 404; x < 508; x += 13) p.box(x, y, 11, 9, '#7a9ab8', '#46586c');
  p.r(440, 70, 32, 26, '#2f3a48');
  p.r(442, 72, 13, 24, C.glass);
  p.r(457, 72, 13, 24, C.glass);

  // Midtown Sound, the recording studio.
  roofline(p, 512, 128, 24);
  brickWall(p, 512, 24, 128, 72, '#4a4a52', '#3c3c44');
  cornice(p, 512, 128, 24, '#2a2a30');
  sign(p, 576, 32, 'MIDTOWN SOUND', P.red, C.white, 2);
  for (const x of [522, 600]) {
    shopWindow(p, x, 58, 30, 26, (pp) => {
      // A level meter in neon.
      for (let i = 0; i < 6; i++) {
        const h = [6, 12, 9, 16, 7, 11][x === 522 ? i : 5 - i]!;
        pp.r(x + 4 + i * 4, 80 - h, 2, h, i % 2 ? P.amber : '#ff6a4a');
      }
    });
  }
  door(p, 568, 68, '#2a2a30', false);
  p.box(573, 73, 6, 5, '#ff6a4a', P.ink); // the red light: recording

  ground(p);
  for (let y = CURB_Y + 4; y < STREET_H - 2; y += 6) p.r(16, y, 24, 3, C.white);
}

// ---------- Arts District ----------

function rollerDoor(p: Painter, x: number, y: number, w: number, h: number) {
  p.box(x, y, w, h, C.shutter, P.ink);
  for (let yy = y + 3; yy < y + h - 4; yy += 3) p.r(x + 1, yy, w - 2, 1, C.shutterDark);
  for (let xx = x + 1; xx < x + w - 1; xx += 8) p.r(xx, y + h - 5, 4, 4, '#d9a93a'); // hazard stripe
}

/** Tall factory window with small panes; some lit from inside. */
function factoryWindow(p: Painter, x: number, y: number, w: number, h: number, lit = false) {
  p.r(x - 1, y - 2, w + 2, 2, C.stoneDark);
  p.box(x, y, w, h, lit ? '#e8c46a' : C.glass, C.frame);
  if (!lit) for (let i = 0; i < 3; i++) p.r(x + 3 + i * 5, y + 2 + i * 2, 2, h - 9, C.glassLight);
  for (let xx = x + 5; xx < x + w - 2; xx += 5) p.r(xx, y, 1, h, C.frame);
  for (let yy = y + 5; yy < y + h - 2; yy += 5) p.r(x, yy, w, 1, C.frame);
  p.r(x - 1, y + h, w + 2, 2, C.stone);
}

/** Bulbs on a sagging wire. */
export function stringLights(p: Painter, x: number, w: number, y: number) {
  for (let i = 0; i <= w; i++) {
    const t = (i / w) * 2 - 1;
    const yy = y + Math.round((1 - t * t) * 7);
    p.r(x + i, yy, 1, 1, P.ink);
    if (i % 8 === 4) {
      p.r(x + i, yy + 1, 2, 2, ['#ffd98a', '#ff8a5a', '#8fe0c8'][(i >> 3) % 3]!);
      p.r(x + i, yy + 1, 1, 1, '#fff4d0');
    }
  }
}

function paintArts(p: Painter) {
  sky(p);
  // Garden wall with a mural, toward Midtown.
  brickWall(p, 0, 48, 76, 48, '#7c4c58', '#643c48');
  p.r(0, 45, 76, 3, C.stone);
  p.r(6, 54, 64, 36, '#1f2f4a');
  for (let i = 0; i < 5; i++) p.r(10 + i * 4, 58 + i * 4, 56 - i * 8, 4, ['#ffb347', '#ff7a4a', '#d84a7a', '#8a4ac8', '#4a6ad8'][i]!); // a setting sun
  for (let x = 6; x < 70; x += 8) p.r(x, 82 + ((x >> 3) % 2) * 2, 8, 6, '#2f7d78');
  drawTextCentered(p, 38, 84, 'MAKE NOISE', C.cream);

  // Keystone Realty. Door at x 128-144.
  roofline(p, 76, 92, 32);
  sidingWall(p, 76, 32, 92, 64, '#e0d2ae', '#c8b992');
  cornice(p, 76, 92, 32, '#24504a');
  sign(p, 122, 40, 'KEYSTONE REALTY', '#24504a', '#f2e2b8');
  shopWindow(p, 82, 56, 40, 30, (pp) => {
    for (let i = 0; i < 6; i++) { pp.r(86 + (i % 3) * 12, 60 + Math.floor(i / 3) * 12, 9, 8, C.white); pp.r(87 + (i % 3) * 12, 61 + Math.floor(i / 3) * 12, 7, 4, ['#8a5646', '#4a5168', '#a05a44'][i % 3]!); }
  });
  door(p, 128, 68, '#24504a');
  window2(p, 150, 62, 12, 18);

  // The Loading Dock: a low shed with a roller door. Door at x 232-248.
  roofline(p, 168, 92, 46);
  brickWall(p, 168, 46, 92, 50, '#9a6048', '#7c4c38');
  p.r(166, 42, 96, 5, '#5a5d64');
  for (let x = 168; x < 262; x += 6) p.r(x, 42, 1, 5, '#45484f');
  rollerDoor(p, 176, 60, 46, 36);
  drawTextCentered(p, 199, 73, 'DOCK 4', C.white);
  p.r(172, 90, 3, 6, '#d9a93a');
  p.r(223, 90, 3, 6, '#d9a93a');
  door(p, 232, 68, '#5a5d64', false);
  p.r(236, 72, 8, 4, C.glass);

  // The Brickhouse: two floors of arched windows. Door at x 316-332.
  roofline(p, 260, 128, 16);
  brickWall(p, 260, 16, 128, 80, '#a8553e', '#86402e');
  cornice(p, 260, 128, 16, C.stone);
  p.r(260, 54, 128, 2, C.stone);
  for (const x of [268, 292, 340, 364]) factoryWindow(p, x, 28, 16, 20, x === 292 || x === 364);
  for (const x of [266, 288, 344, 366]) factoryWindow(p, x, 62, 17, 22, x === 288);
  drawTextCentered(p, 324, 30, 'BRICK', '#d9a890'); // old painted lettering
  drawTextCentered(p, 324, 38, 'HOUSE', '#d9a890');
  p.r(310, 60, 28, 6, C.stone);
  door(p, 316, 68, '#2f4a42');

  // Gallery: a white cube with one painting per window. Closed for now.
  roofline(p, 388, 64, 38);
  p.r(388, 38, 64, 58, '#e6e4dc');
  p.r(388, 38, 64, 3, '#c8c6be');
  p.r(388, 92, 64, 4, '#c8c6be');
  drawTextCentered(p, 420, 46, 'GALLERY 9', P.ink);
  for (const [i, x] of [394, 423].entries()) {
    p.box(x, 56, 23, 28, '#f6f4ee', C.frame);
    p.box(x + 5, 61, 13, 14, i ? '#2a2440' : '#e8b83a', P.ink);
    p.r(x + 8, 64, 7, 4, i ? '#ff7a4a' : '#d8432b');
    p.r(x + 9, 69, 5, 3, i ? '#7fd1c4' : '#24304a');
  }

  // The Foundry: the big one, with a sawtooth roof and a chimney. Door at x 536-552.
  p.r(606, 0, 14, 22, '#6e4038');
  p.r(604, 0, 18, 3, '#8a5248');
  for (let x = 452; x < 632; x += 30) {
    for (let i = 0; i < 12; i++) p.r(x + i * 2, 18 - i, 30 - i * 2, 1, '#3f4658');
    p.r(x + 22, 8, 7, 9, '#9ac0d8');
    p.r(x + 25, 8, 1, 9, C.frame);
  }
  brickWall(p, 452, 18, 188, 78, '#565d74', '#454b60');
  cornice(p, 452, 188, 18, '#c89a4a');
  for (let x = 460; x < 630; x += 30) if (x < 510 || x > 550) factoryWindow(p, x, 32, 22, 50, x === 490 || x === 580);
  drawTextCentered(p, 544, 32, 'FOUNDRY', '#c89a4a');
  p.r(518, 60, 52, 5, '#c89a4a');
  p.r(518, 65, 52, 1, P.ink);
  p.r(526, 66, 36, 30, '#3a4054');
  door(p, 536, 68, '#c89a4a');

  // Lights over the pavement.
  stringLights(p, 168, 92, 50);
  stringLights(p, 388, 64, 50);

  ground(p);
  // Paint splashes and a chalk record on the pavement.
  for (const [x, y, c] of [[212, 118, '#d84a7a'], [216, 121, '#d84a7a'], [348, 124, '#4a8ad8'], [352, 121, '#4a8ad8'], [486, 116, '#e8b83a'], [491, 119, '#e8b83a'], [276, 128, '#5fae9a']] as const) p.r(x, y, 3, 2, c);
  for (let y = CURB_Y + 4; y < STREET_H - 2; y += 6) p.r(16, y, 24, 3, C.white);
}

/** A board over a studio door: "FOR RENT", or your studio's name once it's yours. */
export const siteSign = (text: string, mine: boolean): HTMLCanvasElement => {
  const w = text.length * 4 + 7;
  return paintCanvas(w, 11, (p) => {
    p.box(0, 0, w, 11, mine ? P.ink : C.white, mine ? P.amber : P.ink);
    drawTextCentered(p, w / 2, 3, text, mine ? P.amber : '#b03a28');
  });
};

// ---------- Street furniture ----------

function paintLamp(p: Painter) {
  // 10 × 56: post with a lamp head at the top.
  p.box(1, 0, 8, 5, P.ink, P.ink);
  p.r(2, 4, 6, 2, '#ffe6a0');
  p.r(4, 6, 2, 46, '#3a3e46');
  p.r(5, 6, 1, 46, '#555a64');
  p.r(2, 52, 6, 4, '#2a2d33');
}

function paintTree(p: Painter) {
  // 28 × 44: street tree in a planter.
  p.r(12, 22, 4, 16, P.woodDark);
  p.r(4, 2, 20, 18, P.leaf);
  p.r(0, 8, 28, 12, P.leaf);
  p.r(6, 0, 16, 4, P.leaf);
  p.r(3, 14, 22, 8, P.leafDark);
  for (let i = 0; i < 6; i++) p.r(4 + i * 4, 4 + (i % 3) * 4, 2, 2, '#58a868');
  p.box(6, 36, 16, 8, '#6e6a60', P.ink);
  p.r(7, 37, 14, 2, '#4a3a2a');
}

function paintBusStop(p: Painter) {
  // 40 × 44: shelter with a bench and a sign post.
  p.r(0, 0, 32, 3, P.ink);
  p.r(1, 1, 30, 1, '#5a6470');
  p.box(1, 3, 30, 24, '#7fa0b880', '#46586c'); // back glass
  p.r(3, 6, 12, 14, '#2a3a50');
  drawTextCentered(p, 9, 8, 'BUS', P.amber);
  p.r(5, 14, 8, 1, C.white);
  p.r(5, 16, 6, 1, C.white);
  p.box(4, 26, 24, 5, P.wood, P.ink); // bench
  p.r(6, 31, 2, 5, P.metalDark);
  p.r(24, 31, 2, 5, P.metalDark);
  p.r(1, 27, 2, 13, P.metalDark);
  p.r(29, 27, 2, 13, P.metalDark);
  // Sign post.
  p.r(35, 6, 2, 38, P.metalDark);
  p.box(31, 0, 10, 10, '#2f6ad8', P.ink);
  drawTextCentered(p, 36, 3, 'B', C.white);
}

function paintTrash(p: Painter) {
  p.box(0, 2, 10, 14, '#3e5a4a', P.ink);
  p.r(0, 0, 10, 3, '#2e4a3a');
  for (let y = 5; y < 15; y += 3) p.r(1, y, 8, 1, '#2e4a3a');
}

function paintHydrant(p: Painter) {
  p.r(2, 0, 4, 2, '#a02818');
  p.box(1, 2, 6, 10, '#d8432b', P.ink);
  p.r(0, 5, 8, 2, '#a02818');
}

function paintBench(p: Painter) {
  p.box(0, 0, 28, 5, P.wood, P.ink);
  p.box(0, 5, 28, 4, P.woodLight, P.ink);
  p.r(2, 9, 2, 4, P.metalDark);
  p.r(24, 9, 2, 4, P.metalDark);
}

export function paintSignpost(text: string, arrowLeft: boolean) {
  return (p: Painter) => {
    // 44 × 40
    p.r(21, 10, 2, 30, P.metalDark);
    p.box(0, 0, 44, 11, '#2f7d4a', C.white);
    drawTextCentered(p, 22, 3, arrowLeft ? `< ${text}` : `${text} >`, C.white);
  };
}

function paintCar(color: string, shade: string) {
  return (p: Painter) => {
    // 40 × 20 side view, facing right.
    p.r(4, 16, 32, 3, '#00000040');
    p.box(1, 7, 38, 10, color, P.ink);
    p.box(9, 1, 20, 8, color, P.ink);
    p.r(11, 3, 7, 5, C.glassLight);
    p.r(20, 3, 7, 5, C.glassLight);
    p.r(2, 12, 36, 1, shade);
    p.r(36, 9, 2, 2, '#ffe6a0');
    p.r(2, 9, 2, 2, '#d8432b');
    p.box(6, 14, 7, 6, P.ink, P.ink);
    p.box(27, 14, 7, 6, P.ink, P.ink);
    p.r(8, 16, 3, 2, P.metal);
    p.r(29, 16, 3, 2, P.metal);
  };
}

/**
 * Both streets side by side at night, for the title screen: stars, everything
 * darkened, lamps lit in stepped pools of light, and a few windows still on.
 */
export function paintNightStreet(): HTMLCanvasElement {
  const W = STREET_W * 2;
  return paintCanvas(W, STREET_H, (p) => {
    const { ctx } = p;
    const add = (w: number, h: number, paint: (p: Painter) => void, x: number, y: number) => ctx.drawImage(paintCanvas(w, h, paint), x, y);
    add(STREET_W, STREET_H, paintEastside, 0, 0);
    add(STREET_W, STREET_H, paintMidtown, STREET_W, 0);
    const base = CURB_Y - 2;
    for (const x of [172, 470, 770, 1080]) add(28, 44, paintTree, x, base - 44);
    add(42, 44, paintBusStop, 1010, base - 44);
    add(10, 16, paintTrash, 300, base - 16);
    add(8, 12, paintHydrant, 404, base - 12);
    const lamps = [60, 236, 380, 560, 736, 900, 1070, 1230];
    for (const x of lamps) add(10, 56, paintLamp, x, base - 54);
    ctx.globalCompositeOperation = 'multiply';
    p.r(0, 0, W, STREET_H, '#3d4379');
    ctx.globalCompositeOperation = 'source-over';
    // Night sky with stars, wherever the daytime sky colour shows through.
    const img = ctx.getImageData(0, 0, W, FACADE_BOTTOM);
    const sky = [img.data[0], img.data[1], img.data[2]];
    for (let i = 0; i < img.data.length; i += 4) {
      if (img.data[i] !== sky[0] || img.data[i + 1] !== sky[1] || img.data[i + 2] !== sky[2]) continue;
      const n = (Math.imul((i >> 2) + 7, 2654435761) >>> 0) % 260;
      const c = n === 0 ? [232, 222, 190] : n === 1 ? [120, 122, 160] : [19, 18, 32];
      [img.data[i], img.data[i + 1], img.data[i + 2]] = c as [number, number, number];
    }
    ctx.putImageData(img, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (const x of lamps) {
      p.r(x + 1, base - 50, 8, 2, '#ffd98a');
      // Two nested cones, one pixel wider every other row, and a pool on the pavement.
      for (let y = 0; y < 46; y += 2) {
        const half = 5 + (y >> 2);
        p.r(x + 5 - half, base - 48 + y, half * 2, 2, '#1c1409');
        p.r(x + 5 - (half >> 1), base - 48 + y, (half >> 1) * 2, 2, '#1c1409');
      }
      p.r(x - 19, base - 3, 48, 4, '#2b1f0e');
      p.r(x - 11, base - 2, 32, 2, '#2b1f0e');
    }
    for (const [x, y, w, h] of [[45, 19, 10, 12], [93, 43, 10, 12], [141, 19, 10, 12], [295, 63, 36, 22], [359, 63, 36, 22], [729, 53, 48, 32], [807, 53, 48, 32], [871, 63, 28, 22], [927, 63, 28, 22]]) p.r(x!, y!, w!, h!, '#4a3514');
    ctx.globalCompositeOperation = 'source-over';
  });
}
export const NIGHT_SKY = '#131220';
export const paintTaxi = () => paintCanvas(40, 20, paintCar('#c89a28', '#96701a'));

export const CAR_KEYS = ['car-red', 'car-blue', 'car-cream', 'car-green', 'car-taxi'] as const;

export function registerCityArt(scene: Phaser.Scene): void {
  register(scene, 'street-eastside', STREET_W, STREET_H, paintEastside);
  register(scene, 'street-midtown', STREET_W, STREET_H, paintMidtown);
  register(scene, 'street-arts', STREET_W, STREET_H, paintArts);
  register(scene, 'lamp', 10, 56, paintLamp);
  register(scene, 'tree', 28, 44, paintTree);
  register(scene, 'bus-stop', 42, 44, paintBusStop);
  register(scene, 'trash', 10, 16, paintTrash);
  register(scene, 'hydrant', 8, 12, paintHydrant);
  register(scene, 'bench', 28, 13, paintBench);
  register(scene, 'sign-to-midtown', 44, 40, paintSignpost('MIDTOWN', false));
  register(scene, 'sign-to-midtown-west', 44, 40, paintSignpost('MIDTOWN', true));
  register(scene, 'sign-to-arts', 44, 40, paintSignpost('ARTS', false));
  register(scene, 'sign-to-downtown', 44, 40, paintSignpost('DOWNTOWN', false));
  register(scene, 'sign-to-eastside', 44, 40, paintSignpost('EASTSIDE', true));
  register(scene, 'car-red', 40, 20, paintCar('#c8402a', '#9a2e1e'));
  register(scene, 'car-blue', 40, 20, paintCar('#3f6aa8', '#2e5080'));
  register(scene, 'car-cream', 40, 20, paintCar('#ddd3b4', '#b8ad8e'));
  register(scene, 'car-green', 40, 20, paintCar('#4a7a4a', '#365c36'));
  register(scene, 'car-taxi', 40, 20, paintCar('#e8b830', '#c09020'));
}
