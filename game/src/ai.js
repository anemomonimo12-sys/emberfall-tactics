// Emberfall Tactics — enemy AI. Each foe scores every tile it can reach: expected damage
// dealt, kill bonuses, focus on wounded heroes and the healer, minus how exposed the tile
// leaves it, plus a taste for cover. No attack available? Advance toward the nearest hero.

import { CLASSES } from './config.js';
import { reachableTiles, canAttackTile, forecastAttack, terrainAt, manhattan } from './rules.js';

/** How much expected damage the heroes could answer with against a foe on (x, y). */
function exposureAt(map, units, foe, x, y) {
  const ghost = { ...foe, x, y };
  let total = 0;
  for (const hero of units) {
    if (!hero.alive || hero.side !== 'hero') continue;
    // A hero threatens the tile if it could move into range and strike next turn.
    const reach = CLASSES[hero.cls].move + CLASSES[hero.cls].range[1];
    if (manhattan(hero.x, hero.y, x, y) <= reach) {
      total += forecastAttack(map, hero, ghost).damage * 0.35;
    }
  }
  return total;
}

function scoreAttack(map, units, foe, dest, hero) {
  const ghost = { ...foe, x: dest.x, y: dest.y };
  const fc = forecastAttack(map, ghost, hero);
  let score = (fc.hit / 100) * fc.damage * 2;
  if (fc.lethal) score += 40;                       // finish them
  if (hero.hp <= hero.maxHp * 0.4) score += 10;     // focus the wounded
  if (hero.cls === 'cleric') score += 9;            // kill the healer first
  if (hero.cls === 'mage') score += 6;              // and the glass cannon
  if (fc.counter) score -= fc.counterDamage * 0.8;  // avoid eating a counter
  score += terrainAt(map, dest.x, dest.y).cover * 0.25;
  if (terrainAt(map, dest.x, dest.y).highGround) score += 3;
  score -= exposureAt(map, units, foe, dest.x, dest.y);
  score -= dest.cost * 0.15;                        // prefer not to overextend
  return score;
}

/**
 * Plan one foe's activation: { dest, target|null } where dest is a reachable node
 * (with its path) and target is the hero to attack from there, if any.
 */
export function planEnemyActivation(map, units, foe) {
  const heroes = units.filter((u) => u.alive && u.side === 'hero');
  const reach = reachableTiles(map, units, foe, CLASSES[foe.cls].move);
  let best = null;
  for (const dest of reach.values()) {
    const ghost = { ...foe, x: dest.x, y: dest.y };
    for (const hero of heroes) {
      if (!canAttackTile(map, ghost, hero.x, hero.y)) continue;
      const score = scoreAttack(map, units, foe, dest, hero);
      if (!best || score > best.score) best = { dest, target: hero, score };
    }
  }
  if (best) return best;
  // No shot this turn: close the distance, favouring cover and high ground on the way.
  let advance = null;
  for (const dest of reach.values()) {
    const nearest = Math.min(...heroes.map((h) => manhattan(dest.x, dest.y, h.x, h.y)));
    const score = -nearest * 3 + terrainAt(map, dest.x, dest.y).cover * 0.2
      + (terrainAt(map, dest.x, dest.y).highGround ? 2 : 0) - dest.cost * 0.1;
    if (!advance || score > advance.score) advance = { dest, target: null, score };
  }
  return advance;
}
