// BARISAN REMBULAN — battle flow, input, campaign and presentation.
// Rules live in engine.js, drawing in render.js, content in data.js.
import { COLS, ROWS, TERRAIN, CLASSES, FOES, MISSIONS, DIFFICULTIES } from './data.js';
import {
  key, inBoard, manhattan, terrainAt, unitAt, makeRng, reachableTiles,
  rangeFrom, tilesInRange, targetsFrom, forecast, strike, healAmount,
  planEnemyMove, alive, battleOutcome,
} from './engine.js';
import { TILE, drawBoard } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 20261213);

let state = null;          // current battle
let mode = 'menu';         // menu | select | moved | ability | busy | over
let selected = null;       // unit being ordered
let reach = null;          // Map of reachable tiles for selected
let cursor = { x: 4, y: 4 };
let hover = null;          // tile under mouse
let hoverFoe = null;       // foe whose forecast is shown
let forecastFrom = null;   // tile the forecast is computed from
let undoSnapshot = null;   // position before the selected unit moved
let paused = false;
let helpOpen = false;
let difficulty = DIFFICULTIES[1];
let campaign = { unlocked: 1, stars: {}, progress: {} };
let floaters = [];
let projectiles = [];
let bannerTimer = 0;

try {
  const saved = JSON.parse(localStorage.getItem('barisan-rembulan') || 'null');
  if (saved) campaign = saved;
} catch (e) { /* fresh campaign */ }
function saveCampaign() {
  try { localStorage.setItem('barisan-rembulan', JSON.stringify(campaign)); } catch (e) { /* private mode */ }
}

// --- battle setup ---------------------------------------------------------
let nextId = 1;
function makeUnit(spec, side) {
  const base = side === 'party' ? CLASSES[spec.cls] : FOES[spec.cls];
  const prog = side === 'party' ? campaign.progress[spec.name] : null;
  const hpScale = side === 'foe' ? difficulty.foeHp : 1;
  const maxHp = Math.round(base.hp * hpScale) + (prog ? prog.bonusHp : 0);
  return {
    id: nextId++, cls: spec.cls, name: spec.name, side,
    className: base.name, classEn: base.en,
    x: spec.x, y: spec.y, px: spec.x * TILE, py: spec.y * TILE,
    hp: maxHp, maxHp,
    atk: base.atk + (side === 'foe' ? difficulty.foeAtk : 0) + (prog ? prog.bonusAtk : 0),
    def: base.def + (prog ? prog.bonusDef : 0),
    move: base.move, range: base.range, speed: base.speed, crit: base.crit,
    color: base.color, weapon: base.weapon, healer: !!base.healer,
    splash: !!base.splash, boss: !!base.boss,
    ability: base.ability || null, blurb: base.blurb || '',
    acted: false, cd: 0, burn: 0, movedTiles: 0,
    level: prog ? prog.level : 1, xp: prog ? prog.xp : 0,
  };
}

function startBattle(mission, seed = SEED) {
  nextId = 1;
  state = {
    mission, map: mission.map.map((row) => row.split('')),
    units: [], round: 1, phase: 'party', rng: makeRng(seed),
    log: [], deaths: 0, bossId: null, reinforcementsDone: false,
  };
  for (const spec of mission.party) state.units.push(makeUnit(spec, 'party'));
  for (const spec of mission.foes) {
    const foe = makeUnit(spec, 'foe');
    if (foe.boss) state.bossId = foe.id;
    state.units.push(foe);
  }
  selected = null; reach = null; mode = 'select';
  hoverFoe = null; undoSnapshot = null; floaters = []; projectiles = [];
  log(`<span class="gold">${mission.title} — ${mission.en}.</span> ${mission.objective}`);
  log(mission.intro);
  $('objective').textContent = 'Objective: ' + mission.objective;
  $('missionChip').innerHTML = `<b>${mission.title}</b> · ${difficulty.name}`;
  hideOverlay();
  selectUnit(alive(state, 'party')[0]);
  refreshPanels();
}

function generateSkirmish(seed) {
  const rng = makeRng(seed);
  const rows = [];
  const riverCol = 6 + Math.floor(rng() * 2);
  const bridgeRow = 2 + Math.floor(rng() * 5);
  for (let y = 0; y < ROWS; y++) {
    let row = '';
    for (let x = 0; x < COLS; x++) {
      if (x === riverCol) { row += y === bridgeRow ? 'b' : 'r'; continue; }
      const r = rng();
      if (x < 3 || x > 9) row += r < 0.16 ? 'f' : r < 0.24 ? 's' : '.';
      else row += r < 0.2 ? 'f' : r < 0.3 ? 'h' : r < 0.38 ? 's' : r < 0.44 ? 'k' : '.';
    }
    rows.push(row);
  }
  const clear = (x, y) => { rows[y] = rows[y].substring(0, x) + '.' + rows[y].substring(x + 1); };
  const partySpecs = [
    ['penunggang', 2, 4, 'Galih'], ['penombak', 3, 3, 'Sari'], ['pendekar', 3, 5, 'Bimo'],
    ['pemanah', 1, 2, 'Laras'], ['peramu', 1, 6, 'Dewi'], ['tabib', 0, 4, 'Ayu'],
  ].map(([cls, x, y, name]) => { clear(x, y); return { cls, x, y, name }; });
  const foeKinds = ['perompak', 'penjaga', 'pemanahGelap', 'pembakar', 'penunggangGelap', 'perompak'];
  const foeSpecs = foeKinds.map((cls, i) => {
    const x = 10 + (i % 2), y = 1 + i + Math.floor(rng() * 2);
    clear(x, Math.min(8, y));
    return { cls, x, y: Math.min(8, y), name: ['Kala', 'Bregas', 'Sinta', 'Lava', 'Bayu', 'Jaka'][i] };
  });
  return {
    id: 'skirmish', title: 'Latihan Bebas', en: 'Skirmish',
    objective: 'Defeat the raiding band on a fresh map.',
    intro: 'A new stretch of river road, scouted at moonrise. Same militia, new ground.',
    map: rows, party: partySpecs, foes: foeSpecs, par: 8,
  };
}

