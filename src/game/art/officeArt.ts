import type Phaser from 'phaser';
import { paintCanvas, type Painter } from './painter';
import { P } from './palette';
import { register } from './cityArt';
import { registerOwnStudioArt, rug, shell } from './ownStudioArt';

/** Code-painted art for your floor in Harbor Tower: a glass wall over the bay, and a lot of quiet carpet. */

export const OFFICE = { w: 384, h: 232, door: 176, wall: 62, view: { x: 22, y: 8, w: 340, h: 48 } } as const;

/** The bay from up high. The same picture by day and by night, so one can fade into the other. */
function paintView(night: boolean) {
  const c = night
    ? { sky: ['#0e1430', '#141b3d', '#1c2448', '#2a2c52'], shore: '#161d33', shore2: '#1f2740', water: '#12203c', shine: '#2f4670', near: '#1a2236', roof: '#232c44', sail: '#8a94b8' }
    : { sky: ['#7fb2d2', '#94c2dc', '#aed2e4', '#cbe0e6'], shore: '#6f918e', shore2: '#86a6a2', water: '#3f86a0', shine: '#8cc4d2', near: '#8195a5', roof: '#a4b4c0', sail: '#f4f0e4' };
  return (p: Painter) => {
    const { w, h } = OFFICE.view;
    c.sky.forEach((s, i) => p.r(0, i * 5, w, 6, s));
    if (night) {
      for (let i = 0; i < 40; i++) p.r((i * 83) % w, (i * 7) % 15, 1, 1, i % 3 ? '#6a74a0' : '#e8e2c8');
      p.r(262, 4, 7, 7, '#f0e8c8'); p.r(260, 3, 6, 6, c.sky[0]!); // moon
    } else { p.r(60, 5, 34, 2, '#e8f2f4'); p.r(52, 7, 28, 2, '#e8f2f4'); p.r(230, 9, 40, 2, '#dcecf0'); }
    // Hills across the water.
    for (let x = 0; x < w; x += 4) { const y = 17 - Math.round(3 * Math.sin(x / 37) + 2 * Math.sin(x / 13)); p.r(x, y, 4, 22 - y, c.shore2); }
    p.r(0, 20, w, 2, c.shore);
    p.r(0, 22, w, h - 22, c.water);
    for (let y = 24, i = 0; y < h; y += 3, i++) for (let x = (i * 37) % 29; x < w; x += 29) p.r(x, y, 4 + i, 1, c.shine);
    if (night) {
      for (let x = 3; x < w; x += 9) p.r(x, 19 + (x % 2), 1, 1, x % 4 ? '#ffd98a' : '#ff8a6a');
      for (let i = 0; i < 8; i++) p.r(264 + ((i * 5) % 7) - 3, 24 + i * 3, 5 - (i >> 1), 1, '#b8b498'); // moonlight
    }
    // The old pier and a couple of sails.
    p.r(196, 32, 52, 3, night ? '#3a3448' : '#a08060');
    for (let x = 198; x < 248; x += 6) p.r(x, 35, 1, 4, night ? '#2a2638' : '#6c4f37');
    p.r(238, 27, 7, 5, night ? '#4a3a48' : '#c65a48');
    if (night) { for (let x = 198; x < 246; x += 5) p.r(x, 31, 2, 1, ['#ff5ac8', '#4ae8ff', '#ffc04a'][x % 3]!); for (let i = 0; i < 6; i++) p.r(200 + i * 7, 37 + (i % 3) * 2, 3, 1, ['#6a2a5a', '#1f5a6a', '#6a5020'][i % 3]!); }
    for (const [x, y] of [[96, 27], [136, 33]] as const) { p.r(x, y - 6, 1, 6, c.sail); for (let i = 0; i < 5; i++) p.r(x + 1, y - 5 + i, i + 1, 1, c.sail); p.r(x - 3, y, 9, 1, night ? '#5a6488' : '#7a4a3a'); }
    // Rooftops right below.
    for (const [x, bw, bh] of [[0, 34, 17], [36, 26, 11], [66, 20, 6], [270, 24, 8], [298, 22, 15], [322, 18, 21]] as const) {
      p.r(x, h - bh, bw, bh, c.near);
      p.r(x, h - bh, bw, 2, c.roof);
      for (let yy = h - bh + 4; yy < h - 1; yy += 4) for (let xx = x + 3; xx < x + bw - 2; xx += 5) p.r(xx, yy, 2, 2, night ? ((xx * 7 + yy) % 5 < 2 ? '#ffd070' : '#101828') : '#5a7488');
    }
    // The window frame.
    for (let x = 0; x <= w; x += 68) p.r(Math.min(x, w - 3), 0, 3, h, '#2b3440');
    p.r(0, 0, w, 1, '#2b3440');
    p.r(0, h - 2, w, 2, '#2b3440');
  };
}

