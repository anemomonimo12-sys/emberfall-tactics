// Emberfall Tactics — static game data: terrain, unit classes and the three battle maps.
// Everything the rules and the renderer need to agree on lives here and nowhere else.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 65; // canvas pixels per tile: board is 780 x 585

/** Terrain by map character. cover = hit-chance penalty for whoever stands on it. */
export const TERRAIN = {
  '.': { name: 'Plains', cost: 1, cover: 0, passable: true, blocksSight: false },
  'F': { name: 'Forest', cost: 2, cover: 20, passable: true, blocksSight: true },
  'H': { name: 'Hill', cost: 2, cover: 0, passable: true, blocksSight: false, highGround: true },
  'R': { name: 'Ruins', cost: 2, cover: 30, passable: true, blocksSight: true },
  'W': { name: 'River', cost: 99, cover: 0, passable: false, blocksSight: false },
  'B': { name: 'Bridge', cost: 1, cover: 0, passable: true, blocksSight: false },
  '#': { name: 'Cliff', cost: 99, cover: 0, passable: false, blocksSight: true },
};

/**
 * Unit classes. range is [min, max] in Manhattan tiles; armor subtracts from every hit;
 * crit is the percent chance of +50% damage. Each hero also has one named ability.
 */
export const CLASSES = {
  knight: {
    name: 'Knight', icon: '🛡', glyph: 'K', hp: 36, move: 4, range: [1, 1], damage: 11, armor: 3, crit: 10,
    role: 'Armoured front line — soaks hits, holds chokepoints',
    ability: { name: 'Bulwark', cooldown: 3, text: 'Bulwark: +3 armour to you and adjacent allies until your next turn' },
  },
  archer: {
    name: 'Archer', icon: '🏹', glyph: 'A', hp: 23, move: 4, range: [2, 3], damage: 9, armor: 0, crit: 20,
    role: 'Longbow — strikes from 2–3 tiles, helpless up close',
    ability: { name: 'Piercing Shot', cooldown: 3, text: 'Piercing Shot: next shot ignores cover and deals +5 damage' },
  },
  mage: {
    name: 'Ember Mage', icon: '🔥', glyph: 'M', hp: 21, move: 3, range: [1, 2], damage: 12, armor: 0, crit: 15,
    role: 'Glass cannon — huge damage, folds if surrounded',
    ability: { name: 'Ember Nova', cooldown: 3, text: 'Ember Nova: 10 damage to every foe in a 3×3 blast within 3 tiles' },
  },
  cleric: {
    name: 'Cleric', icon: '✚', glyph: 'C', hp: 25, move: 4, range: [1, 2], damage: 6, armor: 1, crit: 5,
    role: 'Healer — Mend restores 14 HP to an ally within 3 tiles',
    ability: { name: 'Mend', cooldown: 2, text: 'Mend: heal an ally within 3 tiles for 14 HP' },
  },
  scout: {
    name: 'Scout', icon: '🗡', glyph: 'S', hp: 27, move: 6, range: [1, 1], damage: 8, armor: 1, crit: 30,
    role: 'Fast flanker — huge move, frequent critical hits',
    ability: { name: 'Slipstream', cooldown: 3, text: 'Slipstream: move again (refresh movement, keep your action)' },
  },
  brute: {
    name: 'Raider Brute', icon: '🪓', glyph: 'B', hp: 30, move: 4, range: [1, 1], damage: 10, armor: 2, crit: 10,
    role: 'Heavy raider', ability: null,
  },
  stinger: {
    name: 'Stinger', icon: '🎯', glyph: 'T', hp: 20, move: 4, range: [2, 3], damage: 8, armor: 0, crit: 15,
    role: 'Raider crossbow', ability: null,
  },
  hexer: {
    name: 'Hexer', icon: '☠', glyph: 'X', hp: 19, move: 3, range: [1, 2], damage: 11, armor: 0, crit: 10,
    role: 'Curse-slinger', ability: null,
  },
  skitter: {
    name: 'Skitter', icon: '🦂', glyph: 'Z', hp: 18, move: 6, range: [1, 1], damage: 7, armor: 0, crit: 25,
    role: 'Fast ambusher', ability: null,
  },
  warlord: {
    name: 'Ash Warlord', icon: '👑', glyph: 'W', hp: 52, move: 4, range: [1, 1], damage: 14, armor: 3, crit: 15,
    role: 'Boss — cleaves every adjacent hero', ability: null,
  },
};

/** The five heroes, in turn-order display order. Names are ours, the classes above do the work. */
export const HEROES = [
  { id: 'bram', cls: 'knight', name: 'Bram' },
  { id: 'wren', cls: 'archer', name: 'Wren' },
  { id: 'sola', cls: 'mage', name: 'Sola' },
  { id: 'mira', cls: 'cleric', name: 'Mira' },
  { id: 'fenn', cls: 'scout', name: 'Fenn' },
];

/**
 * Three hand-made maps. Rows are terrain characters; heroes start at `heroes` (same order as
 * HEROES), foes at `foes` as [class, x, y]. Par is the turn count for a 3-star clear.
 */
export const MAPS = [
  {
    name: 'Battle 1 · Ember Ford',
    objective: 'Rout the raiders — hold the bridge, use the forest cover',
    par: 6,
    rows: [
      '..F....W..F.',
      '.F..H..W....',
      '....F..W.R..',
      '..H....B....',
      '.F.....B..F.',
      '....R..W....',
      '..F....W.H..',
      '.H...F.W..F.',
      '....F..W....',
    ],
    heroes: [[1, 4], [0, 3], [0, 5], [1, 6], [2, 2]],
    foes: [['brute', 8, 3], ['brute', 8, 5], ['stinger', 10, 2], ['skitter', 9, 6], ['hexer', 10, 4]],
  },
  {
    name: 'Battle 2 · Thornwood Ruins',
    objective: 'Clear the ruins — forest −20%, ruins −30% to be hit',
    par: 7,
    rows: [
      'F..R...F..#.',
      '.F....F...R.',
      '..##..R..F..',
      '.F.#.....##.',
      '....R.F.....',
      '.H....##..F.',
      '..F.R....R..',
      '.R...F.H....',
      'F...H...F.R.',
    ],
    heroes: [[1, 4], [0, 2], [0, 6], [1, 7], [2, 3]],
    foes: [['brute', 7, 4], ['skitter', 6, 2], ['stinger', 11, 3], ['hexer', 9, 5], ['brute', 8, 6], ['skitter', 5, 7]],
  },
  {
    name: 'Battle 3 · The Ashen Gate',
    objective: 'Defeat the Ash Warlord 👑 — he cleaves adjacent heroes',
    par: 8,
    rows: [
      '..#...HH..#.',
      '.F..R....F..',
      '....##..R...',
      '.H..#....H..',
      '..F....F....',
      '.H..#....H..',
      '....##..R...',
      '.F..R....F..',
      '..#...HH..#.',
    ],
    heroes: [[1, 4], [0, 2], [0, 6], [1, 7], [2, 3]],
    foes: [['warlord', 9, 4], ['brute', 8, 3], ['brute', 8, 5], ['hexer', 10, 2], ['stinger', 10, 6], ['skitter', 7, 1], ['skitter', 7, 7]],
  },
];