// --- logging / panels -----------------------------------------------------
function log(html) {
  if (!state) return;
  state.log.push(html);
  const el = $('log');
  el.innerHTML = state.log.slice(-40).map((l) => `<div>${l}</div>`).join('');
  el.scrollTop = el.scrollHeight;
}

function refreshPanels() {
  if (!state) return;
  $('roundChip').innerHTML = `Round <b>${state.round}</b>`;
  $('phaseChip').innerHTML = state.phase === 'party'
    ? '<b>Your turn</b> — ' + alive(state, 'party').filter((u) => !u.acted).length + ' ready'
    : state.phase === 'foe' ? '<b>Raiders move…</b>' : '<b>Battle over</b>';
  renderTurnOrder();
  renderUnitCard();
  renderForecast();
  renderActions();
}

function renderTurnOrder() {
  const pip = (u) => {
    const initial = u.name[0];
    const cls = ['turn-pip', u.side === 'foe' ? 'foe' : '', u.acted && u.side === 'party' ? 'acted' : '',
      (selected === u || state.activeFoe === u) ? 'active' : ''].join(' ');
    return `<span class="${cls}" title="${u.name} · ${u.className} · HP ${u.hp}/${u.maxHp}">` +
      `<span class="dot" style="background:${u.color}">${initial}</span>${u.name} ${u.hp}♥</span>`;
  };
  const party = alive(state, 'party').sort((a, b) => b.speed - a.speed);
  const foes = alive(state, 'foe').sort((a, b) => b.speed - a.speed);
  $('turnOrder').innerHTML =
    party.map(pip).join('') + '<span class="turn-sep">➤</span>' + foes.map(pip).join('');
}

function cardUnit() {
  if (hover) {
    const u = unitAt(state, hover.x, hover.y);
    if (u) return u;
  }
  return selected || alive(state, 'party')[0] || state.units[0];
}

function renderUnitCard() {
  const u = cardUnit();
  if (!u) { $('unitCard').innerHTML = ''; return; }
  const terr = terrainAt(state, u.x, u.y);
  const range = rangeFrom(state, u, u.x, u.y);
  const ability = u.ability
    ? `<div class="ability">✦ <b>${u.ability.name}</b> (${u.ability.en}) — ${u.ability.desc}` +
      (u.cd > 0 ? ` <span class="cd">ready in ${u.cd} round${u.cd > 1 ? 's' : ''}</span>` : '') + '</div>'
    : '';
  $('unitCard').innerHTML = `
    <div class="name">${u.name} <span class="cls">· ${u.className} — ${u.classEn}${u.side === 'party' ? ' · Lv ' + u.level : ''}</span></div>
    <div class="hpbar ${u.side === 'foe' ? 'foe' : ''}"><i style="width:${(u.hp / u.maxHp) * 100}%"></i></div>
    <div class="statgrid">
      <div class="stat"><b>${u.hp}/${u.maxHp}</b><span>Health</span></div>
      <div class="stat"><b>${u.atk}</b><span>Attack</span></div>
      <div class="stat"><b>${u.def}</b><span>Defence</span></div>
      <div class="stat"><b>${u.move}</b><span>Move</span></div>
      <div class="stat"><b>${range[0]}–${range[1]}</b><span>Range</span></div>
      <div class="stat"><b>${u.crit}%</b><span>Crit</span></div>
      <div class="stat"><b>${terr.name}</b><span>${terr.en}</span></div>
      <div class="stat"><b>${terr.def > 0 ? '+' + terr.def + ' def' : terr.avoid ? terr.avoid + '% dodge' : '—'}</b><span>Terrain</span></div>
    </div>
    ${u.burn > 0 ? '<div class="ability">🔥 Burning — takes 4 damage at phase start.</div>' : ''}
    ${ability}
    ${u.blurb ? `<div class="ability" style="color:#aeb9e2;font-style:italic">${u.blurb}</div>` : ''}`;
}

function renderForecast() {
  const el = $('forecast');
  if (!selected || !hoverFoe || hoverFoe.hp <= 0 || selected.side !== 'party') {
    el.className = 'card'; el.innerHTML = ''; return;
  }
  const from = forecastFrom || selected;
  if (selected.healer && hoverFoe.side === 'party') {
    el.className = 'card show';
    el.innerHTML = `<h3>Forecast — mend</h3><div class="vs"><b>${selected.name}</b><span>✚</span><b>${hoverFoe.name}</b></div>
      <div class="nums"><span>Restores <b>${Math.min(healAmount(selected), hoverFoe.maxHp - hoverFoe.hp)} HP</b></span>
      <span>${hoverFoe.hp} → ${Math.min(hoverFoe.maxHp, hoverFoe.hp + healAmount(selected))} ♥</span></div>`;
    return;
  }
  if (hoverFoe.side !== 'foe') { el.className = 'card'; el.innerHTML = ''; return; }
  const f = forecast(state, selected, hoverFoe, from.x, from.y);
  el.className = 'card show';
  el.innerHTML = `<h3>Forecast — strike</h3>
    <div class="vs"><b>${selected.name}</b><span>⚔</span><b>${hoverFoe.name}</b></div>
    <div class="nums">
      <span>Hit <b>${f.hit}%</b></span>
      <span>Damage <b>${f.dmgLo}–${f.dmgHi}</b></span>
      <span>Crit <b>${f.crit}%</b></span>
      ${f.lethal ? '<span class="lethal">likely kill ✦</span>' : ''}
      ${f.counter ? `<span class="counter">Counter ${f.counter.hit}% · ~${f.counter.dmg} dmg</span>` : '<span>no counter</span>'}
    </div>`;
}

