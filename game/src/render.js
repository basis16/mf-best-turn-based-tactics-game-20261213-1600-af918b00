// Lanternfall Wardens — all canvas drawing: dusk sky-island board, vector unit
// silhouettes per class, range overlays, turn-order bar, side panel with combat
// preview, and overlays (title / intro / victory / defeat). No image assets.

import { COLS, ROWS, CLASSES } from './data.js';
import { terrainAt, key } from './board.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const BOARD_X = 28;
export const BOARD_Y = 122;
export const TILE = 62;
export const PANEL_X = 734;
export const PANEL_W = 518;

export const tileCenter = (col, row) => ({
  x: BOARD_X + col * TILE + TILE / 2,
  y: BOARD_Y + row * TILE + TILE / 2,
});

// Deterministic decoration hash so grass tufts and sparkles never flicker.
function hash(col, row, salt = 0) {
  let h = (col * 374761393 + row * 668265263 + salt * 974634211) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, { size = 15, colour = '#f4ead8', weight = 600, align = 'left', font = 'Georgia, "Times New Roman", serif' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

const UI_FONT = '"Segoe UI", system-ui, sans-serif';

// ---------------------------------------------------------------- background
function drawBackdrop(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#1b2340');
  sky.addColorStop(0.55, '#2c2a52');
  sky.addColorStop(1, '#45315e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (let i = 0; i < 90; i++) {
    const x = hash(i, 7) * VIEW_W;
    const y = hash(i, 13) * 300;
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(time / 1400 + i));
    ctx.fillStyle = '#ffeec2';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 7; i++) {
    const x = ((hash(i, 21) * VIEW_W + time / (60 + i * 17)) % (VIEW_W + 80)) - 40;
    const y = 36 + hash(i, 31) * 90 + Math.sin(time / 900 + i * 2) * 6;
    const glow = ctx.createRadialGradient(x, y, 1, x, y, 15);
    glow.addColorStop(0, 'rgba(255,196,92,0.55)');
    glow.addColorStop(1, 'rgba(255,196,92,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffdf9e';
    roundRect(ctx, x - 4, y - 6, 8, 12, 3); ctx.fill();
  }
  ctx.fillStyle = '#241b38';
  ctx.beginPath();
  ctx.moveTo(BOARD_X - 14, BOARD_Y + ROWS * TILE + 6);
  ctx.lineTo(BOARD_X + COLS * TILE + 14, BOARD_Y + ROWS * TILE + 6);
  ctx.lineTo(BOARD_X + COLS * TILE * 0.62, VIEW_H - 8);
  ctx.lineTo(BOARD_X + COLS * TILE * 0.3, VIEW_H - 8);
  ctx.closePath(); ctx.fill();
}

// ---------------------------------------------------------------- terrain
function drawTile(ctx, mission, col, row, time) {
  const x = BOARD_X + col * TILE;
  const y = BOARD_Y + row * TILE;
  const kind = mission.map[row][col];
  const even = (col + row) % 2 === 0;
  ctx.fillStyle = even ? '#4d7a52' : '#45704b';
  ctx.fillRect(x, y, TILE, TILE);
  ctx.strokeStyle = 'rgba(190,230,160,0.5)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    const gx = x + 8 + hash(col, row, i) * (TILE - 16);
    const gy = y + 12 + hash(col, row, i + 9) * (TILE - 18);
    ctx.beginPath();
    ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 6);
    ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 4, gy - 7);
    ctx.stroke();
  }
  if (kind === '~') {
    const pond = ctx.createLinearGradient(x, y, x, y + TILE);
    pond.addColorStop(0, '#3d7ea6'); pond.addColorStop(1, '#2a5d85');
    ctx.fillStyle = pond;
    roundRect(ctx, x + 2, y + 2, TILE - 4, TILE - 4, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(210,240,255,0.75)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = y + 18 + i * 22 + Math.sin(time / 700 + col + i) * 2;
      ctx.beginPath();
      ctx.moveTo(x + 12, wy);
      ctx.quadraticCurveTo(x + TILE / 2, wy - 6, x + TILE - 12, wy);
      ctx.stroke();
    }
  } else if (kind === 'T') {
    for (const [ox, oy, s] of [[18, 40, 1], [42, 44, 0.8], [30, 30, 0.65]]) {
      ctx.fillStyle = '#5a4030';
      ctx.fillRect(x + ox - 2.5 * s, y + oy, 5 * s, 10 * s);
      ctx.fillStyle = '#2c5a38';
      for (let layer = 0; layer < 3; layer++) {
        const w = (26 - layer * 6) * s;
        const ty = y + oy - layer * 11 * s;
        ctx.beginPath();
        ctx.moveTo(x + ox - w / 2, ty);
        ctx.lineTo(x + ox + w / 2, ty);
        ctx.lineTo(x + ox, ty - 16 * s);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,220,150,0.9)';
      ctx.beginPath(); ctx.arc(x + ox, y + oy - 34 * s, 2.2 * s, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === '^') {
    ctx.fillStyle = '#8a7a68';
    ctx.beginPath();
    ctx.moveTo(x + 6, y + TILE - 8); ctx.lineTo(x + 20, y + 26); ctx.lineTo(x + 34, y + 34);
    ctx.lineTo(x + 46, y + 18); ctx.lineTo(x + TILE - 6, y + TILE - 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a08b74';
    ctx.beginPath();
    ctx.moveTo(x + 20, y + 26); ctx.lineTo(x + 34, y + 34); ctx.lineTo(x + 46, y + 18); ctx.lineTo(x + 40, y + 40); ctx.lineTo(x + 26, y + 42);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 46, y + 18); ctx.lineTo(x + 46, y + 4); ctx.stroke();
    ctx.fillStyle = '#f2b04e';
    ctx.beginPath(); ctx.moveTo(x + 46, y + 4); ctx.lineTo(x + 58, y + 8); ctx.lineTo(x + 46, y + 12); ctx.closePath(); ctx.fill();
  } else if (kind === 'L') {
    ctx.strokeStyle = 'rgba(255,214,140,0.8)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x + TILE / 2, y + TILE / 2 + 6, 21, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.fillStyle = '#cfc4a8';
      ctx.beginPath();
      ctx.arc(x + TILE / 2 + Math.cos(a) * 21, y + TILE / 2 + 6 + Math.sin(a) * 21, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    const glow = ctx.createRadialGradient(x + TILE - 13, y + 16, 1, x + TILE - 13, y + 16, 24);
    glow.addColorStop(0, 'rgba(255,205,110,0.9)'); glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x + TILE - 13, y + 16, 24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x + TILE - 13, y + 34); ctx.lineTo(x + TILE - 13, y + 10); ctx.stroke();
    ctx.fillStyle = '#ffd98c';
    roundRect(ctx, x + TILE - 19, y + 8, 12, 15, 3); ctx.fill();
    ctx.strokeStyle = '#8a5a1d'; ctx.lineWidth = 1.6;
    roundRect(ctx, x + TILE - 19, y + 8, 12, 15, 3); ctx.stroke();
  } else if (kind === 'R') {
    ctx.fillStyle = 'rgba(38,26,64,0.75)';
    roundRect(ctx, x + 4, y + 4, TILE - 8, TILE - 8, 10); ctx.fill();
    ctx.strokeStyle = '#c9a7eb';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    let px = x + 16; let py = y + 8;
    ctx.moveTo(px, py);
    for (const [dx, dy] of [[10, 12], [-6, 10], [12, 12], [-4, 12]]) { px += dx; py += dy; ctx.lineTo(px, py); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(201,167,235,0.55)';
    ctx.beginPath(); ctx.moveTo(x + 44, y + 12); ctx.lineTo(x + 36, y + 28); ctx.lineTo(x + 46, y + 44); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(20,26,20,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
}

// ---------------------------------------------------------------- units
export function drawUnitFigure(ctx, unit, x, y, s, time, facing) {
  const cls = CLASSES[unit.classId];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * s, s);
  const bob = Math.sin(time / 480 + unit.id * 1.7) * 1.6;
  ctx.translate(0, bob);
  ctx.lineJoin = 'round';
  const body = (colour) => { ctx.fillStyle = colour; };
  switch (unit.classId) {
    case 'warden': {
      body(cls.dark);
      ctx.beginPath(); ctx.moveTo(-13, 20); ctx.quadraticCurveTo(-15, -6, -6, -14); ctx.lineTo(8, -14); ctx.quadraticCurveTo(15, -4, 13, 20); ctx.closePath(); ctx.fill();
      body(cls.colour);
      ctx.beginPath(); ctx.moveTo(-10, 20); ctx.quadraticCurveTo(-11, -4, -4, -12); ctx.lineTo(6, -12); ctx.quadraticCurveTo(11, -2, 10, 20); ctx.closePath(); ctx.fill();
      body('#7a4a20'); roundRect(ctx, 6, -8, 15, 27, 5); ctx.fill();
      body('#f7c873'); roundRect(ctx, 9, -5, 9, 21, 4); ctx.fill();
      ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.arc(13.5, 5, 3.4, 0, Math.PI * 2); ctx.fill();
      body('#f2c99a'); ctx.beginPath(); ctx.arc(0, -19, 7.5, 0, Math.PI * 2); ctx.fill();
      body('#b97e2e'); ctx.beginPath(); ctx.arc(0, -21, 8, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillRect(-2, -33, 4, 7);
      ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-13, 18); ctx.lineTo(-16, -22); ctx.stroke();
      const glow = ctx.createRadialGradient(-16, -26, 1, -16, -26, 17);
      glow.addColorStop(0, 'rgba(255,210,120,0.95)'); glow.addColorStop(1, 'rgba(255,210,120,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(-16, -26, 17, 0, Math.PI * 2); ctx.fill();
      body('#ffd98c'); roundRect(ctx, -20, -32, 8, 11, 2); ctx.fill();
      break;
    }
    case 'archer': {
      body(cls.dark);
      ctx.beginPath(); ctx.moveTo(-11, 20); ctx.quadraticCurveTo(-13, -8, 0, -16); ctx.quadraticCurveTo(12, -8, 11, 20); ctx.closePath(); ctx.fill();
      body(cls.colour);
      ctx.beginPath(); ctx.moveTo(-8, 20); ctx.quadraticCurveTo(-9, -6, 0, -13); ctx.quadraticCurveTo(9, -6, 8, 20); ctx.closePath(); ctx.fill();
      body('#f2c99a'); ctx.beginPath(); ctx.arc(1, -18, 6.8, 0, Math.PI * 2); ctx.fill();
      body('#2f6b3c');
      ctx.beginPath(); ctx.moveTo(-8, -14); ctx.quadraticCurveTo(0, -30, 10, -15); ctx.quadraticCurveTo(2, -20, -8, -14); ctx.fill();
      ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(13, -2, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2;
      const bx = 13 + Math.cos(1.25) * 17; const by = Math.sin(1.25) * 17;
      ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(9, -2); ctx.lineTo(bx, -2 + by); ctx.stroke();
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(26, -2); ctx.stroke();
      break;
    }
    case 'alchemist': {
      body(cls.dark);
      ctx.beginPath(); ctx.ellipse(0, 4, 14, 17, 0, 0, Math.PI * 2); ctx.fill();
      body(cls.colour);
      ctx.beginPath(); ctx.ellipse(0, 3, 11.5, 14.5, 0, 0, Math.PI * 2); ctx.fill();
      body('#f2c99a'); ctx.beginPath(); ctx.arc(0, -16, 7, 0, Math.PI * 2); ctx.fill();
      body('#8c3a22');
      ctx.beginPath(); ctx.moveTo(-8, -20); ctx.lineTo(-4, -29); ctx.lineTo(-1, -21); ctx.lineTo(3, -30); ctx.lineTo(6, -21); ctx.lineTo(9, -27); ctx.lineTo(9, -18); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(-3.4, -16, 3.2, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(3.6, -16, 3.2, 0, Math.PI * 2); ctx.stroke();
      const glow = ctx.createRadialGradient(14, 6, 1, 14, 6, 16);
      glow.addColorStop(0, 'rgba(255,140,70,0.9)'); glow.addColorStop(1, 'rgba(255,140,70,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(14, 6, 16, 0, Math.PI * 2); ctx.fill();
      body('#ff9a4d'); ctx.beginPath(); ctx.arc(14, 7, 8, 0, Math.PI * 2); ctx.fill();
      body('#ffd98c'); ctx.beginPath(); ctx.arc(11.5, 4, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(12, -6, 4.5, 6);
      break;
    }
    case 'mender': {
      body(cls.dark);
      ctx.beginPath(); ctx.moveTo(-12, 20);
      for (let i = 0; i <= 4; i++) ctx.quadraticCurveTo(-12 + i * 6 + 3, 14, -12 + (i + 1) * 6, 20);
      ctx.quadraticCurveTo(12, -8, 0, -15); ctx.quadraticCurveTo(-12, -8, -12, 20); ctx.closePath(); ctx.fill();
      body(cls.colour);
      ctx.beginPath(); ctx.moveTo(-9, 18); ctx.quadraticCurveTo(-9, -6, 0, -12); ctx.quadraticCurveTo(9, -6, 9, 18); ctx.closePath(); ctx.fill();
      body('#f2c99a'); ctx.beginPath(); ctx.arc(0, -18, 7, 0, Math.PI * 2); ctx.fill();
      body('#256b78');
      ctx.beginPath(); ctx.arc(0, -20, 7.6, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.fillRect(-8.4, -21, 3.4, 13); ctx.fillRect(5, -21, 3.4, 13);
      ctx.strokeStyle = '#4a5a6e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(13, 20); ctx.lineTo(15, -20); ctx.stroke();
      body('#aee9f5');
      ctx.beginPath(); ctx.moveTo(15, -30); ctx.quadraticCurveTo(22, -19, 15, -15); ctx.quadraticCurveTo(8, -19, 15, -30); ctx.fill();
      break;
    }
    case 'scout': {
      ctx.save(); ctx.translate(-3, -17); ctx.rotate(time / 1600);
      body('#8a6a3a');
      for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.fillRect(-2, -13, 4, 6); }
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      body(cls.dark);
      ctx.beginPath(); ctx.moveTo(-10, 20); ctx.quadraticCurveTo(-12, -6, -2, -12); ctx.lineTo(8, -12); ctx.quadraticCurveTo(12, -2, 10, 20); ctx.closePath(); ctx.fill();
      body(cls.colour);
      ctx.beginPath(); ctx.moveTo(-7, 20); ctx.quadraticCurveTo(-8, -4, -1, -10); ctx.lineTo(6, -10); ctx.quadraticCurveTo(9, 0, 7, 20); ctx.closePath(); ctx.fill();
      body('#e8b98a'); ctx.beginPath(); ctx.arc(1, -17, 6.6, 0, Math.PI * 2); ctx.fill();
      body('#6b4a94'); ctx.beginPath(); ctx.arc(1, -19.5, 7, Math.PI, Math.PI * 2); ctx.fill();
      body('#ef7d54');
      ctx.beginPath(); ctx.moveTo(-4, -11); ctx.quadraticCurveTo(-20, -14 + Math.sin(time / 300) * 2.5, -24, -6); ctx.quadraticCurveTo(-14, -6, -4, -6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#d8dee8'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(9, 2); ctx.lineTo(21, -7); ctx.stroke();
      break;
    }
    case 'imp': {
      body(cls.dark);
      ctx.beginPath(); ctx.moveTo(-6, -8); ctx.quadraticCurveTo(-24, -20, -25, -4); ctx.quadraticCurveTo(-16, -6, -12, 2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(6, -8); ctx.quadraticCurveTo(22, -18, 23, -3); ctx.quadraticCurveTo(15, -5, 11, 3); ctx.closePath(); ctx.fill();
      body(cls.colour);
      ctx.beginPath(); ctx.ellipse(0, 3, 12.5, 15, 0, 0, Math.PI * 2); ctx.fill();
      body(cls.dark);
      ctx.beginPath(); ctx.moveTo(-8, -12); ctx.lineTo(-13, -24); ctx.lineTo(-3, -16); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(8, -12); ctx.lineTo(13, -24); ctx.lineTo(3, -16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe66e';
      ctx.beginPath(); ctx.arc(-4.5, -4, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(4.5, -4, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2c2348'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 5, 5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      body('#e8e2f5');
      ctx.beginPath(); ctx.moveTo(-4, 8.5); ctx.lineTo(-2.4, 13); ctx.lineTo(-0.8, 8.8); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(1, 8.8); ctx.lineTo(2.6, 13); ctx.lineTo(4.2, 8.5); ctx.closePath(); ctx.fill();
      break;
    }
    case 'spitter': {
      body(cls.dark);
      ctx.beginPath(); ctx.ellipse(0, 5, 14, 15.5, 0, 0, Math.PI * 2); ctx.fill();
      body(cls.colour);
      ctx.beginPath(); ctx.ellipse(0, 4, 11.5, 13, 0, 0, Math.PI * 2); ctx.fill();
      body('#d8f0fc');
      for (const [sx, sy, len] of [[-9, -8, 11], [-3, -12, 14], [4, -12, 13], [10, -7, 10]]) {
        ctx.beginPath(); ctx.moveTo(sx - 3, sy); ctx.lineTo(sx, sy - len); ctx.lineTo(sx + 3, sy); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#12304a';
      ctx.beginPath(); ctx.arc(-4.5, -2, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(4.5, -2, 2.4, 0, Math.PI * 2); ctx.fill();
      body('#12304a'); ctx.beginPath(); ctx.ellipse(0, 7, 4.6, 3.6, 0, 0, Math.PI * 2); ctx.fill();
      body('#eaf7ff'); ctx.beginPath(); ctx.arc(0, 7, 2.2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'husk': {
      body(cls.dark);
      ctx.beginPath(); ctx.moveTo(-16, 20); ctx.quadraticCurveTo(-19, -12, -7, -18); ctx.lineTo(9, -18); ctx.quadraticCurveTo(18, -10, 16, 20); ctx.closePath(); ctx.fill();
      body(cls.colour);
      ctx.beginPath(); ctx.moveTo(-13, 20); ctx.quadraticCurveTo(-15, -9, -5, -15); ctx.lineTo(7, -15); ctx.quadraticCurveTo(14, -7, 13, 20); ctx.closePath(); ctx.fill();
      body('#2c4423');
      for (const [sx, sy, a] of [[-13, -8, -0.7], [-6, -17, -0.25], [3, -18, 0.15], [12, -11, 0.65], [15, 2, 0.9], [-16, 4, -0.95]]) {
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(0, -11); ctx.lineTo(3, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#ffe66e';
      ctx.beginPath(); ctx.arc(-4, -6, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(5, -6, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2c4423'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-5, 6); ctx.quadraticCurveTo(0, 2, 6, 6); ctx.stroke();
      break;
    }
    case 'wisp': {
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 26);
      glow.addColorStop(0, 'rgba(255,232,120,0.95)'); glow.addColorStop(1, 'rgba(255,232,120,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
      body(cls.colour);
      ctx.beginPath();
      ctx.moveTo(3, -20); ctx.lineTo(-6, -2); ctx.lineTo(1, -2); ctx.lineTo(-4, 16); ctx.lineTo(9, -4); ctx.lineTo(2, -4); ctx.lineTo(9, -20);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5e4d08';
      ctx.beginPath(); ctx.arc(-1, -9, 2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(4.5, -9, 2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'herald': {
      body(cls.dark);
      ctx.beginPath(); ctx.moveTo(-17, 22); ctx.quadraticCurveTo(-20, -14, -7, -20); ctx.lineTo(9, -20); ctx.quadraticCurveTo(19, -12, 17, 22); ctx.closePath(); ctx.fill();
      body(cls.colour);
      ctx.beginPath(); ctx.moveTo(-13, 22); ctx.quadraticCurveTo(-15, -11, -5, -17); ctx.lineTo(7, -17); ctx.quadraticCurveTo(15, -9, 13, 22); ctx.closePath(); ctx.fill();
      body('#3a2440');
      for (const [sx, len] of [[-10, 13], [-4, 19], [3, 16], [10, 12]]) {
        ctx.beginPath(); ctx.moveTo(sx - 3.4, -20); ctx.lineTo(sx, -20 - len); ctx.lineTo(sx + 3.4, -20); ctx.closePath(); ctx.fill();
      }
      body('#e8c8d8'); ctx.beginPath(); ctx.arc(1, -15, 7.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff5e8a';
      ctx.beginPath(); ctx.arc(-2, -15, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(4.5, -15, 2.2, 0, Math.PI * 2); ctx.fill();
      const glow = ctx.createRadialGradient(17, 2, 1, 17, 2, 18);
      glow.addColorStop(0, 'rgba(255,120,180,0.9)'); glow.addColorStop(1, 'rgba(255,120,180,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(17, 2, 18, 0, Math.PI * 2); ctx.fill();
      body('#ff8ab5'); ctx.beginPath(); ctx.arc(17, 2, 6.5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default: {
      body(cls.colour);
      ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawUnitOnBoard(ctx, state, unit) {
  const pos = state.unitPositions.get(unit.id) ?? tileCenter(unit.col, unit.row);
  const { x, y } = pos;
  const isActive = state.activeId === unit.id && ['move', 'action', 'target', 'enemy'].includes(state.phase);
  ctx.fillStyle = 'rgba(10,16,12,0.4)';
  ctx.beginPath(); ctx.ellipse(x, y + 22, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.team === 'player' ? '#ffd98c' : '#ff7d9c';
  ctx.lineWidth = isActive ? 3.4 : 2.2;
  ctx.beginPath(); ctx.ellipse(x, y + 22, 20, 7, 0, 0, Math.PI * 2); ctx.stroke();
  if (isActive) {
    const pulse = 1 + Math.sin(state.time / 220) * 0.08;
    ctx.strokeStyle = 'rgba(255,240,190,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y + 22, 25 * pulse, 9 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff3cf';
    const cy = y - 52 + Math.sin(state.time / 260) * 3;
    ctx.beginPath(); ctx.moveTo(x - 7, cy); ctx.lineTo(x + 7, cy); ctx.lineTo(x, cy + 9); ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = unit.acted && !isActive ? 0.62 : 1;
  drawUnitFigure(ctx, unit, x, y + 2, unit.classId === 'herald' ? 1.18 : 1, state.time, unit.team === 'player' ? 1 : -1);
  if (state.flashUntil.get(unit.id) > state.time) {
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, 24, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const barW = 44;
  const bx = x - barW / 2;
  const by = y - 44;
  ctx.fillStyle = 'rgba(12,14,24,0.82)';
  roundRect(ctx, bx - 1.5, by - 1.5, barW + 3, 9, 4); ctx.fill();
  const hpFrac = unit.hp / unit.maxHp;
  ctx.fillStyle = unit.team === 'player' ? (hpFrac > 0.35 ? '#7fd08a' : '#ef7d54') : '#ff7d9c';
  if (hpFrac > 0) { roundRect(ctx, bx, by, barW * hpFrac, 6, 3); ctx.fill(); }
  if (unit.shield > 0) {
    ctx.fillStyle = '#8ad8f2';
    roundRect(ctx, bx + barW * hpFrac, by, Math.min(barW * (1 - hpFrac), unit.shield * 1.6), 6, 3); ctx.fill();
  }
  text(ctx, `${unit.hp}`, x, by - 9, { size: 11.5, colour: '#ffffff', weight: 800, align: 'center', font: UI_FONT });
  let pipX = x - 16;
  const pip = (label, colour) => {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(pipX, y + 33, 7, 0, Math.PI * 2); ctx.fill();
    text(ctx, label, pipX, y + 33.5, { size: 9, colour: '#1c1c28', weight: 900, align: 'center', font: UI_FONT });
    pipX += 16;
  };
  if (unit.burnTurns > 0) pip('B', '#ff9a4d');
  if (unit.stunned) pip('Z', '#ffe66e');
  if (unit.shield > 0) pip('S', '#8ad8f2');
}

// ---------------------------------------------------------------- board overlays
function drawBoardOverlays(ctx, state) {
  if (state.strikeTiles?.length && ['move', 'action', 'target'].includes(state.phase)) {
    for (const t of state.strikeTiles) {
      const x = BOARD_X + t.col * TILE;
      const y = BOARD_Y + t.row * TILE;
      ctx.strokeStyle = 'rgba(255,110,130,0.85)';
      ctx.lineWidth = 2.4;
      const c = 11;
      ctx.beginPath();
      ctx.moveTo(x + 3, y + 3 + c); ctx.lineTo(x + 3, y + 3); ctx.lineTo(x + 3 + c, y + 3);
      ctx.moveTo(x + TILE - 3 - c, y + 3); ctx.lineTo(x + TILE - 3, y + 3); ctx.lineTo(x + TILE - 3, y + 3 + c);
      ctx.moveTo(x + TILE - 3, y + TILE - 3 - c); ctx.lineTo(x + TILE - 3, y + TILE - 3); ctx.lineTo(x + TILE - 3 - c, y + TILE - 3);
      ctx.moveTo(x + 3 + c, y + TILE - 3); ctx.lineTo(x + 3, y + TILE - 3); ctx.lineTo(x + 3, y + TILE - 3 - c);
      ctx.stroke();
    }
  }
  if (state.phase === 'move' && state.reachable) {
    for (const node of state.reachable.values()) {
      const x = BOARD_X + node.col * TILE;
      const y = BOARD_Y + node.row * TILE;
      ctx.fillStyle = 'rgba(110,190,255,0.27)';
      roundRect(ctx, x + 3, y + 3, TILE - 6, TILE - 6, 8); ctx.fill();
      ctx.fillStyle = 'rgba(220,245,255,0.9)';
      ctx.beginPath(); ctx.arc(x + TILE / 2, y + TILE / 2, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    const focus = state.hover ?? state.cursor;
    const node = focus && state.reachable.get(key(focus.col, focus.row));
    if (node && node.path.length > 1) {
      ctx.strokeStyle = '#fff3cf';
      ctx.lineWidth = 3.4;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      node.path.forEach((p, i) => {
        const c = tileCenter(p.col, p.row);
        if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  if (state.phase === 'target') {
    for (const unit of state.units) {
      if (!unit.alive || !state.targetableIds.has(unit.id)) continue;
      const c = tileCenter(unit.col, unit.row);
      const pulse = 1 + Math.sin(state.time / 180) * 0.1;
      ctx.strokeStyle = state.mode === 'ability' && unit.team === 'player' ? '#8ad8f2' : '#ff5e7a';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(c.x, c.y, 27 * pulse, 0, Math.PI * 2); ctx.stroke();
    }
    if (state.splashTiles?.length) {
      for (const t of state.splashTiles) {
        const x = BOARD_X + t.col * TILE;
        const y = BOARD_Y + t.row * TILE;
        ctx.fillStyle = 'rgba(255,140,70,0.4)';
        roundRect(ctx, x + 2, y + 2, TILE - 4, TILE - 4, 8); ctx.fill();
      }
    }
  }
  if (state.hover && state.hover.col >= 0) {
    const x = BOARD_X + state.hover.col * TILE;
    const y = BOARD_Y + state.hover.row * TILE;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.4;
    roundRect(ctx, x + 1.5, y + 1.5, TILE - 3, TILE - 3, 6); ctx.stroke();
  }
  if (state.cursor && state.keyboardActive) {
    const x = BOARD_X + state.cursor.col * TILE;
    const y = BOARD_Y + state.cursor.row * TILE;
    ctx.strokeStyle = '#ffe66e';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([6, 5]);
    roundRect(ctx, x + 4, y + 4, TILE - 8, TILE - 8, 6); ctx.stroke();
    ctx.setLineDash([]);
  }
}

// ---------------------------------------------------------------- header + turn order
function drawHeader(ctx, state) {
  text(ctx, 'LANTERNFALL WARDENS', 30, 30, { size: 27, colour: '#ffd98c', weight: 800 });
  text(ctx, state.mission.title, 30, 58, { size: 15.5, colour: '#d8cdea', weight: 600, font: UI_FONT });
  text(ctx, state.mission.objective, VIEW_W - 28, 30, { size: 16, colour: '#ffeec2', weight: 700, align: 'right', font: UI_FONT });
  const foesLeft = state.units.filter((u) => u.alive && u.team === 'enemy').length;
  const keepersLeft = state.units.filter((u) => u.alive && u.team === 'player').length;
  text(ctx, `Keepers ${keepersLeft}  ·  Sprites ${foesLeft}  ·  Round ${state.round}`, VIEW_W - 28, 56,
    { size: 14.5, colour: '#b9aed6', weight: 600, align: 'right', font: UI_FONT });
  text(ctx, 'TURN ORDER', 30, 92, { size: 12, colour: '#9d90c2', weight: 800, font: UI_FONT });
  let x = 132;
  for (const id of state.queue) {
    const unit = state.units.find((u) => u.id === id);
    if (!unit) continue;
    const cls = CLASSES[unit.classId];
    const isActive = state.activeId === unit.id && !['won', 'lost', 'campaign', 'title'].includes(state.phase);
    const r = isActive ? 21 : 16;
    const cy = 92;
    ctx.globalAlpha = !unit.alive ? 0.35 : unit.acted && !isActive ? 0.5 : 1;
    ctx.fillStyle = cls.dark;
    ctx.beginPath(); ctx.arc(x + r, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = cls.colour;
    ctx.beginPath(); ctx.arc(x + r, cy, r - 3.5, 0, Math.PI * 2); ctx.fill();
    text(ctx, unit.name.slice(0, 1), x + r, cy + 0.5, { size: isActive ? 17 : 14, colour: '#241b38', weight: 900, align: 'center', font: UI_FONT });
    ctx.strokeStyle = unit.team === 'player' ? '#ffd98c' : '#ff7d9c';
    ctx.lineWidth = isActive ? 3.4 : 2;
    ctx.beginPath(); ctx.arc(x + r, cy, r, 0, Math.PI * 2); ctx.stroke();
    if (!unit.alive) {
      ctx.strokeStyle = '#ff5e7a'; ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x + r - 9, cy - 9); ctx.lineTo(x + r + 9, cy + 9);
      ctx.moveTo(x + r + 9, cy - 9); ctx.lineTo(x + r - 9, cy + 9);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    x += r * 2 + 9;
  }
  const active = state.units.find((u) => u.id === state.activeId);
  if (active && !['won', 'lost', 'campaign', 'title'].includes(state.phase)) {
    text(ctx, `▶ ${active.name}`, x + 4, 92, { size: 14, colour: '#fff3cf', weight: 800, font: UI_FONT });
  }
}

// ---------------------------------------------------------------- side panel
export function panelButtons(state) {
  const y = 526;
  const buttons = [];
  const active = state.units.find((u) => u.id === state.activeId);
  const ability = active ? CLASSES[active.classId].ability : null;
  const canAct = ['action', 'target'].includes(state.phase) && active?.team === 'player';
  buttons.push({
    id: 'attack', label: '⚔ Attack', x: PANEL_X + 16, y, w: 152, h: 42,
    enabled: canAct, selected: state.phase === 'target' && state.mode === 'attack',
  });
  buttons.push({
    id: 'ability',
    label: ability ? `✦ ${ability.name}` : '✦ Ability',
    x: PANEL_X + 178, y, w: 196, h: 42,
    enabled: canAct && !!ability && active.cooldown === 0,
    selected: state.phase === 'target' && state.mode === 'ability',
    note: ability && active && active.cooldown > 0 ? `ready in ${active.cooldown}` : null,
  });
  buttons.push({
    id: 'wait', label: '➤ End Turn', x: PANEL_X + 384, y, w: 118, h: 42,
    enabled: ['move', 'action', 'target'].includes(state.phase) && active?.team === 'player',
  });
  buttons.push({ id: 'undo', label: '↩ Undo Move', x: PANEL_X + 16, y: y + 50, w: 152, h: 32, enabled: canAct && state.movedThisTurn });
  buttons.push({ id: 'help', label: '? Help (H)', x: PANEL_X + 178, y: y + 50, w: 140, h: 32, enabled: true });
  buttons.push({ id: 'sound', label: state.muted ? '🔇 Sound Off' : '🔊 Sound On', x: PANEL_X + 328, y: y + 50, w: 174, h: 32, enabled: true });
  return buttons;
}

function wrapText(ctx, str, x, y, maxWidth, lineHeight, opts) {
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    ctx.font = `${opts.weight ?? 600} ${opts.size ?? 15}px ${opts.font ?? UI_FONT}`;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, opts);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, opts);
  return cy + lineHeight;
}

function statChip(ctx, x, y, label, value) {
  ctx.fillStyle = 'rgba(255,244,214,0.1)';
  roundRect(ctx, x, y, 86, 40, 8); ctx.fill();
  text(ctx, label, x + 43, y + 12, { size: 10.5, colour: '#b9aed6', weight: 800, align: 'center', font: UI_FONT });
  text(ctx, value, x + 43, y + 29, { size: 16, colour: '#fff3cf', weight: 800, align: 'center', font: UI_FONT });
}

function drawPanel(ctx, state) {
  const x = PANEL_X;
  const y = BOARD_Y;
  const h = ROWS * TILE;
  ctx.fillStyle = 'rgba(24,20,44,0.92)';
  roundRect(ctx, x, y, PANEL_W, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,140,0.45)';
  ctx.lineWidth = 1.8;
  roundRect(ctx, x, y, PANEL_W, h, 14); ctx.stroke();

  const focus = state.preview?.defender ?? state.hoverUnit ?? state.units.find((u) => u.id === state.activeId);
  const active = state.units.find((u) => u.id === state.activeId);
  let cy = y + 16;

  if (state.preview) {
    const { attacker, defender, forecast, counter, abilityName } = state.preview;
    text(ctx, abilityName ? `✦ ${abilityName}` : '⚔ ATTACK PREVIEW', x + 18, cy + 8, { size: 15, colour: '#ffd98c', weight: 900, font: UI_FONT });
    cy += 34;
    const side = (unit, sx, label) => {
      ctx.fillStyle = CLASSES[unit.classId].dark;
      roundRect(ctx, sx, cy, 172, 92, 10); ctx.fill();
      drawUnitFigure(ctx, unit, sx + 40, cy + 48, 0.92, state.time, unit.team === 'player' ? 1 : -1);
      text(ctx, unit.name, sx + 114, cy + 24, { size: 14.5, colour: '#ffffff', weight: 800, align: 'center', font: UI_FONT });
      text(ctx, CLASSES[unit.classId].name, sx + 114, cy + 44, { size: 10.5, colour: '#e8dff5', weight: 600, align: 'center', font: UI_FONT });
      text(ctx, `HP ${unit.hp}/${unit.maxHp}${unit.shield ? ` +${unit.shield}🛡` : ''}`, sx + 114, cy + 66, { size: 13, colour: '#ffeec2', weight: 800, align: 'center', font: UI_FONT });
      text(ctx, label, sx + 86, cy + 108, { size: 11, colour: '#b9aed6', weight: 800, align: 'center', font: UI_FONT });
    };
    side(attacker, x + 18, 'ATTACKER');
    text(ctx, '➜', x + PANEL_W / 2, cy + 46, { size: 30, colour: '#ffd98c', weight: 900, align: 'center', font: UI_FONT });
    side(defender, x + PANEL_W - 190, 'DEFENDER');
    cy += 128;
    const rows = [
      ['Hit chance', `${forecast.hit}%`],
      ['Damage', `${forecast.damage}${forecast.damage >= defender.hp + defender.shield ? '  — lethal!' : ''}`],
      ['Critical', `${forecast.critChance}% for ${forecast.critDamage}`],
      ['Counterattack', counter ? `${counter.hit}% for ${counter.damage}` : 'none (out of their range)'],
    ];
    if (state.preview.note) rows.push(['Effect', state.preview.note]);
    for (const [label, value] of rows) {
      ctx.fillStyle = 'rgba(255,244,214,0.08)';
      roundRect(ctx, x + 18, cy, PANEL_W - 36, 32, 8); ctx.fill();
      text(ctx, label, x + 32, cy + 16, { size: 14.5, colour: '#d8cdea', weight: 700, font: UI_FONT });
      text(ctx, value, x + PANEL_W - 32, cy + 16, { size: 15.5, colour: '#fff3cf', weight: 900, align: 'right', font: UI_FONT });
      cy += 38;
    }
    if (forecast.reasons.length) {
      cy = wrapText(ctx, `Why: ${forecast.reasons.join(' · ')}`, x + 18, cy + 6, PANEL_W - 36, 20,
        { size: 13.5, colour: '#a8e6b0', weight: 600, font: UI_FONT });
    }
    text(ctx, 'Click the target again to strike · Esc to cancel', x + PANEL_W / 2, y + h - 112,
      { size: 13.5, colour: '#ffeec2', weight: 700, align: 'center', font: UI_FONT });
  } else if (focus) {
    const cls = CLASSES[focus.classId];
    const isActiveCard = active && focus.id === active.id;
    text(ctx, isActiveCard ? (focus.team === 'player' ? '★ YOUR TURN' : '☾ SPRITE TURN') : 'INSPECTING',
      x + 18, cy + 6, { size: 13, colour: focus.team === 'player' ? '#a8e6b0' : '#ff9db4', weight: 900, font: UI_FONT });
    cy += 26;
    ctx.fillStyle = cls.dark;
    roundRect(ctx, x + 18, cy, 92, 92, 12); ctx.fill();
    ctx.strokeStyle = focus.team === 'player' ? '#ffd98c' : '#ff7d9c';
    ctx.lineWidth = 2.2;
    roundRect(ctx, x + 18, cy, 92, 92, 12); ctx.stroke();
    drawUnitFigure(ctx, focus, x + 64, cy + 50, 1.05, state.time, focus.team === 'player' ? 1 : -1);
    text(ctx, focus.name, x + 126, cy + 20, { size: 24, colour: '#ffffff', weight: 800 });
    text(ctx, cls.name + (focus.team === 'enemy' ? ' · storm sprite' : ' · keeper'), x + 126, cy + 46,
      { size: 14.5, colour: '#d8cdea', weight: 600, font: UI_FONT });
    const barX = x + 126; const barW = PANEL_W - 126 - 18;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(ctx, barX, cy + 60, barW, 16, 8); ctx.fill();
    ctx.fillStyle = focus.team === 'player' ? '#7fd08a' : '#ff7d9c';
    if (focus.hp > 0) { roundRect(ctx, barX, cy + 60, barW * (focus.hp / focus.maxHp), 16, 8); ctx.fill(); }
    if (focus.shield > 0) {
      ctx.fillStyle = '#8ad8f2';
      roundRect(ctx, barX + barW * (focus.hp / focus.maxHp), cy + 60, Math.min(barW * (1 - focus.hp / focus.maxHp), focus.shield * 4), 16, 8); ctx.fill();
    }
    text(ctx, `HP ${focus.hp}/${focus.maxHp}${focus.shield ? `  +${focus.shield} shield` : ''}`, barX + barW / 2, cy + 68.5,
      { size: 12.5, colour: '#1c1c28', weight: 900, align: 'center', font: UI_FONT });
    cy += 104;
    const rangeLabel = cls.range[0] === cls.range[1] ? `${cls.range[0]}` : `${cls.range[0]}–${cls.range[1]}`;
    statChip(ctx, x + 18, cy, 'ATTACK', `${cls.atk}`);
    statChip(ctx, x + 114, cy, 'DEFENCE', `${cls.def}`);
    statChip(ctx, x + 210, cy, 'MOVE', `${cls.move}`);
    statChip(ctx, x + 306, cy, 'SPEED', `${cls.speed}`);
    statChip(ctx, x + 402, cy, 'RANGE', rangeLabel);
    cy += 52;
    cy = wrapText(ctx, cls.blurb, x + 18, cy + 8, PANEL_W - 36, 21, { size: 14.5, colour: '#e8dff5', weight: 500, font: UI_FONT });
    if (cls.ability) {
      const ready = focus.cooldown === 0;
      ctx.fillStyle = ready ? 'rgba(255,217,140,0.16)' : 'rgba(255,255,255,0.06)';
      roundRect(ctx, x + 18, cy + 2, PANEL_W - 36, 52, 10); ctx.fill();
      text(ctx, `✦ ${cls.ability.name}${ready ? ' — ready' : ` — ready in ${focus.cooldown} turn${focus.cooldown > 1 ? 's' : ''}`}`,
        x + 32, cy + 18, { size: 15, colour: ready ? '#ffd98c' : '#b9aed6', weight: 900, font: UI_FONT });
      text(ctx, cls.ability.blurb, x + 32, cy + 39, { size: 13.5, colour: '#e8dff5', weight: 500, font: UI_FONT });
      cy += 62;
    }
    const status = [];
    if (focus.burnTurns > 0) status.push(`🔥 burning (${focus.burnTurns})`);
    if (focus.stunned) status.push('💫 stunned — skips next turn');
    if (status.length) {
      text(ctx, status.join('   '), x + 18, cy + 10, { size: 14, colour: '#ffb37d', weight: 800, font: UI_FONT });
      cy += 26;
    }
    const hoverTile = state.hover && state.hover.col >= 0 ? state.hover : null;
    if (hoverTile) {
      const terrain = terrainAt(state.mission, hoverTile.col, hoverTile.row);
      text(ctx, `▦ ${terrain.name} — ${terrain.blurb}`, x + 18, y + h - 112,
        { size: 13.5, colour: '#a8d8e6', weight: 600, font: UI_FONT });
    } else {
      text(ctx, state.hint ?? '', x + 18, y + h - 112, { size: 13.5, colour: '#ffeec2', weight: 600, font: UI_FONT });
    }
  }

  for (const button of panelButtons(state)) {
    ctx.globalAlpha = button.enabled ? 1 : 0.42;
    ctx.fillStyle = button.selected ? '#f2b04e' : 'rgba(255,244,214,0.13)';
    roundRect(ctx, button.x, button.y, button.w, button.h, 10); ctx.fill();
    ctx.strokeStyle = button.selected ? '#ffeec2' : 'rgba(255,217,140,0.55)';
    ctx.lineWidth = 1.8;
    roundRect(ctx, button.x, button.y, button.w, button.h, 10); ctx.stroke();
    text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2 - (button.note ? 7 : 0),
      { size: button.h > 40 ? 15.5 : 13.5, colour: button.selected ? '#2c1e08' : '#fff3cf', weight: 800, align: 'center', font: UI_FONT });
    if (button.note) {
      text(ctx, button.note, button.x + button.w / 2, button.y + button.h / 2 + 13,
        { size: 11, colour: '#b9aed6', weight: 700, align: 'center', font: UI_FONT });
    }
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- bottom log
function drawLog(ctx, state) {
  const y = BOARD_Y + ROWS * TILE + 16;
  ctx.fillStyle = 'rgba(24,20,44,0.88)';
  roundRect(ctx, 28, y, COLS * TILE, 66, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,140,0.35)';
  roundRect(ctx, 28, y, COLS * TILE, 66, 12); ctx.stroke();
  const lines = state.log.slice(-3);
  lines.forEach((line, i) => {
    ctx.globalAlpha = 0.55 + (i / Math.max(1, lines.length - 1)) * 0.45;
    text(ctx, line, 46, y + 17 + i * 19, { size: 14, colour: '#e8dff5', weight: 550, font: UI_FONT });
  });
  ctx.globalAlpha = 1;
  text(ctx, 'Click / WASD+Enter · Tab next keeper · Space end turn · H help · M mute',
    PANEL_X + PANEL_W / 2, y + 33, { size: 13.5, colour: '#b9aed6', weight: 600, align: 'center', font: UI_FONT });
}

// ---------------------------------------------------------------- overlays
function dim(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(14,12,30,${alpha})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawTitle(ctx, state) {
  dim(ctx, 0.74);
  const cx = VIEW_W / 2;
  text(ctx, '✦ LANTERNFALL WARDENS ✦', cx, 168, { size: 58, colour: '#ffd98c', weight: 800, align: 'center' });
  text(ctx, 'A turn-based tactics tale of sky-lantern keepers and the storm that wants their light.',
    cx, 214, { size: 18, colour: '#e8dff5', weight: 500, align: 'center', font: UI_FONT });
  const roster = ['warden', 'archer', 'alchemist', 'mender', 'scout'];
  roster.forEach((classId, i) => {
    const ghost = { id: 900 + i, classId };
    const ux = cx - 260 + i * 130;
    ctx.fillStyle = 'rgba(24,20,44,0.85)';
    roundRect(ctx, ux - 52, 252, 104, 128, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,140,0.5)'; ctx.lineWidth = 1.6;
    roundRect(ctx, ux - 52, 252, 104, 128, 14); ctx.stroke();
    drawUnitFigure(ctx, ghost, ux, 312, 1.25, state.time, 1);
    const parts = CLASSES[classId].name.split(' ');
    text(ctx, parts[parts.length - 1], ux, 362, { size: 13.5, colour: '#ffeec2', weight: 800, align: 'center', font: UI_FONT });
  });
  const lines = [
    'Units act fastest-first — watch the turn-order bar. Move on the blue tiles,',
    'strike inside the red corners, and read the preview before you commit.',
    'Pinewood hides you, high perches extend bows, shrines mend, rifts bite.',
    'Three missions: drive off the sprites and relight the sky.',
  ];
  lines.forEach((line, i) => text(ctx, line, cx, 424 + i * 26, { size: 16.5, colour: '#d8cdea', weight: 500, align: 'center', font: UI_FONT }));
  const pulse = 0.75 + Math.sin(state.time / 320) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, '▶  Click or press Enter to begin Mission 1', cx, 566, { size: 23, colour: '#fff3cf', weight: 900, align: 'center', font: UI_FONT });
  ctx.globalAlpha = 1;
  text(ctx, 'Mouse or keyboard (WASD / arrows + Enter, Tab, Space, Esc, H, M) · sound on first click',
    cx, 606, { size: 13.5, colour: '#9d90c2', weight: 600, align: 'center', font: UI_FONT });
}

function drawIntro(ctx, state) {
  dim(ctx, 0.55);
  const cx = VIEW_W / 2;
  ctx.fillStyle = 'rgba(24,20,44,0.96)';
  roundRect(ctx, cx - 380, 196, 760, 300, 18); ctx.fill();
  ctx.strokeStyle = '#ffd98c'; ctx.lineWidth = 2.2;
  roundRect(ctx, cx - 380, 196, 760, 300, 18); ctx.stroke();
  text(ctx, state.mission.title, cx, 248, { size: 34, colour: '#ffd98c', weight: 800, align: 'center' });
  text(ctx, state.mission.intro, cx, 302, { size: 17.5, colour: '#e8dff5', weight: 500, align: 'center', font: UI_FONT });
  text(ctx, `Objective: ${state.mission.objective}`, cx, 356, { size: 18, colour: '#a8e6b0', weight: 800, align: 'center', font: UI_FONT });
  text(ctx, 'Your keepers are healed between missions. Fallen keepers return next mission.',
    cx, 392, { size: 14.5, colour: '#b9aed6', weight: 500, align: 'center', font: UI_FONT });
  const pulse = 0.75 + Math.sin(state.time / 320) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, '▶  Click or press Enter to deploy', cx, 450, { size: 20, colour: '#fff3cf', weight: 900, align: 'center', font: UI_FONT });
  ctx.globalAlpha = 1;
}

function drawEndOverlay(ctx, state) {
  dim(ctx, 0.58);
  const cx = VIEW_W / 2;
  const won = state.phase === 'won' || state.phase === 'campaign';
  ctx.fillStyle = 'rgba(24,20,44,0.96)';
  roundRect(ctx, cx - 360, 176, 720, 340, 18); ctx.fill();
  ctx.strokeStyle = won ? '#ffd98c' : '#ff7d9c'; ctx.lineWidth = 2.4;
  roundRect(ctx, cx - 360, 176, 720, 340, 18); ctx.stroke();
  if (state.phase === 'campaign') {
    text(ctx, '☀ THE SKY IS RELIT ☀', cx, 240, { size: 42, colour: '#ffd98c', weight: 800, align: 'center' });
    text(ctx, 'The Tempest Herald dissolves into harmless rain.', cx, 292, { size: 18, colour: '#e8dff5', weight: 500, align: 'center', font: UI_FONT });
    text(ctx, 'Every lantern on the island burns bright again — thanks to five small keepers.', cx, 322, { size: 18, colour: '#e8dff5', weight: 500, align: 'center', font: UI_FONT });
  } else if (won) {
    text(ctx, '✦ MISSION COMPLETE ✦', cx, 240, { size: 42, colour: '#ffd98c', weight: 800, align: 'center' });
    text(ctx, 'The sprites scatter. The lanterns hold — for now.', cx, 292, { size: 18, colour: '#e8dff5', weight: 500, align: 'center', font: UI_FONT });
  } else {
    text(ctx, '☾ THE LANTERNS GO DARK', cx, 240, { size: 42, colour: '#ff9db4', weight: 800, align: 'center' });
    text(ctx, 'The storm takes the island… but keepers always relight and retry.', cx, 292, { size: 18, colour: '#e8dff5', weight: 500, align: 'center', font: UI_FONT });
  }
  const stats = state.stats;
  text(ctx, `Rounds ${state.round}   ·   Sprites felled ${stats.kills}   ·   Keepers fallen ${stats.losses}   ·   Damage dealt ${stats.damageDealt}`,
    cx, 368, { size: 16.5, colour: '#ffeec2', weight: 700, align: 'center', font: UI_FONT });
  const label = state.phase === 'campaign' ? '▶  Play again from Mission 1'
    : won ? `▶  Onward to Mission ${state.missionIndex + 2}` : '▶  Retry this mission';
  const pulse = 0.75 + Math.sin(state.time / 320) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, label, cx, 440, { size: 22, colour: '#fff3cf', weight: 900, align: 'center', font: UI_FONT });
  ctx.globalAlpha = 1;
  text(ctx, 'Click or press Enter', cx, 476, { size: 13.5, colour: '#9d90c2', weight: 600, align: 'center', font: UI_FONT });
}

function drawHelp(ctx) {
  dim(ctx, 0.66);
  const cx = VIEW_W / 2;
  ctx.fillStyle = 'rgba(24,20,44,0.97)';
  roundRect(ctx, cx - 430, 92, 860, 536, 18); ctx.fill();
  ctx.strokeStyle = '#ffd98c'; ctx.lineWidth = 2.2;
  roundRect(ctx, cx - 430, 92, 860, 536, 18); ctx.stroke();
  text(ctx, 'HOW TO PLAY', cx, 138, { size: 32, colour: '#ffd98c', weight: 800, align: 'center' });
  const rows = [
    ['Turn order', 'Fastest unit acts first (bar at top). On your keeper’s turn: move, then attack, use an ability, or end turn.'],
    ['Move', 'Click a blue tile (or WASD/arrows + Enter). Pinewood and perches cost 2 to enter; ponds block; you cannot pass through sprites. Undo Move takes it back.'],
    ['Attack', 'Red corner tiles are weapon range. Click a sprite to see hit %, damage, crit and counterattack — click again to strike. Esc cancels.'],
    ['Abilities', 'Each keeper has one: Aegis shield, Piercing Gust, Cinder Flask splash+burn, Mending Tide heal, Spring Jolt stun. Watch cooldowns.'],
    ['Terrain', 'Pinewood: foes −20 hit vs you. High perch: +10 hit, bows +1 range. Shrine: +2 defence, mend 3. Rift: lose 3 HP. Pond: impassable.'],
    ['Status', 'Burn deals 3 at turn start. Stun skips a turn. Shields absorb damage before HP. Counters hit back at 60% if you are in their range.'],
    ['Keys', 'WASD/arrows cursor · Enter confirm · Esc cancel · Tab inspect next keeper · Space end turn · H help · M mute · R restart mission.'],
  ];
  let y = 186;
  for (const [label, body] of rows) {
    text(ctx, label, cx - 396, y, { size: 16, colour: '#ffd98c', weight: 900, font: UI_FONT });
    y = wrapText(ctx, body, cx - 268, y, 636, 22, { size: 15, colour: '#e8dff5', weight: 500, font: UI_FONT }) + 14;
  }
  text(ctx, 'Click or press H / Esc to close', cx, 596, { size: 14, colour: '#9d90c2', weight: 600, align: 'center', font: UI_FONT });
}

// ---------------------------------------------------------------- main draw
export function draw(ctx, state) {
  ctx.save();
  if (state.shakeUntil > state.time) {
    const mag = 5 * ((state.shakeUntil - state.time) / 260);
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }
  drawBackdrop(ctx, state.time);
  drawHeader(ctx, state);
  ctx.fillStyle = '#2c2348';
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,140,0.5)';
  ctx.lineWidth = 2;
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 14); ctx.stroke();
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) drawTile(ctx, state.mission, col, row, state.time);
  }
  drawBoardOverlays(ctx, state);
  const sorted = state.units.filter((u) => u.alive)
    .slice().sort((a, b) => (state.unitPositions.get(a.id)?.y ?? a.row) - (state.unitPositions.get(b.id)?.y ?? b.row));
  for (const unit of sorted) drawUnitOnBoard(ctx, state, unit);
  for (const p of state.projectiles) {
    const t = Math.min(1, (state.time - p.start) / p.duration);
    const x = p.from.x + (p.to.x - p.from.x) * t;
    const y = p.from.y + (p.to.y - p.from.y) * t - Math.sin(t * Math.PI) * p.arc;
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(x, y, p.radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = p.colour;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(x - (p.to.x - p.from.x) * 0.05, y - (p.to.y - p.from.y) * 0.05 + 4); ctx.lineTo(x, y); ctx.stroke();
  }
  for (const particle of state.particles) {
    const age = (state.time - particle.start) / particle.life;
    if (age > 1) continue;
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(particle.x + particle.vx * age * 46, particle.y + particle.vy * age * 46 - age * 22, particle.radius * (1 - age * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const floater of state.floaters) {
    const age = (state.time - floater.start) / 1300;
    if (age > 1) continue;
    ctx.globalAlpha = age < 0.75 ? 1 : 1 - (age - 0.75) / 0.25;
    text(ctx, floater.text, floater.x, floater.y - age * 44,
      { size: floater.size ?? 21, colour: floater.colour, weight: 900, align: 'center', font: UI_FONT });
  }
  ctx.globalAlpha = 1;
  drawPanel(ctx, state);
  drawLog(ctx, state);
  ctx.restore();

  if (state.phase === 'title') drawTitle(ctx, state);
  else if (state.phase === 'intro') drawIntro(ctx, state);
  else if (['won', 'lost', 'campaign'].includes(state.phase)) drawEndOverlay(ctx, state);
  if (state.helpOpen) drawHelp(ctx);
}
