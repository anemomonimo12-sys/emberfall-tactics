// Emberfall Tactics — pure rules: movement reach, line of sight, attack ranges and the
// damage forecast. No DOM, no drawing: the AI, the UI and the tests all call these.

import { COLS, ROWS, TERRAIN, CLASSES } from './config.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

/** A fresh unit instance of a class, at full health, ready to act. */
export function makeUnit(id, cls, name, side, x, y) {
  const c = CLASSES[cls];
  return {
    id, cls, name, side, x, y,
    hp: c.hp, maxHp: c.hp,
    moved: false, acted: false, alive: true,
    cooldown: 0, guardBonus: 0, piercing: false,
    px: x, py: y, // drawn position, eases toward x/y for the slide animation
  };
}

export function terrainAt(map, x, y) {
  return TERRAIN[map.rows[y][x]];
}

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

/**
 * Dijkstra over terrain costs from the unit's tile. Enemies block passage entirely;
 * allies may be passed through but not stopped on. Returns Map key -> {x, y, cost, prev}.
 */
export function reachableTiles(map, units, unit, movePoints) {
  const start = key(unit.x, unit.y);
  const best = new Map([[start, { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const queue = [best.get(start)];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(map, nx, ny);
      if (!t.passable) continue;
      const occ = unitAt(units, nx, ny);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > movePoints) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        const node = { x: nx, y: ny, cost, prev: cur };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  // Tiles occupied by anyone (other than the mover) are not legal destinations.
  for (const [k, node] of best) {
    const occ = unitAt(units, node.x, node.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

/** The tile-by-tile path to a reachable node, start first. */
export function pathTo(node) {
  const path = [];
  for (let n = node; n; n = n.prev) path.unshift({ x: n.x, y: n.y });
  return path;
}

/** Bresenham line of sight: forest, ruins and cliffs between the tiles block the shot. */
export function hasLineOfSight(map, ax, ay, bx, by) {
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx - dy, guard = 0;
  while ((x !== bx || y !== by) && guard++ < 64) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === bx && y === by) break;
    if (terrainAt(map, x, y).blocksSight) return false;
  }
  return true;
}

/** Can `attacker` hit a foe standing on (tx, ty) from where it stands? Range band + sight. */
export function canAttackTile(map, attacker, tx, ty) {
  const [min, max] = CLASSES[attacker.cls].range;
  const d = manhattan(attacker.x, attacker.y, tx, ty);
  if (d < min || d > max) return false;
  if (d > 1 && !hasLineOfSight(map, attacker.x, attacker.y, tx, ty)) return false;
  return true;
}

/** Every tile the unit could attack from its current tile (for the red range overlay). */
export function attackTilesFrom(map, unit, fromX = unit.x, fromY = unit.y) {
  const ghost = { ...unit, x: fromX, y: fromY };
  const tiles = [];
  const [, max] = CLASSES[unit.cls].range;
  for (let y = fromY - max; y <= fromY + max; y++) {
    for (let x = fromX - max; x <= fromX + max; x++) {
      if (inBounds(x, y) && canAttackTile(map, ghost, x, y)) tiles.push({ x, y });
    }
  }
  return tiles;
}

/**
 * The full forecast the player sees before committing: hit chance with every modifier
 * spelled out, damage after armour, crit chance, and whether the foe strikes back.
 */
export function forecastAttack(map, attacker, defender, opts = {}) {
  const atk = CLASSES[attacker.cls];
  const defTerrain = terrainAt(map, defender.x, defender.y);
  const atkTerrain = terrainAt(map, attacker.x, attacker.y);
  const reasons = [];
  let hit = 85;
  if (defTerrain.cover && !opts.piercing) {
    hit -= defTerrain.cover;
    reasons.push(`${defTerrain.name} cover −${defTerrain.cover}%`);
  }
  if (opts.piercing && defTerrain.cover) reasons.push('Piercing Shot ignores cover');
  if (atkTerrain.highGround) { hit += 10; reasons.push('High ground +10%'); }
  if (defTerrain.highGround && !atkTerrain.highGround) { hit -= 10; reasons.push('Shooting uphill −10%'); }
  hit = Math.max(35, Math.min(98, hit));
  const armor = CLASSES[defender.cls].armor + (defender.guardBonus || 0);
  const base = atk.damage + (opts.bonusDamage || 0);
  const damage = Math.max(1, base - armor);
  const counter = defender.alive && canAttackTile(map, defender, attacker.x, attacker.y);
  return {
    hit, damage, crit: atk.crit, reasons, counter,
    counterDamage: counter ? Math.max(1, CLASSES[defender.cls].damage - CLASSES[attacker.cls].armor - (attacker.guardBonus || 0)) : 0,
    lethal: damage >= defender.hp,
  };
}

/** Roll one attack. rng() returns [0,1). Returns what happened, for log + floaters. */
export function rollAttack(forecast, rng) {
  if (rng() * 100 >= forecast.hit) return { hit: false, damage: 0, crit: false };
  const crit = rng() * 100 < forecast.crit;
  const spread = Math.floor(rng() * 3) - 1; // −1..+1, the forecast shows the centre
  const damage = Math.max(1, Math.round((forecast.damage + spread) * (crit ? 1.5 : 1)));
  return { hit: true, damage, crit };
}

/** Small seeded RNG so screenshot scenes and tests are reproducible. */
export function seededRng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