function renderActions() {
  const el = $('actions');
  if (!state || state.phase !== 'party' || mode === 'busy' || mode === 'over') {
    el.innerHTML = '<button class="act" disabled>Raiders are moving…</button>';
    if (mode === 'over') el.innerHTML = '<button class="act" id="btnMenu">Campaign map</button>';
    const m = $('btnMenu');
    if (m) m.onclick = showMenu;
    return;
  }
  const u = selected;
  const buttons = [];
  if (mode === 'moved' && u) {
    const targets = targetsFrom(state, u, u.x, u.y);
    buttons.push(`<button class="act primary" id="btnStrike" ${targets.length ? '' : 'disabled'}>` +
      `${u.healer ? '✚ Mend' : '⚔ Strike'}${targets.length ? ' — click a target' : ' (none in range)'}</button>`);
    if (u.ability) {
      const chargeBlocked = u.cls === 'penunggang' && u.movedTiles < 3;
      buttons.push(`<button class="act" id="btnAbility" ${u.cd > 0 || chargeBlocked ? 'disabled' : ''}>` +
        `✦ ${u.ability.name}${u.cd > 0 ? ` (${u.cd})` : chargeBlocked ? ' (move 3+)' : ''}</button>`);
    }
    buttons.push('<button class="act" id="btnWait">Wait</button>');
    buttons.push('<button class="act" id="btnUndo">↩ Undo move</button>');
  } else if (mode === 'ability' && u) {
    buttons.push(`<button class="act armed" id="btnAbilityCancel">✦ ${u.ability.name} — click a tile (Esc cancels)</button>`);
  } else {
    buttons.push('<button class="act" id="btnNext">Tab · Next unit</button>');
    buttons.push('<button class="act" id="btnHelp">? Help</button>');
  }
  buttons.push('<button class="act primary" id="btnEnd">End turn ➤</button>');
  el.innerHTML = buttons.join('');
  const on = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  on('btnEnd', endPartyTurn);
  on('btnNext', cycleUnit);
  on('btnHelp', showHelp);
  on('btnWait', () => finishUnit(selected));
  on('btnUndo', undoMove);
  on('btnAbility', beginAbility);
  on('btnAbilityCancel', () => { mode = 'moved'; refreshPanels(); });
  on('btnStrike', () => { sfx.select(); });
}

// --- selection & movement -------------------------------------------------
function selectUnit(unit) {
  if (!unit || unit.hp <= 0) return;
  selected = unit;
  cursor = { x: unit.x, y: unit.y };
  if (unit.side === 'party' && !unit.acted && state.phase === 'party') {
    reach = reachableTiles(state, unit);
    mode = 'select';
  } else {
    reach = null;
  }
  hoverFoe = null;
  refreshPanels();
}

function cycleUnit() {
  const ready = alive(state, 'party').filter((u) => !u.acted);
  if (!ready.length) return;
  const idx = ready.indexOf(selected);
  selectUnit(ready[(idx + 1) % ready.length]);
  sfx.select();
}

function sleep(ms) {
  return new Promise((resolve) => {
    const step = () => {
      if (paused || helpOpen) { setTimeout(step, 120); return; }
      setTimeout(resolve, ms);
    };
    step();
  });
}

async function animatePath(unit, path) {
  for (let i = 1; i < path.length; i++) {
    const [tx, ty] = path[i];
    const x0 = unit.px, y0 = unit.py;
    const x1 = tx * TILE, y1 = ty * TILE;
    const started = performance.now();
    await new Promise((resolve) => {
      const frame = (now) => {
        const t = Math.min(1, (now - started) / 110);
        unit.px = x0 + (x1 - x0) * t;
        unit.py = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 5;
        if (t < 1) requestAnimationFrame(frame); else resolve();
      };
      requestAnimationFrame(frame);
    });
    unit.x = tx; unit.y = ty;
  }
  unit.px = unit.x * TILE; unit.py = unit.y * TILE;
}

function addFloater(unit, text, color, big = false) {
  floaters.push({
    x: unit.px + TILE / 2, y: unit.py + 6, text, color, big, t: 0,
  });
}

async function moveSelectedTo(x, y) {
  const entry = reach && reach.get(key(x, y));
  if (!entry || !selected) return false;
  undoSnapshot = { x: selected.x, y: selected.y };
  mode = 'busy';
  selected.movedTiles = entry.path.length - 1;
  sfx.move();
  await animatePath(selected, entry.path);
  mode = 'moved';
  reach = null;
  hoverFoe = null;
  const targets = targetsFrom(state, selected, selected.x, selected.y);
  if (targets.length) hoverFoe = targets[0], forecastFrom = selected;
  refreshPanels();
  return true;
}

function undoMove() {
  if (!selected || !undoSnapshot || mode !== 'moved') return;
  selected.x = undoSnapshot.x; selected.y = undoSnapshot.y;
  selected.px = selected.x * TILE; selected.py = selected.y * TILE;
  selected.movedTiles = 0;
  undoSnapshot = null;
  sfx.cancel();
  selectUnit(selected);
}

// --- combat resolution ----------------------------------------------------
function gainXp(unit, amount) {
  if (unit.side !== 'party') return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level += 1;
    unit.maxHp += 4; unit.hp = Math.min(unit.maxHp, unit.hp + 8);
    if (unit.level % 2 === 0) unit.atk += 1; else unit.def += 1;
    addFloater(unit, 'LEVEL UP!', '#ffd54f', true);
    log(`<span class="gold">${unit.name} reaches level ${unit.level}!</span>`);
    sfx.heal();
  }
  campaign.progress[unit.name] = {
    level: unit.level, xp: unit.xp,
    bonusHp: (campaign.progress[unit.name]?.bonusHp || 0) + 0,
    bonusAtk: unit.atk - CLASSES[unit.cls].atk,
    bonusDef: unit.def - CLASSES[unit.cls].def,
  };
  campaign.progress[unit.name].bonusHp = unit.maxHp - CLASSES[unit.cls].hp;
  saveCampaign();
}

async function animateStrike(attacker, defender) {
  const ranged = manhattan(attacker, defender) > 1;
  if (ranged) {
    projectiles.push({
      x0: attacker.px + TILE / 2, y0: attacker.py + 22,
      x1: defender.px + TILE / 2, y1: defender.py + 26,
      t: 0, arc: 46, r: attacker.weapon === 'flask' ? 6 : 3.4,
      color: attacker.weapon === 'flask' ? '#ff9a3c' : '#ffe9a8',
    });
    sfx.swing();
    await sleep(300);
    projectiles = [];
  } else {
    sfx.swing();
    const dx = Math.sign(defender.x - attacker.x) * 13;
    const dy = Math.sign(defender.y - attacker.y) * 13;
    attacker.px += dx; attacker.py += dy;
    await sleep(130);
    attacker.px -= dx; attacker.py -= dy;
  }
}

