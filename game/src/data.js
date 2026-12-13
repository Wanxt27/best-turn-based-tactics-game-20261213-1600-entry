// BARISAN REMBULAN — classes, terrain and missions.
// Original Indonesian-flavoured tactics: a moonlit archipelago militia
// holds split gates, rice terraces and an eclipse shrine against raiders.

export const COLS = 12;
export const ROWS = 9;

// Terrain: move cost to enter, defence bonus, hit penalty for attackers,
// and whether ranged units gain +1 range standing on it.
export const TERRAIN = {
  '.': { name: 'Padang', en: 'Meadow', cost: 1, def: 0, avoid: 0 },
  f: { name: 'Hutan Jati', en: 'Teak forest', cost: 2, def: 2, avoid: 20 },
  h: { name: 'Bukit', en: 'Hill', cost: 2, def: 1, avoid: 10, high: true },
  s: { name: 'Sawah', en: 'Rice paddy', cost: 2, def: 0, avoid: 5 },
  r: { name: 'Sungai', en: 'River', cost: 99, def: 0, avoid: 0, blocked: true },
  b: { name: 'Jembatan', en: 'Bridge', cost: 1, def: 0, avoid: 0 },
  k: { name: 'Batu Karang', en: 'Rock', cost: 99, def: 0, avoid: 0, blocked: true },
  g: { name: 'Gapura', en: 'Split gate', cost: 1, def: 2, avoid: 10, heal: 4 },
  t: { name: 'Candi', en: 'Shrine steps', cost: 1, def: 3, avoid: 10, heal: 4, high: true },
};

// Six militia classes. range is [min, max] in Manhattan tiles; every class
// has one signature ability on a cooldown so positioning combos matter:
// the rider charges, the spear pierces a line, the archer rains arrows,
// the fire-brewer splashes, the blade sweeps, the healer mends an area.
export const CLASSES = {
  pendekar: {
    name: 'Pendekar', en: 'Moon Blade', hp: 30, atk: 11, def: 4, move: 4,
    range: [1, 1], speed: 8, crit: 15, color: '#e8b64c', weapon: 'blade',
    ability: { name: 'Tebasan Sabit', en: 'Crescent Sweep', cd: 3,
      desc: 'Strike every adjacent enemy at 80% power.' },
    blurb: 'Keris dancer of the lantern guard. Fast, fragile, lethal up close.',
  },
  penombak: {
    name: 'Penombak', en: 'Spear Warden', hp: 36, atk: 10, def: 6, move: 4,
    range: [1, 1], speed: 5, crit: 5, color: '#7fc97f', weapon: 'spear',
    ability: { name: 'Tusuk Tembus', en: 'Piercing Thrust', cd: 3,
      desc: 'Spear through the target into the tile behind it.' },
    blurb: 'Holds bridges and gates. The wall the raiders break on.',
  },
  pemanah: {
    name: 'Pemanah', en: 'Longbow Scout', hp: 24, atk: 10, def: 2, move: 4,
    range: [2, 3], speed: 7, crit: 10, color: '#6fc3df', weapon: 'bow',
    ability: { name: 'Hujan Panah', en: 'Arrow Rain', cd: 4,
      desc: 'Volley a 3x3 area at range 2-4 for 70% power.' },
    blurb: 'Cannot shoot point-blank. Hills stretch the bow to range 4.',
  },
  peramu: {
    name: 'Peramu Api', en: 'Fire Brewer', hp: 23, atk: 12, def: 2, move: 4,
    range: [1, 2], speed: 6, crit: 5, color: '#ef7d54', weapon: 'flask',
    ability: { name: 'Bola Api', en: 'Fire Pot', cd: 3,
      desc: 'Splash fire on a tile and its neighbours; burns for 2 turns.' },
    blurb: 'Chili-oil and resin in clay pots. Groups of raiders fear her.',
  },
  tabib: {
    name: 'Tabib', en: 'Herb Healer', hp: 25, atk: 6, def: 3, move: 4,
    range: [1, 2], speed: 6, crit: 0, color: '#f2e6c9', weapon: 'staff',
    healer: true,
    ability: { name: 'Cahaya Pulih', en: 'Mending Light', cd: 4,
      desc: 'Restore 12 HP to every ally within 2 tiles.' },
    blurb: 'Attack heals an ally instead (range 1-2). Keep her behind the line.',
  },
  penunggang: {
    name: 'Penunggang', en: 'Horse Rider', hp: 32, atk: 11, def: 4, move: 6,
    range: [1, 1], speed: 9, crit: 10, color: '#c792ea', weapon: 'lance',
    ability: { name: 'Serbuan', en: 'Full Charge', cd: 3,
      desc: 'After moving 3+ tiles, strike at 150% power.' },
    blurb: 'Six tiles of movement. Rivers and forest slow the charge.',
  },
};

