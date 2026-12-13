// BARISAN REMBULAN — rules engine: movement, ranges, combat forecast, AI.
// Pure logic over the battle state; rendering and input live elsewhere.
import { COLS, ROWS, TERRAIN } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(state, x, y) {
  return TERRAIN[state.map[y][x]] || TERRAIN['.'];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

// Deterministic seeded RNG so a battle replays the same way every load.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Dijkstra over terrain costs. Enemies block passage; allies can be passed
// through but not stopped on. Returns Map key -> {cost, path:[[x,y]...]}.
export function reachableTiles(state, unit) {
  const best = new Map();
  const start = key(unit.x, unit.y);
  best.set(start, { cost: 0, path: [[unit.x, unit.y]] });
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    const curEntry = best.get(key(cur.x, cur.y));
    if (!curEntry || cur.cost > curEntry.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const terr = terrainAt(state, nx, ny);
      if (terr.blocked) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terr.cost;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { cost, path: [...curEntry.path, [nx, ny]] });
        queue.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot end on an occupied tile (own start tile stays legal).
  for (const k of [...best.keys()]) {
    if (k === start) continue;
    const [x, y] = k.split(',').map(Number);
    if (unitAt(state, x, y)) best.delete(k);
  }
  return best;
}

// Effective attack range from a tile: high ground stretches ranged weapons.
export function rangeFrom(state, unit, x, y) {
  const [lo, hi] = unit.range;
  const bonus = terrainAt(state, x, y).high && hi > 1 ? 1 : 0;
  return [lo, hi + bonus];
}

export function tilesInRange(state, unit, x, y) {
  const [lo, hi] = rangeFrom(state, unit, x, y);
  const tiles = [];
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const d = Math.abs(tx - x) + Math.abs(ty - y);
      if (d >= lo && d <= hi) tiles.push([tx, ty]);
    }
  }
  return tiles;
}

// Targets a unit could strike (or heal) standing on tile (x, y).
export function targetsFrom(state, unit, x, y) {
  const [lo, hi] = rangeFrom(state, unit, x, y);
  return state.units.filter((other) => {
    if (other.hp <= 0 || other === unit) return false;
    const d = Math.abs(other.x - x) + Math.abs(other.y - y);
    if (d < lo || d > hi) return false;
    if (unit.healer) return other.side === unit.side && other.hp < other.maxHp;
    return other.side !== unit.side;
  });
}

// Combat forecast: the numbers the player sees before committing.
// Hit chance falls with the defender's terrain; damage is attack minus
// defence and terrain, with a small variance band shown as a range.
export function forecast(state, attacker, defender, fromX = attacker.x, fromY = attacker.y, power = 1) {
  const terr = terrainAt(state, defender.x, defender.y);
  const highBonus = terrainAt(state, fromX, fromY).high && !terr.high ? 10 : 0;
  const hit = Math.max(35, Math.min(100, 92 - terr.avoid + highBonus));
  const base = Math.max(1, Math.round(attacker.atk * power) - defender.def - terr.def);
  const crit = attacker.crit || 0;
  let counter = null;
  if (defender.hp > base && !defender.healer) {
    const [lo, hi] = rangeFrom(state, defender, defender.x, defender.y);
    const d = Math.abs(defender.x - fromX) + Math.abs(defender.y - fromY);
    if (d >= lo && d <= hi) {
      const aTerr = terrainAt(state, fromX, fromY);
      counter = {
        hit: Math.max(35, Math.min(100, 92 - aTerr.avoid)),
        dmg: Math.max(1, defender.atk - attacker.def - aTerr.def),
      };
    }
  }
  return { hit, dmg: base, dmgLo: Math.max(1, base - 1), dmgHi: base + 2, crit, counter,
    lethal: base >= defender.hp };
}

// Resolve one strike. Returns an event describing what happened so the
// presentation layer can animate floaters and write the battle log.
export function strike(state, attacker, defender, power = 1, canCounter = true) {
  const f = forecast(state, attacker, defender, attacker.x, attacker.y, power);
  const roll = state.rng() * 100;
  const event = { attacker, defender, hit: roll < f.hit, crit: false, dmg: 0, counter: null };
  if (event.hit) {
    event.crit = state.rng() * 100 < f.crit;
    const variance = Math.floor(state.rng() * 4) - 1;
    event.dmg = Math.max(1, f.dmg + variance) * (event.crit ? 2 : 1);
    defender.hp = Math.max(0, defender.hp - event.dmg);
  }
  if (canCounter && defender.hp > 0 && f.counter) {
    const cRoll = state.rng() * 100;
    const c = { hit: cRoll < f.counter.hit, dmg: 0 };
    if (c.hit) {
      c.dmg = Math.max(1, f.counter.dmg + Math.floor(state.rng() * 3) - 1);
      attacker.hp = Math.max(0, attacker.hp - c.dmg);
    }
    event.counter = c;
  }
  return event;
}

export function healAmount(healer) {
  return 10 + Math.floor(healer.atk / 2);
}

// --- Enemy AI -------------------------------------------------------------
// Score every (destination, target) pair: kills first, then expected damage
// weighted toward wounded and fragile targets, minus the counter risk,
// plus a small pull toward good terrain and toward the nearest foe so the
// band advances instead of camping. Healers on the enemy side do not exist;
// arsonists value splash tiles that catch two or more militia.
export function planEnemyMove(state, unit) {
  const reach = reachableTiles(state, unit);
  let best = null;
  const foes = state.units.filter((u) => u.hp > 0 && u.side !== unit.side);
  if (!foes.length) return null;
  for (const [k, entry] of reach) {
    const [x, y] = k.split(',').map(Number);
    const terr = terrainAt(state, x, y);
    const nearest = Math.min(...foes.map((f) => Math.abs(f.x - x) + Math.abs(f.y - y)));
    let score = terr.def * 1.2 + terr.avoid * 0.03 - nearest * 0.55;
    let target = null;
    for (const foe of targetsFrom(state, unit, x, y)) {
      const f = forecast(state, unit, foe, x, y);
      let value = (f.hit / 100) * Math.min(f.dmg, foe.hp);
      if (f.lethal) value += 14;
      value += (1 - foe.hp / foe.maxHp) * 4;
      if (foe.healer) value += 3;
      if (f.counter) value -= (f.counter.hit / 100) * f.counter.dmg * 0.7;
      if (unit.splash) {
        const caught = foes.filter((o) => o !== foe && manhattan(o, foe) <= 1).length;
        value += caught * 5;
      }
      if (!target || value > target.value) target = { foe, value };
    }
    if (target) score += target.value * 2.2;
    if (!best || score > best.score) {
      best = { x, y, path: entry.path, target: target ? target.foe : null, score };
    }
  }
  return best;
}

export function alive(state, side) {
  return state.units.filter((u) => u.hp > 0 && u.side === side);
}

// Victory: no foes left (or the boss fell). Defeat: the militia is wiped.
export function battleOutcome(state) {
  const party = alive(state, 'party').length;
  const foes = alive(state, 'foe');
  if (party === 0) return 'defeat';
  if (foes.length === 0) return 'victory';
  if (state.bossId && !state.units.some((u) => u.id === state.bossId && u.hp > 0)) {
    return 'victory';
  }
  return null;
}