function reportStrike(event) {
  const { attacker, defender } = event;
  if (!event.hit) {
    addFloater(defender, 'MISS', '#b9c2e4');
    log(`${attacker.name} strikes at ${defender.name} — <span class="bad">miss!</span> ` +
      `(${terrainAt(state, defender.x, defender.y).en} cover)`);
    sfx.miss();
  } else {
    addFloater(defender, (event.crit ? 'CRIT ' : '') + '-' + event.dmg,
      event.crit ? '#ffd54f' : '#ff8a94', event.crit);
    log(`${attacker.name} hits ${defender.name} for <b>${event.dmg}</b>` +
      (event.crit ? ' <span class="gold">(critical!)</span>' : '') +
      (defender.hp <= 0 ? ` — <span class="good">${defender.name} falls!</span>` : ` (${defender.hp} ♥ left)`));
    if (event.crit) sfx.crit(); else sfx.hit();
    gainXp(attacker, defender.hp <= 0 ? 45 : 18);
    if (defender.hp <= 0) { sfx.fall(); if (defender.side === 'party') state.deaths++; }
  }
  if (event.counter) {
    if (event.counter.hit) {
      addFloater(attacker, '-' + event.counter.dmg, '#ffb37a');
      log(`${defender.name} counters for <b>${event.counter.dmg}</b>` +
        (attacker.hp <= 0 ? ` — <span class="bad">${attacker.name} falls!</span>` : ''));
      if (attacker.hp <= 0) { sfx.fall(); if (attacker.side === 'party') state.deaths++; }
    } else {
      addFloater(attacker, 'MISS', '#b9c2e4');
      log(`${defender.name}'s counter misses.`);
    }
  }
}

async function resolveStrike(attacker, defender, power = 1, canCounter = true) {
  await animateStrike(attacker, defender);
  const event = strike(state, attacker, defender, power, canCounter);
  reportStrike(event);
  refreshPanels();
  await sleep(320);
  return event;
}

async function resolveSplash(attacker, centerUnit, power) {
  const caught = alive(state, centerUnit.side)
    .filter((u) => u !== centerUnit && manhattan(u, centerUnit) <= 1);
  for (const victim of caught) {
    const dmg = Math.max(1, Math.round(attacker.atk * power) - victim.def);
    victim.hp = Math.max(0, victim.hp - dmg);
    addFloater(victim, '-' + dmg, '#ff9a3c');
    log(`Fire splashes ${victim.name} for <b>${dmg}</b>.`);
    if (victim.hp <= 0) { sfx.fall(); if (victim.side === 'party') state.deaths++; }
  }
}

function finishUnit(unit) {
  if (!unit) return;
  unit.acted = true;
  undoSnapshot = null;
  hoverFoe = null;
  if (checkOutcome()) return;
  const next = alive(state, 'party').find((u) => !u.acted);
  if (next) selectUnit(next);
  else { selected = unit; reach = null; mode = 'select'; refreshPanels(); }
}

async function partyStrike(target) {
  const attacker = selected;
  mode = 'busy';
  if (attacker.healer) {
    const amount = Math.min(healAmount(attacker), target.maxHp - target.hp);
    target.hp += amount;
    addFloater(target, '+' + amount, '#8fe0a4', true);
    log(`<span class="good">${attacker.name} mends ${target.name} for ${amount} ♥.</span>`);
    sfx.heal();
    gainXp(attacker, 22);
    await sleep(380);
  } else {
    await resolveStrike(attacker, target);
  }
  finishUnit(attacker);
}

// --- abilities --------------------------------------------------------------
function abilityTilesFor(unit) {
  // Valid centre tiles for targeted abilities.
  if (unit.cls === 'pemanah') {
    const tiles = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = manhattan(unit, { x, y });
      if (d >= 2 && d <= 4) tiles.push([x, y]);
    }
    return tiles;
  }
  if (unit.cls === 'peramu') return tilesInRange(state, unit, unit.x, unit.y);
  if (unit.cls === 'penombak' || unit.cls === 'penunggang') {
    return [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => [unit.x + dx, unit.y + dy])
      .filter(([x, y]) => inBoard(x, y) && unitAt(state, x, y)?.side === 'foe');
  }
  return [];
}

async function beginAbility() {
  const unit = selected;
  if (!unit || !unit.ability || unit.cd > 0) return;
  if (unit.cls === 'pendekar') {
    const foes = alive(state, 'foe').filter((f) => manhattan(f, unit) === 1);
    if (!foes.length) { log('No adjacent raider for the Crescent Sweep.'); return; }
    mode = 'busy';
    unit.cd = unit.ability.cd;
    log(`<span class="gold">${unit.name} — ${unit.ability.name}!</span>`);
    for (const foe of foes) await resolveStrike(unit, foe, 0.8, false);
    finishUnit(unit);
    return;
  }
  if (unit.cls === 'tabib') {
    mode = 'busy';
    unit.cd = unit.ability.cd;
    log(`<span class="gold">${unit.name} — ${unit.ability.name}!</span>`);
    for (const ally of alive(state, 'party').filter((a) => manhattan(a, unit) <= 2)) {
      const amount = Math.min(12, ally.maxHp - ally.hp);
      if (amount > 0) {
        ally.hp += amount;
        addFloater(ally, '+' + amount, '#8fe0a4');
      }
    }
    sfx.heal();
    gainXp(unit, 30);
    await sleep(450);
    finishUnit(unit);
    return;
  }
  mode = 'ability';
  sfx.select();
  refreshPanels();
}