// Raider classes reuse silhouettes with their own names and tuning.
export const FOES = {
  perompak: { name: 'Perompak', en: 'Raider', hp: 27, atk: 10, def: 3, move: 4,
    range: [1, 1], speed: 6, crit: 5, color: '#d95f6a', weapon: 'blade' },
  penjaga: { name: 'Penjaga Hitam', en: 'Black Guard', hp: 38, atk: 11, def: 6, move: 3,
    range: [1, 1], speed: 4, crit: 0, color: '#8d6e63', weapon: 'spear' },
  pemanahGelap: { name: 'Pemanah Gelap', en: 'Dark Archer', hp: 23, atk: 10, def: 2, move: 4,
    range: [2, 3], speed: 7, crit: 10, color: '#ba68c8', weapon: 'bow' },
  pembakar: { name: 'Pembakar', en: 'Arsonist', hp: 22, atk: 12, def: 2, move: 4,
    range: [1, 2], speed: 6, crit: 5, color: '#ff7043', weapon: 'flask', splash: true },
  penunggangGelap: { name: 'Penunggang Bayang', en: 'Shadow Rider', hp: 30, atk: 11, def: 3, move: 6,
    range: [1, 1], speed: 9, crit: 10, color: '#7986cb', weapon: 'lance' },
  rajaGerhana: { name: 'Raja Gerhana', en: 'Eclipse King', hp: 58, atk: 14, def: 6, move: 4,
    range: [1, 2], speed: 7, crit: 10, color: '#ffd54f', weapon: 'flask', splash: true, boss: true },
};

const P = (cls, x, y, name) => ({ cls, x, y, name });
const E = (cls, x, y, name) => ({ cls, x, y, name });

// Three campaign maps. Rows are 12 wide, 9 tall, terrain letters above.
export const MISSIONS = [
  {
    id: 'gerbang', title: 'I · Gerbang Lentera', en: 'The Lantern Gate',
    objective: 'Defeat every raider before they take the gate.',
    intro: 'Raiders slip down the river road at dusk. Hold the split gate — ' +
      'forest and gate tiles blunt their blades, and the hill stretches your bow.',
    map: [
      '....ff..r.h.',
      '..f....r..f.',
      '.....k.r....',
      '.s....k.b...',
      '.ss..g..r..h',
      '.s....k.r...',
      '.....k.r..f.',
      '..f....r....',
      '....ff..r.h.',
    ],
    party: [
      P('penombak', 4, 4, 'Sari'), P('pendekar', 3, 3, 'Bimo'),
      P('pemanah', 2, 5, 'Laras'), P('peramu', 2, 3, 'Dewi'),
      P('tabib', 1, 4, 'Ayu'),
    ],
    foes: [
      E('perompak', 9, 3, 'Kala'), E('perompak', 10, 5, 'Ronggo'),
      E('pemanahGelap', 11, 4, 'Sinta'), E('penjaga', 9, 4, 'Bregas'),
      E('perompak', 10, 2, 'Jaka'),
    ],
    par: 6,
  },
  {
    id: 'sawah', title: 'II · Sawah Berkabut', en: 'The Misty Terraces',
    objective: 'Break the raiding band. Reinforcements arrive on round 3.',
    intro: 'Mist sits on the rice terraces. Paddies slow everyone — your rider ' +
      'included — so funnel them onto the causeway and splash the crossings.',
    map: [
      'ss..ff....h.',
      'sss...k..f..',
      '.ss..k....f.',
      '..s.....rr..',
      '..ss.g..bb.k',
      '..s.....rr..',
      '.ss..k....f.',
      'sss...k..f..',
      'ss..ff....h.',
    ],
    party: [
      P('penunggang', 3, 4, 'Galih'), P('penombak', 4, 3, 'Sari'),
      P('pendekar', 4, 5, 'Bimo'), P('pemanah', 2, 2, 'Laras'),
      P('peramu', 2, 6, 'Dewi'), P('tabib', 1, 4, 'Ayu'),
    ],
    foes: [
      E('perompak', 9, 2, 'Kala'), E('penunggangGelap', 10, 4, 'Bayu'),
      E('pembakar', 11, 3, 'Lava'), E('pemanahGelap', 11, 6, 'Sinta'),
      E('penjaga', 10, 5, 'Bregas'), E('perompak', 10, 7, 'Jaka'),
    ],
    reinforcements: { round: 3, foes: [
      E('perompak', 11, 0, 'Tomo'), E('pembakar', 11, 8, 'Rara'),
    ] },
    par: 8,
  },
  {
    id: 'gerhana', title: 'III · Takhta Gerhana', en: 'Throne of the Eclipse',
    objective: 'Defeat the Eclipse King on the shrine steps.',
    intro: 'The King who eclipsed the moon holds the candi steps: +3 defence, ' +
      'healing, and fire that splashes. Burn him down with combos, not duels.',
    map: [
      'ff....h....f',
      'f...k....k..',
      '....k.tt.k..',
      '.s......tt..',
      '.ss..g...t..',
      '.s......tt..',
      '....k.tt.k..',
      'f...k....k..',
      'ff....h....f',
    ],
    party: [
      P('penunggang', 3, 4, 'Galih'), P('penombak', 4, 3, 'Sari'),
      P('pendekar', 4, 5, 'Bimo'), P('pemanah', 2, 2, 'Laras'),
      P('peramu', 2, 6, 'Dewi'), P('tabib', 1, 4, 'Ayu'),
    ],
    foes: [
      E('rajaGerhana', 9, 4, 'Raja Gerhana'), E('penjaga', 8, 3, 'Bregas'),
      E('penjaga', 8, 5, 'Wiro'), E('pembakar', 10, 2, 'Lava'),
      E('pemanahGelap', 10, 6, 'Sinta'), E('penunggangGelap', 10, 7, 'Bayu'),
      E('perompak', 10, 1, 'Kala'),
    ],
    par: 9,
  },
];

export const DIFFICULTIES = [
  { id: 'senang', name: 'Senang', en: 'Easy', foeHp: 0.85, foeAtk: -1 },
  { id: 'sedang', name: 'Sedang', en: 'Normal', foeHp: 1, foeAtk: 0 },
  { id: 'sulit', name: 'Sulit', en: 'Hard', foeHp: 1.2, foeAtk: 2 },
];