function paintOffice(p: Painter) {
  const { w, h, door, wall, view } = OFFICE;
  // Large pale tiles.
  p.r(0, 0, w, h, '#7f868d');
  for (let y = wall; y < h; y += 24) for (let x = 16; x < w; x += 24) {
    p.r(x, y, 23, 23, ((x + y) / 8) % 2 ? '#8a9198' : '#868d94');
    p.r(x, y, 23, 1, '#959ca3');
  }
  // Light from the window on the floor.
  for (let x = 28; x < w - 30; x += 68) for (let i = 0; i < 14; i++) p.r(x - i, wall + 2 + i * 2, 58, 2, '#ffffff12');
  rug(p, 144, 72, 96, 62, '#24384c', '#6d9ab8');
  rug(p, 24, 142, 124, 66, '#2f3640', '#8a95a0');
  p.r(0, 0, w, wall, '#d5d9dc');
  p.r(0, wall - 5, w, 5, '#4a545e');
  p.r(0, wall - 6, w, 1, '#b8bec4');
  p.ctx.drawImage(paintCanvas(view.w, view.h, paintView(false)), view.x, view.y);
  shell(p, w, h, door);
}

function paintEmpireDesk(p: Painter) {
  // 76 × 36: glass and walnut, one big screen.
  p.box(0, 14, 76, 10, '#7a5238', P.ink);
  p.r(1, 15, 74, 1, '#a3734f');
  p.box(0, 23, 76, 12, '#5a3a28', P.ink);
  p.r(6, 26, 64, 1, '#c89a4a');
  p.box(24, 0, 30, 16, '#22242e', P.ink);
  p.r(26, 2, 26, 11, P.screen);
  for (let i = 0; i < 7; i++) p.r(28 + i * 3, 11 - [2, 3, 3, 5, 4, 6, 8][i]!, 2, [2, 3, 3, 5, 4, 6, 8][i]!, i > 4 ? P.amber : P.screenGlow);
  p.r(36, 15, 6, 2, P.metalDark);
  p.box(5, 11, 12, 7, P.white, '#8a8a92');
  p.r(7, 13, 8, 1, '#8a8a92'); p.r(7, 15, 6, 1, '#8a8a92');
  p.r(62, 7, 7, 3, P.amber); p.r(65, 10, 1, 7, P.metalDark); p.r(63, 17, 6, 1, P.metalDark);
}

function paintExecChair(p: Painter) {
  // 20 × 24: your chair, facing the room. The desk hides the rest.
  p.box(2, 0, 16, 18, '#6e2a2e', P.ink);
  p.r(4, 2, 12, 1, '#a0484a');
  p.r(9, 4, 1, 11, '#55201f');
  p.box(0, 11, 4, 10, '#2c2a33', P.ink);
  p.box(16, 11, 4, 10, '#2c2a33', P.ink);
}

/** A director's desk: bare (0), or somebody's (1). 48 × 32 */
function paintDirectorDesk(level: number) {
  return (p: Painter) => {
    p.box(0, 12, 48, 11, '#c9ced2', P.ink);
    p.r(1, 13, 46, 1, '#e6e9eb');
    p.box(0, 22, 48, 9, '#98a1a9', P.ink);
    p.box(31, 24, 13, 5, '#b4bbc1', '#7d868e');
    if (!level) return;
    p.box(15, 2, 18, 12, '#2c2a33', P.ink);
    p.r(17, 4, 14, 7, P.screen);
    p.r(18, 5, 7, 1, P.amber); p.r(18, 7, 11, 1, P.screenGlow); p.r(18, 9, 8, 1, '#4f7fa8');
    p.box(3, 14, 9, 6, P.white, '#8a8a92');
    p.r(5, 16, 5, 1, '#8a8a92');
    p.r(37, 9, 5, 6, '#d8432b'); p.r(42, 10, 1, 3, '#d8432b'); // a mug
    p.box(14, 24, 14, 5, '#c89a4a', '#7a5a28'); // a name plate
  };
}

function paintFig(p: Painter) {
  // 20 × 36: a tall plant for a tall window.
  p.r(9, 12, 2, 14, P.woodDark);
  p.r(3, 2, 8, 7, P.leaf); p.r(9, 0, 8, 8, P.leafDark); p.r(1, 9, 8, 6, P.leafDark); p.r(11, 8, 8, 7, P.leaf); p.r(6, 13, 9, 5, P.leaf);
  p.r(5, 4, 3, 1, '#58a868'); p.r(13, 10, 3, 1, '#58a868');
  p.box(4, 24, 12, 12, '#e6e9eb', P.ink);
  p.r(12, 25, 3, 10, '#b4bbc1');
}

export function registerOfficeArt(scene: Phaser.Scene): void {
  registerOwnStudioArt(scene); // couch and low table
  register(scene, 'room-office', OFFICE.w, OFFICE.h, paintOffice);
  register(scene, 'office-night', OFFICE.view.w, OFFICE.view.h, paintView(true));
  register(scene, 'empire-desk', 76, 36, paintEmpireDesk);
  register(scene, 'exec-chair', 20, 24, paintExecChair);
  register(scene, 'director-desk-0', 48, 32, paintDirectorDesk(0));
  register(scene, 'director-desk-1', 48, 32, paintDirectorDesk(1));
  register(scene, 'fig', 20, 36, paintFig);
}