async function resolveAbilityTile(x, y) {
  const unit = selected;
  const valid = abilityTilesFor(unit).some(([tx, ty]) => tx === x && ty === y);
  if (!valid) { sfx.cancel(); return; }
  mode = 'busy';
  unit.cd = unit.ability.cd;
  log(`<span class="gold">${unit.name} — ${unit.ability.name}!</span>`);
  if (unit.cls === 'pemanah') {
    const foes = alive(state, 'foe').filter((f) => Math.abs(f.x - x) <= 1 && Math.abs(f.y - y) <= 1);
    if (!foes.length) log('Arrows thud into empty ground.');
    for (const foe of foes) await resolveStrike(unit, foe, 0.7, false);
  } else if (unit.cls === 'peramu') {
    sfx.fire();
    projectiles.push({
      x0: unit.px + TILE / 2, y0: unit.py + 20, x1: x * TILE + TILE / 2, y1: y * TILE + 30,
      t: 0, arc: 60, r: 7, color: '#ff9a3c',
    });
    await sleep(330);
    projectiles = [];
    const caught = alive(state, 'foe').filter((f) => manhattan(f, { x, y }) <= 1);
    if (!caught.length) log('The fire pot bursts on empty ground.');
    for (const foe of caught) {
      const dmg = Math.max(1, Math.round(unit.atk * 0.9) - foe.def);
      foe.hp = Math.max(0, foe.hp - dmg);
      foe.burn = 2;
      addFloater(foe, '-' + dmg + ' 🔥', '#ff9a3c', true);
      log(`Fire pot catches ${foe.name} for <b>${dmg}</b> and sets them burning.`);
      gainXp(unit, foe.hp <= 0 ? 45 : 16);
      if (foe.hp <= 0) sfx.fall();
    }
    await sleep(380);
  } else if (unit.cls === 'penombak') {
    const target = unitAt(state, x, y);
    const behind = { x: x + Math.sign(x - unit.x), y: y + Math.sign(y - unit.y) };
    await resolveStrike(unit, target, 1, false);
    const second = inBoard(behind.x, behind.y) ? unitAt(state, behind.x, behind.y) : null;
    if (second && second.side === 'foe' && second.hp > 0) {
      log(`The spear punches through into ${second.name}!`);
      await resolveStrike(unit, second, 0.75, false);
    }
  } else if (unit.cls === 'penunggang') {
    const target = unitAt(state, x, y);
    await resolveStrike(unit, target, 1.5, false);
  }
  finishUnit(unit);
}

// --- phases -----------------------------------------------------------------
function showBanner(main, sub = '') {
  const el = $('phaseBanner');
  el.innerHTML = main + (sub ? `<small>${sub}</small>` : '');
  el.style.opacity = '1';
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { el.style.opacity = '0'; }, 1250);
}

function applyPhaseStart(side) {
  for (const unit of alive(state, side)) {
    if (unit.burn > 0) {
      unit.hp = Math.max(0, unit.hp - 4);
      unit.burn -= 1;
      addFloater(unit, '🔥 -4', '#ff9a3c');
      log(`${unit.name} burns for 4.` + (unit.hp <= 0 ? ' They fall!' : ''));
      if (unit.hp <= 0 && unit.side === 'party') state.deaths++;
    }
    const terr = terrainAt(state, unit.x, unit.y);
    if (terr.heal && unit.hp > 0 && unit.hp < unit.maxHp) {
      const amount = Math.min(terr.heal, unit.maxHp - unit.hp);
      unit.hp += amount;
      addFloater(unit, '+' + amount, '#8fe0a4');
      log(`${unit.name} rests at the ${terr.en.toLowerCase()} (+${amount} ♥).`);
    }
  }
}

async function endPartyTurn() {
  if (!state || state.phase !== 'party' || mode === 'busy' || mode === 'over') return;
  state.phase = 'foe';
  mode = 'busy';
  selected = null; reach = null; hoverFoe = null;
  showBanner('☾ RAIDERS MOVE', 'hold the line');
  sfx.enemyTurn();
  refreshPanels();
  await sleep(750);
  applyPhaseStart('foe');
  if (checkOutcome()) return;
  const foes = alive(state, 'foe').sort((a, b) => b.speed - a.speed);
  for (const foe of foes) {
    if (foe.hp <= 0 || battleOutcome(state)) continue;
    state.activeFoe = foe;
    refreshPanels();
    const plan = planEnemyMove(state, foe);
    if (plan && (plan.x !== foe.x || plan.y !== foe.y)) {
      sfx.move();
      await animatePath(foe, plan.path);
    }
    if (plan && plan.target && plan.target.hp > 0) {
      const target = plan.target;
      await resolveStrike(foe, target);
      if (foe.splash && target.hp > 0) await resolveSplash(foe, target, 0.45);
      else if (foe.splash && target.hp <= 0) await resolveSplash(foe, target, 0.45);
    }
    state.activeFoe = null;
    if (checkOutcome()) return;
    await sleep(180);
  }
  state.round += 1;
  const mission = state.mission;
  if (mission.reinforcements && !state.reinforcementsDone &&
      state.round >= mission.reinforcements.round) {
    state.reinforcementsDone = true;
    for (const spec of mission.reinforcements.foes) {
      if (!unitAt(state, spec.x, spec.y)) state.units.push(makeUnit(spec, 'foe'));
    }
    showBanner('⚠ REINFORCEMENTS', 'more raiders from the mist');
    log('<span class="bad">Reinforcements arrive from the mist!</span>');
    sfx.enemyTurn();
    await sleep(800);
  }
  state.phase = 'party';
  for (const unit of state.units) {
    unit.acted = false;
    unit.movedTiles = 0;
    if (unit.cd > 0) unit.cd -= 1;
  }
  applyPhaseStart('party');
  if (checkOutcome()) return;
  showBanner('☀ YOUR TURN', `round ${state.round}`);
  sfx.turnStart();
  mode = 'select';
  const first = alive(state, 'party')[0];
  if (first) selectUnit(first);
  refreshPanels();
}

function checkOutcome() {
  const outcome = battleOutcome(state);
  if (!outcome) return false;
  state.phase = 'over';
  mode = 'over';
  selected = null; reach = null;
  refreshPanels();
  if (outcome === 'victory') {
    sfx.victory();
    const mission = state.mission;
    let stars = 1;
    if (state.round <= mission.par + 3) stars = 2;
    if (state.round <= mission.par && state.deaths === 0) stars = 3;
    const idx = MISSIONS.indexOf(mission);
    if (idx >= 0) {
      campaign.stars[mission.id] = Math.max(campaign.stars[mission.id] || 0, stars);
      campaign.unlocked = Math.max(campaign.unlocked, idx + 2);
      saveCampaign();
    }
    showEnd(true, stars);
  } else {
    sfx.defeat();
    showEnd(false, 0);
  }
  return true;
}

// --- overlays ---------------------------------------------------------------
function hideOverlay() {
  $('overlay').className = '';
  $('overlay').innerHTML = '';
  helpOpen = false;
}

