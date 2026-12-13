// BARISAN REMBULAN — canvas rendering: moonlit terrain, procedural unit
// silhouettes per class, range overlays that never hide the board.
import { COLS, ROWS } from './data.js';

export const TILE = 64;
export const BOARD_W = COLS * TILE;
export const BOARD_H = ROWS * TILE;

// Small deterministic hash so grass, trees and ripples sit still per tile.
function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

const TILE_COLORS = {
  '.': ['#3d5a3a', '#43633f'], f: ['#2c4a30', '#315236'], h: ['#6b6a4a', '#756f4e'],
  s: ['#4a7a63', '#52836a'], r: ['#274b73', '#2b537d'], b: ['#7a5c3e', '#84643f'],
  k: ['#55565e', '#5d5e66'], g: ['#5c5148', '#65584d'], t: ['#6e6258', '#776a5f'],
};

function drawTerrain(ctx, state, time) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const ch = state.map[y][x];
      const px = x * TILE, py = y * TILE;
      const colors = TILE_COLORS[ch] || TILE_COLORS['.'];
      ctx.fillStyle = colors[(x + y) % 2];
      ctx.fillRect(px, py, TILE, TILE);
      if (ch === '.') drawGrass(ctx, x, y, px, py);
      else if (ch === 'f') drawForest(ctx, x, y, px, py);
      else if (ch === 'h') drawHill(ctx, x, y, px, py);
      else if (ch === 's') drawPaddy(ctx, x, y, px, py, time);
      else if (ch === 'r') drawRiver(ctx, x, y, px, py, time);
      else if (ch === 'b') drawBridge(ctx, px, py);
      else if (ch === 'k') drawRock(ctx, x, y, px, py);
      else if (ch === 'g') drawGate(ctx, px, py, time);
      else if (ch === 't') drawShrine(ctx, px, py, time);
      ctx.strokeStyle = 'rgba(10,14,24,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }
  // Moonlit vignette + drifting mist bands over the whole board.
  const grad = ctx.createRadialGradient(BOARD_W / 2, BOARD_H / 2, 180, BOARD_W / 2, BOARD_H / 2, 620);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(8,10,26,0.38)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
  ctx.fillStyle = 'rgba(200,214,255,0.05)';
  for (let i = 0; i < 3; i++) {
    const my = ((time * 6 + i * 190) % (BOARD_H + 120)) - 60;
    ctx.beginPath();
    ctx.ellipse(BOARD_W / 2 + Math.sin(time * 0.2 + i) * 60, my, 460, 26, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGrass(ctx, x, y, px, py) {
  ctx.strokeStyle = 'rgba(150,200,130,0.5)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) {
    const gx = px + 6 + hash(x, y, i) * 52;
    const gy = py + 10 + hash(x, y, i + 20) * 46;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo(gx + 2, gy - 6, gx + (hash(x, y, i + 40) * 6 - 3), gy - 10);
    ctx.stroke();
  }
  if (hash(x, y, 77) > 0.72) {
    ctx.fillStyle = 'rgba(255,214,120,0.85)';
    ctx.beginPath();
    ctx.arc(px + 12 + hash(x, y, 78) * 40, py + 14 + hash(x, y, 79) * 36, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawForest(ctx, x, y, px, py) {
  drawGrass(ctx, x, y, px, py);
  const trees = [[20, 42, 1], [44, 36, 0.8], [32, 52, 0.65]];
  for (const [ox, oy, s] of trees) {
    const jx = (hash(x, y, ox) - 0.5) * 8;
    ctx.fillStyle = '#4a3524';
    ctx.fillRect(px + ox + jx - 2.5 * s, py + oy - 12 * s, 5 * s, 14 * s);
    for (const [r, dy, col] of [[17, -16, '#1e3d26'], [13, -26, '#26502f'], [9, -35, '#2f6339']]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px + ox + jx, py + oy + dy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(190,230,170,0.35)';
    ctx.beginPath();
    ctx.arc(px + ox + jx - 5 * s, py + oy - 38 * s, 4 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHill(ctx, x, y, px, py) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(px + 32, py + 52, 28, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  const grad = ctx.createLinearGradient(px, py + 8, px, py + 56);
  grad.addColorStop(0, '#8a8455');
  grad.addColorStop(1, '#5d5a3c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(px + 4, py + 54);
  ctx.quadraticCurveTo(px + 32, py + 2, px + 60, py + 54);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,230,180,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + 22, py + 26);
  ctx.quadraticCurveTo(px + 32, py + 12, px + 43, py + 26);
  ctx.stroke();
  drawGrass(ctx, x, y, px, py + 18);
}

function drawPaddy(ctx, x, y, px, py, time) {
  ctx.fillStyle = 'rgba(140,200,220,0.28)';
  ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
  ctx.strokeStyle = 'rgba(120,90,50,0.8)';
  ctx.lineWidth = 3;
  ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
  ctx.strokeStyle = 'rgba(170,225,150,0.85)';
  ctx.lineWidth = 1.6;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 5; i++) {
      const gx = px + 10 + i * 11 + (hash(x, y, row * 9 + i) - 0.5) * 3;
      const gy = py + 18 + row * 16;
      const sway = Math.sin(time * 1.6 + gx * 0.1) * 1.6;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.quadraticCurveTo(gx + sway, gy - 7, gx + sway * 1.6, gy - 12);
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(px + 8, py + 8 + Math.sin(time + x) * 2, 22, 3);
}

function drawRiver(ctx, x, y, px, py, time) {
  ctx.strokeStyle = 'rgba(170,215,255,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const wy = py + 14 + i * 18;
    const off = Math.sin(time * 2 + x * 1.3 + i * 2) * 4;
    ctx.beginPath();
    ctx.moveTo(px + 6 + off, wy);
    ctx.quadraticCurveTo(px + 20 + off, wy - 5, px + 34 + off, wy);
    ctx.quadraticCurveTo(px + 48 + off, wy + 5, px + 58 + off, wy);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,240,200,0.20)';
  ctx.beginPath();
  ctx.ellipse(px + 32, py + 32, 12, 5, 0.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawBridge(ctx, px, py) {
  ctx.fillStyle = '#274b73';
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = '#8a6a45';
  ctx.fillRect(px, py + 10, TILE, TILE - 20);
  ctx.strokeStyle = 'rgba(60,40,20,0.7)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(px + i * 16, py + 10);
    ctx.lineTo(px + i * 16, py + TILE - 10);
    ctx.stroke();
  }
  ctx.fillStyle = '#6e5233';
  ctx.fillRect(px, py + 6, TILE, 5);
  ctx.fillRect(px, py + TILE - 11, TILE, 5);
}

function drawRock(ctx, x, y, px, py) {
  const grad = ctx.createLinearGradient(px, py + 10, px, py + 56);
  grad.addColorStop(0, '#7c7e88');
  grad.addColorStop(1, '#43444c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(px + 8, py + 54);
  ctx.lineTo(px + 16, py + 24);
  ctx.lineTo(px + 30, py + 10);
  ctx.lineTo(px + 48, py + 18);
  ctx.lineTo(px + 57, py + 54);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(220,228,255,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + 30, py + 10);
  ctx.lineTo(px + 34, py + 34);
  ctx.lineTo(px + 26, py + 50);
  ctx.stroke();
  if (hash(x, y, 5) > 0.5) drawGrass(ctx, x, y, px, py + 26);
}

function drawGate(ctx, px, py, time) {
  // Candi bentar: the split gate, two stepped halves with a lantern heart.
  ctx.fillStyle = '#7d6a58';
  for (const side of [0, 1]) {
    const gx = side === 0 ? px + 6 : px + 38;
    for (let i = 0; i < 4; i++) {
      const w = 20 - i * 3.4;
      const inset = side === 0 ? i * 2.2 : 20 - w - i * 2.2;
      ctx.fillRect(gx + inset, py + 52 - (i + 1) * 11, w, 11);
    }
  }
  ctx.strokeStyle = 'rgba(40,28,18,0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 6, py + 8, 20, 44);
  ctx.strokeRect(px + 38, py + 8, 20, 44);
  const glow = 0.75 + Math.sin(time * 3) * 0.25;
  ctx.fillStyle = `rgba(255,190,90,${0.35 * glow})`;
  ctx.beginPath();
  ctx.arc(px + 32, py + 30, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(px + 32, py + 30, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawShrine(ctx, px, py, time) {
  ctx.fillStyle = '#8a7a68';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(px + 6 + i * 6, py + 50 - i * 12, TILE - 12 - i * 12, 12);
  }
  ctx.strokeStyle = 'rgba(50,38,26,0.65)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    ctx.strokeRect(px + 6 + i * 6, py + 50 - i * 12, TILE - 12 - i * 12, 12);
  }
  const glow = 0.7 + Math.sin(time * 2.2) * 0.3;
  ctx.fillStyle = `rgba(255,170,80,${0.4 * glow})`;
  ctx.beginPath();
  ctx.arc(px + 32, py + 16, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffcf87';
  ctx.fillRect(px + 29, py + 10, 6, 9);
}

// One unit, drawn from shapes: body robe, head with headband, and a weapon
// silhouette per class so classes read at a glance when shrunk.
function drawUnit(ctx, unit, time) {
  const cx = unit.px + TILE / 2;
  const baseY = unit.py + TILE - 8;
  const bob = unit.hp > 0 ? Math.sin(time * 2.4 + unit.id * 1.7) * 1.4 : 0;
  const done = unit.side === 'party' && unit.acted;
  ctx.save();
  if (done) ctx.globalAlpha = 0.55;
  // Shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 2, 17, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'party' ? '#ffd98a' : '#ff7a85';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 2, 17, 5.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  const robe = unit.side === 'party' ? '#2e4a7a' : '#5e2a33';
  const trim = unit.color;
  const mounted = unit.weapon === 'lance';
  const topY = baseY - (mounted ? 42 : 34) + bob;
  const robeBase = mounted ? baseY - 13 : baseY;
  if (mounted) drawHorse(ctx, cx, baseY, unit);
  // Robe: a tapered trapezoid with a sash in the class colour. Riders sit
  // higher so the horse reads beneath them.
  ctx.fillStyle = robe;
  ctx.beginPath();
  ctx.moveTo(cx - 11, robeBase);
  ctx.lineTo(cx - 7, topY + 8);
  ctx.lineTo(cx + 7, topY + 8);
  ctx.lineTo(cx + 11, robeBase);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.moveTo(cx - 8.5, robeBase - 5);
  ctx.lineTo(cx + 8.5, robeBase - 11);
  ctx.lineTo(cx + 9.5, robeBase - 5);
  ctx.lineTo(cx - 7.5, robeBase + 1);
  ctx.closePath();
  ctx.fill();
  // Head + udeng headband.
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath();
  ctx.arc(cx, topY, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.arc(cx, topY - 2.5, 7.8, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - 8, topY - 4.5, 16, 3.4);
  ctx.fillStyle = '#2a1c12';
  ctx.fillRect(cx - 3.6, topY + 0.5, 2, 2.4);
  ctx.fillRect(cx + 1.8, topY + 0.5, 2, 2.4);

  drawWeapon(ctx, unit, cx, topY, baseY, bob);
  ctx.restore();

  // HP bar + name initial plate.
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(10,12,20,0.75)';
  ctx.fillRect(cx - 17, unit.py + 3, 34, 6);
  ctx.fillStyle = frac > 0.5 ? '#7ed492' : frac > 0.25 ? '#ffc65c' : '#ff6b6b';
  ctx.fillRect(cx - 16, unit.py + 4, 32 * frac, 4);
  if (unit.burn > 0) {
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath();
    ctx.arc(cx + 14, unit.py + 6, 4 + Math.sin(time * 9) * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (unit.boss) {
    ctx.fillStyle = '#ffd54f';
    ctx.font = 'bold 11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('♛', cx, unit.py - 1);
  }
}

function drawHorse(ctx, cx, baseY, unit) {
  ctx.fillStyle = unit.side === 'party' ? '#6d4c41' : '#4e342e';
  ctx.beginPath();
  ctx.ellipse(cx, baseY - 12, 19, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + 13, baseY - 16);
  ctx.lineTo(cx + 24, baseY - 28);
  ctx.lineTo(cx + 29, baseY - 24);
  ctx.lineTo(cx + 19, baseY - 10);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = unit.side === 'party' ? '#5d4037' : '#3e2723';
  ctx.lineWidth = 3.4;
  for (const lx of [-13, -6, 8, 14]) {
    ctx.beginPath();
    ctx.moveTo(cx + lx, baseY - 8);
    ctx.lineTo(cx + lx + (lx > 0 ? 2 : -2), baseY + 1);
    ctx.stroke();
  }
  ctx.strokeStyle = '#2d1b12';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx - 18, baseY - 16);
  ctx.quadraticCurveTo(cx - 25, baseY - 8, cx - 22, baseY);
  ctx.stroke();
}

function drawWeapon(ctx, unit, cx, topY, baseY, bob) {
  const handX = cx + 10, handY = topY + 16;
  ctx.lineCap = 'round';
  if (unit.weapon === 'blade') {
    // Wavy keris.
    ctx.strokeStyle = '#e8ecf4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    for (let i = 1; i <= 4; i++) {
      ctx.lineTo(handX + i * 4.4, handY - i * 4.6 + (i % 2 ? 2.4 : -2.4));
    }
    ctx.stroke();
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(handX - 3, handY + 3);
    ctx.lineTo(handX, handY);
    ctx.stroke();
  } else if (unit.weapon === 'spear' || unit.weapon === 'lance') {
    ctx.strokeStyle = '#a9743f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + 13, baseY - 2);
    ctx.lineTo(cx + 19, topY - 16 + bob);
    ctx.stroke();
    ctx.fillStyle = '#e8ecf4';
    ctx.beginPath();
    ctx.moveTo(cx + 19, topY - 24 + bob);
    ctx.lineTo(cx + 15.5, topY - 13 + bob);
    ctx.lineTo(cx + 22.5, topY - 13 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = unit.color;
    ctx.beginPath();
    ctx.moveTo(cx + 18, topY - 13 + bob);
    ctx.lineTo(cx + 27, topY - 8 + bob);
    ctx.lineTo(cx + 18, topY - 4 + bob);
    ctx.closePath();
    ctx.fill();
  } else if (unit.weapon === 'bow') {
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx + 13, topY + 12, 15, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.85)';
    ctx.lineWidth = 1.2;
    const ax = cx + 13 + Math.cos(-Math.PI * 0.42) * 15;
    const ay = topY + 12 + Math.sin(-Math.PI * 0.42) * 15;
    const bx = cx + 13 + Math.cos(Math.PI * 0.42) * 15;
    const by = topY + 12 + Math.sin(Math.PI * 0.42) * 15;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(cx + 9, topY + 12);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.strokeStyle = '#d8c9a3';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + 9, topY + 12);
    ctx.lineTo(cx + 27, topY + 12);
    ctx.stroke();
  } else if (unit.weapon === 'flask') {
    ctx.fillStyle = '#ff8a3c';
    ctx.beginPath();
    ctx.arc(handX + 3, handY - 4, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.arc(handX + 1, handY - 6, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a4a21';
    ctx.fillRect(handX + 1, handY - 14, 4.5, 5);
  } else if (unit.weapon === 'staff') {
    ctx.strokeStyle = '#a9743f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + 13, baseY);
    ctx.lineTo(cx + 15, topY - 12 + bob);
    ctx.stroke();
    ctx.fillStyle = '#b8f0c8';
    ctx.beginPath();
    ctx.arc(cx + 15, topY - 16 + bob, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + 13.5, topY - 18 + bob, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function tileOverlay(ctx, tiles, fill, stroke) {
  for (const [x, y] of tiles) {
    ctx.fillStyle = fill;
    ctx.fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
}

// view: { state, time, moveTiles, rangeTiles, abilityTiles, path, cursor,
//         selected, hoverUnit, floaters, projectiles }
export function drawBoard(ctx, view) {
  const { state, time } = view;
  ctx.clearRect(0, 0, BOARD_W, BOARD_H);
  drawTerrain(ctx, state, time);
  if (view.moveTiles) tileOverlay(ctx, view.moveTiles, 'rgba(90,160,255,0.20)', 'rgba(160,205,255,0.75)');
  if (view.rangeTiles) tileOverlay(ctx, view.rangeTiles, 'rgba(255,80,90,0.16)', 'rgba(255,120,130,0.55)');
  if (view.abilityTiles) tileOverlay(ctx, view.abilityTiles, 'rgba(255,160,60,0.36)', 'rgba(255,205,120,0.9)');
  if (view.healTiles) tileOverlay(ctx, view.healTiles, 'rgba(120,255,170,0.30)', 'rgba(180,255,205,0.85)');

  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = 'rgba(255,240,190,0.95)';
    ctx.lineWidth = 3.4;
    ctx.setLineDash([2, 7]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    view.path.forEach(([x, y], i) => {
      const cx = x * TILE + TILE / 2, cy = y * TILE + TILE / 2;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const units = state.units.filter((u) => u.hp > 0).sort((a, b) => a.py - b.py);
  for (const unit of units) drawUnit(ctx, unit, time);

  if (view.selected && view.selected.hp > 0) {
    const u = view.selected;
    const pulse = 2 + Math.sin(time * 5) * 1.2;
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(u.x * TILE + 3 - pulse / 2, u.y * TILE + 3 - pulse / 2,
      TILE - 6 + pulse, TILE - 6 + pulse);
  }
  if (view.cursor) {
    const { x, y } = view.cursor;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.2;
    const px = x * TILE, py = y * TILE, c = 13;
    for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(px + sx * TILE + dx * 3, py + sy * TILE + dy * (3 + c));
      ctx.lineTo(px + sx * TILE + dx * 3, py + sy * TILE + dy * 3);
      ctx.lineTo(px + sx * TILE + dx * (3 + c), py + sy * TILE + dy * 3);
      ctx.stroke();
    }
  }

  for (const p of view.projectiles || []) {
    const t = Math.min(1, p.t);
    const x = p.x0 + (p.x1 - p.x0) * t;
    const y = p.y0 + (p.y1 - p.y0) * t - Math.sin(t * Math.PI) * p.arc;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(x, y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - (p.x1 - p.x0) * 0.06, y - (p.y1 - p.y0) * 0.06 + 4);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  for (const f of view.floaters || []) {
    ctx.globalAlpha = Math.max(0, 1 - f.t);
    ctx.font = `bold ${f.big ? 25 : 19}px Georgia, serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,10,20,0.85)';
    const fy = f.y - f.t * 42;
    ctx.strokeText(f.text, f.x, fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, fy);
    ctx.globalAlpha = 1;
  }
}