function showMenu() {
  mode = 'menu';
  const cards = MISSIONS.map((m, i) => {
    const locked = i + 1 > campaign.unlocked;
    const stars = campaign.stars[m.id] ? '★'.repeat(campaign.stars[m.id]) : '';
    return `<button class="mission-btn" data-mission="${i}" ${locked ? 'disabled style="opacity:.45"' : ''}>
      ${m.title} — ${m.en} ${stars ? `<span class="done">${stars}</span>` : ''}
      <small>${locked ? 'Win the previous battle to unlock.' : m.objective}</small></button>`;
  }).join('');
  const diffs = DIFFICULTIES.map((d) =>
    `<button class="diff-btn ${d === difficulty ? 'active' : ''}" data-diff="${d.id}">${d.name}<small>${d.en}</small></button>`).join('');
  $('overlay').className = 'show';
  $('overlay').innerHTML = `<div class="panel-card">
    <h2>☾ BARISAN REMBULAN</h2>
    <p>The Eclipse King has stolen the moon's light and his raiders walk the river roads.
    Lead six militia — blade, spear, bow, fire, herbs and horse — across gates, paddies
    and shrine steps. Terrain is a weapon: forests dodge, hills stretch bows, gates mend.</p>
    ${cards}
    <button class="mission-btn" id="btnSkirmish">Latihan Bebas — Skirmish
      <small>A fresh river map every time. Same militia, new ground.</small></button>
    <div class="diff-row">${diffs}</div>
    <p style="font-size:12.5px;color:#93a3d8">Click a unit, click a blue tile to move, then strike,
    use its ✦ ability, or wait. Hover any raider to see the forecast before you commit.</p>
  </div>`;
  $('overlay').querySelectorAll('[data-mission]').forEach((b) => {
    b.onclick = () => { sfx.confirm(); startBattle(MISSIONS[Number(b.dataset.mission)]); };
  });
  $('overlay').querySelectorAll('[data-diff]').forEach((b) => {
    b.onclick = () => {
      difficulty = DIFFICULTIES.find((d) => d.id === b.dataset.diff);
      showMenu();
    };
  });
  $('btnSkirmish').onclick = () => {
    sfx.confirm();
    startBattle(generateSkirmish(Math.floor(Math.random() * 1e9)));
  };
}

function showHelp() {
  helpOpen = true;
  $('overlay').className = 'show';
  $('overlay').innerHTML = `<div class="panel-card" style="text-align:left">
    <h2 style="text-align:center">How to command</h2>
    <p><b style="color:#ffd98a">Your turn:</b> each militia unit moves once and acts once.
    Blue tiles are movement (terrain costs differ), red tiles are weapon range from the
    tile you hover, orange is an ability area. Hover a raider for the forecast: hit chance,
    damage band, crit, and whether they counter.</p>
    <p><b style="color:#ffd98a">Terrain:</b> 🌲 teak forest +2 def &amp; 20% dodge · ⛰ hill +1 range
    for bows &amp; fire · 🌾 paddy slows movement · 🌊 river blocks (bridges cross) ·
    ⛩ split gate &amp; shrine mend 4 ♥ a round.</p>
    <p><b style="color:#ffd98a">Combos:</b> spear through two raiders in a line, rain arrows on a
    3×3, splash a fire pot into a crowd (it burns), charge 3+ tiles for 150%, sweep with the
    keris, mend the whole line. Units gain XP and levels across the campaign.</p>
    <p><b style="color:#ffd98a">Keys:</b> Tab next unit · arrows + Enter · E end turn ·
    Esc undo/cancel · H help · P pause · M sound.</p>
    <button class="mission-btn" id="btnCloseHelp" style="text-align:center">Back to battle</button>
  </div>`;
  $('btnCloseHelp').onclick = () => { hideOverlay(); refreshPanels(); };
}

function showPause() {
  $('overlay').className = 'show';
  $('overlay').innerHTML = `<div class="panel-card">
    <h2>☾ Paused</h2><p>The moon waits. Press P or the button to resume.</p>
    <button class="mission-btn" id="btnResume" style="text-align:center">Resume</button>
    <button class="mission-btn" id="btnQuit" style="text-align:center">Abandon battle — campaign map</button>
  </div>`;
  $('btnResume').onclick = () => { paused = false; hideOverlay(); };
  $('btnQuit').onclick = () => { paused = false; showMenu(); };
}

function showEnd(victory, stars) {
  const mission = state.mission;
  const idx = MISSIONS.indexOf(mission);
  const survivors = alive(state, 'party').map((u) => `${u.name} ${u.hp}♥`).join(' · ');
  $('overlay').className = 'show';
  $('overlay').innerHTML = `<div class="panel-card">
    <h2>${victory ? '☀ ' + mission.en + ' — Held!' : '☾ The line breaks…'}</h2>
    ${victory ? `<div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>` : ''}
    <p>${victory
      ? `The raiders scatter into the mist in round ${state.round} (par ${mission.par}), ` +
        `${state.deaths === 0 ? 'with every militia standing' : state.deaths + ' fallen'}.`
      : 'The militia falls back under a dark sky. Re-read the terrain and try again — ' +
        'forecasts never lie, and neither do forests.'}</p>
    <p style="color:#aeb9e2">${survivors || 'No survivors.'}</p>
    ${victory && idx >= 0 && idx < MISSIONS.length - 1
      ? '<button class="mission-btn" id="btnNextMission" style="text-align:center">Next battle ➤</button>' : ''}
    ${victory && idx === MISSIONS.length - 1
      ? '<p style="color:#ffd98a">The Eclipse King falls and the moon returns. Campaign complete — ' +
        'the archipelago sleeps under its own light again. ☾</p>' : ''}
    <button class="mission-btn" id="btnRetry" style="text-align:center">${victory ? 'Replay this battle' : 'Try again'}</button>
    <button class="mission-btn" id="btnEndMenu" style="text-align:center">Campaign map</button>
  </div>`;
  const next = $('btnNextMission');
  if (next) next.onclick = () => startBattle(MISSIONS[idx + 1]);
  $('btnRetry').onclick = () => startBattle(mission, SEED + state.round);
  $('btnEndMenu').onclick = showMenu;
}

// --- input ------------------------------------------------------------------
function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / TILE);
  const y = Math.floor((event.clientY - rect.top) / TILE);
  return inBoard(x, y) ? { x, y } : null;
}

async function clickTile(x, y) {
  if (!state || paused || helpOpen || mode === 'busy' || mode === 'over' || mode === 'menu') return;
  if (state.phase !== 'party') return;
  cursor = { x, y };
  const unit = unitAt(state, x, y);
  if (mode === 'ability') { await resolveAbilityTile(x, y); return; }
  if (mode === 'moved' && selected) {
    const targets = targetsFrom(state, selected, selected.x, selected.y);
    if (unit && targets.includes(unit)) { await partyStrike(unit); return; }
    if (unit === selected) { finishUnit(selected); return; }
    return;
  }
  // select mode
  if (unit && unit.side === 'party' && !unit.acted) {
    selectUnit(unit);
    sfx.select();
    return;
  }
  if (selected && reach && reach.has(key(x, y)) && !(x === selected.x && y === selected.y)) {
    await moveSelectedTo(x, y);
    return;
  }
  if (unit) { selectUnit(unit); sfx.select(); }
}

canvas.addEventListener('click', (event) => {
  const tile = tileFromEvent(event);
  if (tile) clickTile(tile.x, tile.y);
});

canvas.addEventListener('mousemove', (event) => {
  const tile = tileFromEvent(event);
  hover = tile;
  if (!state || !tile) return;
  cursor = tile;
  const unit = unitAt(state, tile.x, tile.y);
  if (selected && unit && unit !== selected) {
    if (mode === 'moved' || mode === 'ability') {
      hoverFoe = unit; forecastFrom = selected;
    } else if (mode === 'select' && unit.side === 'foe') {
      hoverFoe = unit; forecastFrom = selected;
    }
  } else if (mode === 'moved' && selected) {
    const targets = targetsFrom(state, selected, selected.x, selected.y);
    hoverFoe = targets[0] || null;
    forecastFrom = selected;
  }
  renderUnitCard();
  renderForecast();
});

document.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'm') { setMuted(!isMuted()); log(isMuted() ? 'Sound off.' : 'Sound on.'); return; }
  if (k === 'h' && state && mode !== 'menu') {
    if (helpOpen) { hideOverlay(); refreshPanels(); } else showHelp();
    return;
  }
  if (k === 'p' && state && mode !== 'menu' && mode !== 'over') {
    paused = !paused;
    if (paused) showPause(); else hideOverlay();
    return;
  }
  if (!state || paused || helpOpen || mode === 'busy' || mode === 'menu') return;
  if (k === 'tab') { event.preventDefault(); cycleUnit(); }
  else if (k === 'e') endPartyTurn();
  else if (k === 'escape') {
    if (mode === 'ability') { mode = 'moved'; refreshPanels(); }
    else if (mode === 'moved') undoMove();
  } else if (k.startsWith('arrow') || 'wasd'.includes(k)) {
    event.preventDefault();
    const dx = k === 'arrowleft' || k === 'a' ? -1 : k === 'arrowright' || k === 'd' ? 1 : 0;
    const dy = k === 'arrowup' || k === 'w' ? -1 : k === 'arrowdown' || k === 's' ? 1 : 0;
    cursor = {
      x: Math.max(0, Math.min(COLS - 1, cursor.x + dx)),
      y: Math.max(0, Math.min(ROWS - 1, cursor.y + dy)),
    };
    hover = cursor;
    const unit = unitAt(state, cursor.x, cursor.y);
    if (selected && unit && unit.side === 'foe') { hoverFoe = unit; forecastFrom = selected; }
    renderUnitCard(); renderForecast();
  } else if (k === 'enter' || k === ' ') {
    event.preventDefault();
    clickTile(cursor.x, cursor.y);
  }
});

// --- drawing loop -------------------------------------------------------------
function currentView(time) {
  const view = {
    state, time, selected, cursor, floaters, projectiles,
    moveTiles: null, rangeTiles: null, abilityTiles: null, healTiles: null, path: null,
  };
  if (!state) return view;
  if (mode === 'select' && selected && reach && state.phase === 'party') {
    view.moveTiles = [...reach.keys()].map((k) => k.split(',').map(Number));
    const focus = hover && reach.has(key(hover.x, hover.y)) ? hover : selected;
    view.rangeTiles = tilesInRange(state, selected, focus.x, focus.y)
      .filter(([x, y]) => !view.moveTiles.some(([mx, my]) => mx === x && my === y));
    if (hover && reach.has(key(hover.x, hover.y))) {
      view.path = reach.get(key(hover.x, hover.y)).path;
    }
  } else if (mode === 'moved' && selected) {
    const tiles = tilesInRange(state, selected, selected.x, selected.y);
    if (selected.healer) view.healTiles = tiles; else view.rangeTiles = tiles;
  } else if (mode === 'ability' && selected) {
    view.rangeTiles = abilityTilesFor(selected);
    if (hover && (selected.cls === 'pemanah' || selected.cls === 'peramu')) {
      const r = selected.cls === 'pemanah' ? 1 : 0;
      view.abilityTiles = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (selected.cls === 'peramu' && Math.abs(dx) + Math.abs(dy) > 1) continue;
        const x = hover.x + dx * (r || 1), y = hover.y + dy * (r || 1);
        if (inBoard(x, y)) view.abilityTiles.push([x, y]);
      }
      if (selected.cls === 'peramu') {
        view.abilityTiles = [[hover.x, hover.y], [hover.x + 1, hover.y], [hover.x - 1, hover.y],
          [hover.x, hover.y + 1], [hover.x, hover.y - 1]].filter(([x, y]) => inBoard(x, y));
      }
    }
  }
  if (SHOT && view.preset) Object.assign(view, view.preset);
  return view;
}

let lastNow = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  for (const f of floaters) f.t += dt * 0.55;
  floaters = floaters.filter((f) => f.t < 1.15);
  for (const p of projectiles) p.t += dt * 3.2;
  if (state) drawBoard(ctx, currentView(now / 1000));
  requestAnimationFrame(frame);
}

// Starfield backdrop.
(function stars() {
  const c = $('stars');
  c.width = innerWidth; c.height = innerHeight;
  const g = c.getContext('2d');
  const rng = makeRng(99);
  for (let i = 0; i < 240; i++) {
    g.fillStyle = `rgba(230,238,255,${0.25 + rng() * 0.7})`;
    g.beginPath();
    g.arc(rng() * c.width, rng() * c.height, rng() * 1.4 + 0.3, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#f6ecd2';
  g.beginPath(); g.arc(c.width - 130, 84, 30, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#161b38';
  g.beginPath(); g.arc(c.width - 114, 74, 27, 0, Math.PI * 2); g.fill();
})();

// --- screenshot presets (frozen, real renders of the game's own code) -------
function place(unit, x, y, hp) {
  unit.x = x; unit.y = y; unit.px = x * TILE; unit.py = y * TILE;
  if (hp !== undefined) unit.hp = hp;
  return unit;
}
function byName(name) { return state.units.find((u) => u.name === name); }

function setupShot(n) {
  if (n === 1) {
    // Cover: misty terraces mid-battle, rider selected, move + range shown,
    // forecast against the shadow rider, damage floater in the air.
    startBattle(MISSIONS[1]);
    state.round = 3;
    place(byName('Galih'), 5, 4, 27);
    place(byName('Sari'), 6, 3, 31);
    place(byName('Bimo'), 6, 5, 22);
    place(byName('Laras'), 3, 2, 24);
    place(byName('Dewi'), 3, 6, 19);
    place(byName('Ayu'), 4, 4, 25);
    place(byName('Bayu'), 8, 4, 18);
    place(byName('Bregas'), 10, 5, 30);
    place(byName('Lava'), 10, 3, 22);
    place(byName('Sinta'), 10, 6, 15);
    place(byName('Kala'), 9, 2, 20);
    byName('Sari').acted = true;
    byName('Laras').acted = true;
    selectUnit(byName('Galih'));
    hover = { x: 7, y: 4 };
    cursor = { x: 7, y: 4 };
    hoverFoe = byName('Bayu');
    forecastFrom = { x: 7, y: 4 };
    state.log = [];
    log('<span class="good">Laras hits Sinta for 9</span> from the hill (15 ♥ left).');
    log('Galih weighs the charge — Serbuan ready after a 3+ tile ride.');
    floaters.push({ x: 10 * TILE + 32, y: 6 * TILE + 4, text: '-9', color: '#ff8a94', big: false, t: -0.7 });
    refreshPanels();
  } else if (n === 2) {
    // Fire pot targeting: orange splash over a clustered raiding band.
    startBattle(MISSIONS[0]);
    state.round = 2;
    place(byName('Sari'), 6, 4, 29);
    place(byName('Bimo'), 7, 3, 26);
    place(byName('Laras'), 4, 6, 24);
    place(byName('Dewi'), 7, 4, 23);
    place(byName('Ayu'), 5, 4, 21);
    place(byName('Bregas'), 9, 4, 34);
    place(byName('Kala'), 9, 3, 24);
    place(byName('Ronggo'), 9, 5, 19);
    place(byName('Sinta'), 11, 4, 23);
    place(byName('Jaka'), 10, 2, 27);
    byName('Bimo').acted = true;
    selectUnit(byName('Dewi'));
    mode = 'ability';
    hover = { x: 9, y: 4 };
    cursor = { x: 9, y: 4 };
    state.log = [];
    log('<span class="gold">Dewi — Bola Api!</span> Three raiders in the splash.');
    log('Sari holds the bridge; the gate mends her each round.');
    refreshPanels();
  } else if (n === 3) {
    // Eclipse throne: boss burning, party wounded, enemy phase about to move.
    startBattle(MISSIONS[2]);
    state.round = 5;
    place(byName('Galih'), 6, 4, 18);
    place(byName('Sari'), 7, 3, 24);
    place(byName('Bimo'), 7, 5, 12);
    place(byName('Laras'), 5, 2, 20);
    place(byName('Dewi'), 5, 6, 15);
    place(byName('Ayu'), 4, 4, 25);
    const boss = place(byName('Raja Gerhana'), 9, 4, 31);
    boss.burn = 2;
    place(byName('Bregas'), 8, 3, 22);
    place(byName('Wiro'), 8, 5, 28);
    place(byName('Lava'), 10, 2, 14);
    place(byName('Sinta'), 10, 6, 23);
    place(byName('Bayu'), 10, 7, 17);
    place(byName('Kala'), 10, 1, 9);
    selectUnit(byName('Bimo'));
    hover = { x: 8, y: 5 };
    cursor = { x: 8, y: 5 };
    hoverFoe = byName('Wiro');
    forecastFrom = byName('Bimo');
    state.log = [];
    log('<span class="gold">Dewi\'s fire pot catches the Eclipse King — burning!</span>');
    log('<span class="bad">Bimo is badly wounded.</span> Ayu, mend him before the raiders move.');
    floaters.push({ x: 9 * TILE + 32, y: 4 * TILE + 2, text: '-11 🔥', color: '#ff9a3c', big: true, t: -0.7 });
    refreshPanels();
  } else if (n === 4) {
    // Victory: the gate held, stars and the road ahead.
    startBattle(MISSIONS[0]);
    state.round = 5;
    place(byName('Sari'), 9, 4, 26);
    place(byName('Bimo'), 9, 3, 19);
    place(byName('Laras'), 6, 5, 24);
    place(byName('Dewi'), 7, 5, 17);
    place(byName('Ayu'), 6, 4, 25);
    for (const foe of alive(state, 'foe')) foe.hp = 0;
    log('<span class="good">The last raider falls at the lantern gate.</span>');
    checkOutcome();
    refreshPanels();
  }
}

if (SHOT) setupShot(Number(SHOT));
else {
  // A live board behind the campaign menu so the first paint is the game.
  startBattle(MISSIONS[0]);
  showMenu();
}
requestAnimationFrame(frame);

// Hooks for headless play-testing (not used by the game itself).
window.__game = {
  get state() { return state; },
  get mode() { return mode; },
  get selected() { return selected; },
  startBattle, generateSkirmish, selectUnit, clickTile, endPartyTurn,
  beginAbility, resolveAbilityTile, undoMove, cycleUnit, showMenu,
  alive: (side) => alive(state, side),
  byName,
};
