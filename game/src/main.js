// Emberfall Tactics — game state and turn flow: select a hero, move on the blue tiles,
// strike foes on the red tiles after reading the damage forecast, then the enemy phase
// answers. Three battles, terrain cover, abilities with cooldowns, counters and a boss.

import { COLS, ROWS, TILE, CLASSES, HEROES, MAPS } from './config.js';
import {
  makeUnit, reachableTiles, pathTo, canAttackTile, attackTilesFrom,
  forecastAttack, rollAttack, terrainAt, unitAt, manhattan, key,
} from './rules.js';
import { planEnemyActivation } from './ai.js';
import { drawBoard } from './render.js';
import { sfx, toggleSound } from './sound.js';
import { stageShot } from './shots.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const state = {
  battle: 0, map: MAPS[0], units: [], phase: 'player', turn: 1,
  selected: null, moveTiles: null, attackTiles: [], abilityTiles: [],
  targeting: null, pendingTarget: null, hover: null, cursor: null, pathPreview: null,
  floaters: [], projectiles: [], busy: false, frozen: false, undo: null,
  heroesActedFlash: false,
};
window.__emberfall = state; // handy for play-testing in the console

const heroes = () => state.units.filter((u) => u.side === 'hero');
const foes = () => state.units.filter((u) => u.side === 'foe');
const alive = (list) => list.filter((u) => u.alive);
const actionable = (u) => u && u.side === 'hero' && u.alive && !u.acted && state.phase === 'player' && !state.busy;

/* ---------------- battle setup ---------------- */

export function startBattle(index, carryHp = null) {
  state.battle = index;
  state.map = MAPS[index];
  state.turn = 1;
  state.phase = 'player';
  state.selected = null; state.moveTiles = null; state.attackTiles = [];
  state.abilityTiles = []; state.targeting = null; state.pendingTarget = null;
  state.floaters = []; state.projectiles = []; state.undo = null; state.busy = false;
  state.units = HEROES.map((h, i) => {
    const [x, y] = state.map.heroes[i];
    const unit = makeUnit(h.id, h.cls, h.name, 'hero', x, y);
    if (carryHp && carryHp[h.id] !== undefined) {
      // Between battles the party rests: half of missing HP comes back, the fallen return at half.
      unit.hp = carryHp[h.id] <= 0 ? Math.ceil(unit.maxHp / 2)
        : Math.min(unit.maxHp, carryHp[h.id] + Math.ceil((unit.maxHp - carryHp[h.id]) / 2));
    }
    return unit;
  });
  for (const [cls, x, y] of state.map.foes) {
    state.units.push(makeUnit(`${cls}-${x}-${y}`, cls, CLASSES[cls].name, 'foe', x, y));
  }
  $('log').innerHTML = '';
  log(`⚔ ${state.map.name} — ${state.map.objective}`, 'good');
  log('Click a hero: blue tiles are movement, red tiles are attack range.');
  hideOverlay();
  updateHud();
}

function checkBattleEnd() {
  if (alive(heroes()).length === 0) {
    state.phase = 'over';
    sfx.defeat();
    showOverlay('💀 DEFEAT', 'The Emberfall company has fallen. The raiders keep the ford… this time.',
      '↻ Try the battle again', () => startBattle(state.battle));
    updateHud();
    return true;
  }
  const warlordDown = state.battle === 2 && foes().some((f) => f.cls === 'warlord' && !f.alive);
  if (alive(foes()).length === 0 || warlordDown) {
    state.phase = 'over';
    sfx.victory();
    const par = state.map.par;
    const stars = state.turn <= par ? 3 : state.turn <= par + 3 ? 2 : 1;
    const starText = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    if (state.battle < MAPS.length - 1) {
      showOverlay('🏆 VICTORY!', `${state.map.name} cleared in ${state.turn} turns (par ${par}). ` +
        'The party rests and recovers half its wounds before the next battle.',
        `▶ ${MAPS[state.battle + 1].name}`, () => {
          const carry = {};
          for (const h of heroes()) carry[h.id] = h.alive ? h.hp : 0;
          startBattle(state.battle + 1, carry);
        }, starText);
    } else {
      showOverlay('👑 THE GATE IS YOURS!', `The Ash Warlord has fallen in ${state.turn} turns. ` +
        'Emberfall is free — campaign complete. Play again and chase 3 stars on every battle!',
        '↻ Play the campaign again', () => startBattle(0), starText);
    }
    updateHud();
    return true;
  }
  return false;
}

/* ---------------- selection and overlays ---------------- */

export function refreshOverlays() {
  const u = state.selected;
  state.moveTiles = null; state.attackTiles = []; state.abilityTiles = [];
  if (!u || !u.alive || state.phase === 'over') return;
  if (state.targeting === 'nova') {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (manhattan(u.x, u.y, x, y) <= 3) state.abilityTiles.push({ x, y });
    }
    return;
  }
  if (state.targeting === 'mend') {
    state.abilityTiles = alive(heroes())
      .filter((h) => h !== u && manhattan(u.x, u.y, h.x, h.y) <= 3)
      .map((h) => ({ x: h.x, y: h.y }));
    return;
  }
  if (u.side === 'foe') { // inspecting a foe shows its threat: where it can go and hit
    state.moveTiles = reachableTiles(state.map, state.units, u, CLASSES[u.cls].move);
    state.attackTiles = attackTilesFrom(state.map, u);
    return;
  }
  if (!actionable(u) && state.phase !== 'player') return;
  if (!u.moved && !u.acted) state.moveTiles = reachableTiles(state.map, state.units, u, CLASSES[u.cls].move);
  if (!u.acted) state.attackTiles = attackTilesFrom(state.map, u);
}

export function selectUnit(unit) {
  state.selected = unit;
  state.pendingTarget = null;
  state.targeting = null;
  if (unit) sfx.select();
  refreshOverlays();
  updateHud();
}

function deselect() {
  state.selected = null; state.pendingTarget = null; state.targeting = null;
  refreshOverlays();
  updateHud();
}

/* ---------------- combat ---------------- */

function addFloater(unit, text, color, big = false) {
  state.floaters.push({ x: unit.x, y: unit.y, text, color, big, t: 0 });
}

async function animateMove(unit, destNode) {
  const path = pathTo(destNode);
  state.busy = true;
  sfx.move();
  for (const step of path.slice(1)) {
    unit.x = step.x; unit.y = step.y;
    await sleep(state.frozen ? 0 : 105);
  }
  unit.px = unit.x; unit.py = unit.y;
  state.busy = false;
}

async function strike(attacker, defender, opts = {}) {
  const fc = forecastAttack(state.map, attacker, defender, opts);
  const ranged = manhattan(attacker.x, attacker.y, defender.x, defender.y) > 1;
  if (ranged) {
    sfx.shoot();
    state.projectiles.push({
      fromX: attacker.x, fromY: attacker.y, toX: defender.x, toY: defender.y, t: 0,
      icon: attacker.cls === 'mage' || attacker.cls === 'hexer' ? '🔥' : '➶',
    });
    await sleep(state.frozen ? 0 : 340);
  } else {
    sfx.swing();
    await sleep(state.frozen ? 0 : 160);
  }
  const roll = rollAttack(fc, Math.random);
  if (!roll.hit) {
    sfx.miss();
    addFloater(defender, 'MISS', '#cfc3e8');
    const why = fc.reasons.length ? ` (${fc.reasons.join(', ')})` : '';
    log(`${attacker.name} attacks ${defender.name} — missed at ${fc.hit}%${why}.`,
      attacker.side === 'hero' ? 'bad' : 'good');
    return roll;
  }
  defender.hp -= roll.damage;
  if (roll.crit) { sfx.crit(); addFloater(defender, `CRIT −${roll.damage}`, '#ffd94d', true); }
  else { sfx.hit(); addFloater(defender, `−${roll.damage}`, defender.side === 'hero' ? '#ff8a7a' : '#ffe9a8', roll.damage >= 12); }
  log(`${attacker.name} hits ${defender.name} for ${roll.damage}${roll.crit ? ' (critical!)' : ''}` +
    ` — ${Math.max(0, defender.hp)}/${defender.maxHp} HP left.`,
    attacker.side === 'hero' ? 'good' : 'bad');
  if (defender.hp <= 0 && defender.alive) {
    defender.alive = false;
    sfx.death();
    addFloater(defender, '☠ DOWN', '#ffffff', true);
    log(`☠ ${defender.name} is down!`, defender.side === 'foe' ? 'good' : 'bad');
  }
  await sleep(state.frozen ? 0 : 260);
  return roll;
}

/** One full attack plus the defender's counterattack if it survives in range. */
async function resolveAttack(attacker, defender, opts = {}) {
  state.busy = true;
  state.pendingTarget = null;
  updateHud();
  await strike(attacker, defender, opts);
  if (attacker.cls === 'warlord' && defender.alive !== undefined) {
    // Boss cleave: every other adjacent hero takes splash damage.
    for (const h of alive(heroes())) {
      if (h !== defender && manhattan(attacker.x, attacker.y, h.x, h.y) === 1) {
        h.hp -= 6;
        addFloater(h, 'CLEAVE −6', '#ff8a7a');
        log(`👑 The Warlord's cleave catches ${h.name} for 6!`, 'bad');
        if (h.hp <= 0) { h.alive = false; log(`☠ ${h.name} is down!`, 'bad'); }
      }
    }
  }
  if (defender.alive && attacker.alive && canAttackTile(state.map, defender, attacker.x, attacker.y)) {
    log(`${defender.name} counterattacks!`);
    await strike(defender, attacker);
  }
  state.busy = false;
}

async function finishHeroAction(unit) {
  unit.acted = true;
  unit.piercing = false;
  state.undo = null;
  deselect();
  if (checkBattleEnd()) return;
  if (alive(heroes()).every((h) => h.acted)) {
    log('All heroes have acted — enemy phase!');
    await sleep(state.frozen ? 0 : 650);
    endTurn();
  }
  updateHud();
}

/* ---------------- abilities ---------------- */

function abilityReady(unit) {
  if (!unit) return false;
  const ability = CLASSES[unit.cls].ability;
  return Boolean(ability) && unit.cooldown <= 0 && actionable(unit);
}

async function useAbility() {
  const u = state.selected;
  if (!abilityReady(u)) return;
  const ability = CLASSES[u.cls].ability;
  if (u.cls === 'knight') { // Bulwark: instant, ends the action
    u.cooldown = ability.cooldown;
    for (const h of alive(heroes())) {
      if (manhattan(u.x, u.y, h.x, h.y) <= 1) h.guardBonus = 3;
    }
    addFloater(u, '🛡 BULWARK', '#7db4ff', true);
    log(`🛡 ${u.name} raises Bulwark: +3 armour for adjacent allies.`, 'good');
    sfx.heal();
    await finishHeroAction(u);
  } else if (u.cls === 'scout') { // Slipstream: refresh movement only
    u.cooldown = ability.cooldown;
    u.moved = false;
    addFloater(u, '💨 SLIPSTREAM', '#a8e063', true);
    log(`💨 ${u.name} slipstreams — movement refreshed, action kept.`, 'good');
    sfx.move();
    refreshOverlays(); updateHud();
  } else if (u.cls === 'archer') {
    state.targeting = 'piercing';
    log('🎯 Piercing Shot: click a foe in range — cover will not save them.');
    refreshOverlays(); updateHud();
  } else if (u.cls === 'mage') {
    state.targeting = 'nova';
    log('🔥 Ember Nova: click a tile within 3 — every foe in the 3×3 blast takes 10.');
    refreshOverlays(); updateHud();
  } else if (u.cls === 'cleric') {
    state.targeting = 'mend';
    log('✚ Mend: click a wounded ally within 3 tiles to heal 14 HP.');
    refreshOverlays(); updateHud();
  }
}

async function resolveTargeting(x, y) {
  const u = state.selected;
  const mode = state.targeting;
  state.targeting = null;
  if (mode === 'piercing') {
    const target = unitAt(state.units, x, y);
    if (target && target.side === 'foe' && canAttackTile(state.map, u, x, y)) {
      u.cooldown = CLASSES.archer.ability.cooldown;
      log(`🎯 ${u.name} looses a Piercing Shot at ${target.name}!`, 'good');
      await resolveAttack(u, target, { piercing: true, bonusDamage: 5 });
      await finishHeroAction(u);
      return;
    }
  } else if (mode === 'nova' && manhattan(u.x, u.y, x, y) <= 3) {
    u.cooldown = CLASSES.mage.ability.cooldown;
    sfx.nova();
    state.busy = true;
    const victims = alive(foes()).filter((f) => Math.abs(f.x - x) <= 1 && Math.abs(f.y - y) <= 1);
    addFloater({ x, y }, '🔥 NOVA', '#ffb347', true);
    for (const victim of victims) {
      victim.hp -= 10;
      addFloater(victim, '−10', '#ffb347', true);
      log(`🔥 Ember Nova scorches ${victim.name} for 10.`, 'good');
      if (victim.hp <= 0) { victim.alive = false; log(`☠ ${victim.name} is down!`, 'good'); }
    }
    if (!victims.length) log('🔥 Ember Nova scorches empty ground.');
    await sleep(state.frozen ? 0 : 420);
    state.busy = false;
    await finishHeroAction(u);
    return;
  } else if (mode === 'mend') {
    const target = unitAt(state.units, x, y);
    if (target && target.side === 'hero' && target !== u && manhattan(u.x, u.y, x, y) <= 3) {
      u.cooldown = CLASSES.cleric.ability.cooldown;
      const healed = Math.min(14, target.maxHp - target.hp);
      target.hp += healed;
      addFloater(target, `✚ +${healed}`, '#a8e063', true);
      log(`✚ ${u.name} mends ${target.name} for ${healed} HP.`, 'good');
      sfx.heal();
      await finishHeroAction(u);
      return;
    }
  }
  log('Ability cancelled.');
  refreshOverlays(); updateHud();
}

/* ---------------- enemy phase ---------------- */

export async function endTurn() {
  if (state.phase !== 'player' || state.busy) return;
  deselect();
  state.phase = 'enemy';
  state.busy = true;
  sfx.turn();
  log(`— Enemy phase (turn ${state.turn}) —`, 'bad');
  updateHud();
  await sleep(state.frozen ? 0 : 550);
  for (const foe of alive(foes())) {
    if (state.phase === 'over') break;
    if (!foe.alive) continue;
    state.selected = foe; // spotlight the acting foe
    refreshOverlays(); updateHud();
    await sleep(state.frozen ? 0 : 320);
    // Hexers curse a cluster: 2+ heroes in one 3×3 within reach means a blast.
    if (foe.cls === 'hexer') {
      const cluster = alive(heroes()).filter((h) => manhattan(foe.x, foe.y, h.x, h.y) <= 3);
      if (cluster.length >= 2 && Math.random() < 0.75) {
        sfx.nova();
        addFloater(foe, '☠ HEX BLAST', '#d28aff', true);
        for (const h of cluster) {
          h.hp -= 7;
          addFloater(h, '−7', '#d28aff');
          if (h.hp <= 0) { h.alive = false; log(`☠ ${h.name} is down!`, 'bad'); }
        }
        log(`☠ ${foe.name} hex-blasts ${cluster.map((h) => h.name).join(' and ')} for 7 each!`, 'bad');
        await sleep(state.frozen ? 0 : 500);
        if (checkBattleEnd()) return;
        continue;
      }
    }
    const plan = planEnemyActivation(state.map, state.units, foe);
    if (plan && (plan.dest.x !== foe.x || plan.dest.y !== foe.y)) {
      state.busy = false; // animateMove manages the flag itself
      await animateMove(foe, plan.dest);
      state.busy = true;
    }
    if (plan && plan.target && plan.target.alive && canAttackTile(state.map, foe, plan.target.x, plan.target.y)) {
      state.busy = false;
      await resolveAttack(foe, plan.target);
      state.busy = true;
    }
    foe.acted = true;
    if (checkBattleEnd()) return;
    await sleep(state.frozen ? 0 : 240);
  }
  // New player turn: refresh heroes, tick cooldowns, Bulwark expires.
  state.turn += 1;
  state.phase = 'player';
  state.busy = false;
  state.selected = null;
  for (const h of heroes()) {
    h.moved = false; h.acted = false; h.guardBonus = 0;
    if (h.cooldown > 0) h.cooldown -= 1;
  }
  for (const f of foes()) f.acted = false;
  sfx.turn();
  log(`— Player phase, turn ${state.turn} —`, 'good');
  const next = alive(heroes()).find((h) => !h.acted);
  if (next) selectUnit(next); else { refreshOverlays(); updateHud(); }
}

/* ---------------- input ---------------- */

async function clickTile(x, y) {
  if (state.busy || state.phase !== 'player') return;
  const clicked = unitAt(state.units, x, y);
  if (state.targeting) { await resolveTargeting(x, y); return; }
  const u = state.selected;
  if (actionable(u)) {
    if (clicked && clicked.side === 'foe' && !u.acted && canAttackTile(state.map, u, x, y)) {
      showForecast(u, clicked);
      return;
    }
    if (!u.moved && state.moveTiles && state.moveTiles.has(key(x, y)) && !(clicked && clicked !== u)) {
      const from = { x: u.x, y: u.y };
      const dest = state.moveTiles.get(key(x, y));
      state.pathPreview = null;
      state.pendingTarget = null;
      await animateMove(u, dest);
      u.moved = true;
      state.undo = { unit: u, from };
      const t = terrainAt(state.map, u.x, u.y);
      log(`${u.name} moves to ${t.name}${t.cover ? ` (cover −${t.cover}% to be hit)` : ''}.`);
      refreshOverlays(); updateHud();
      return;
    }
  }
  if (clicked) selectUnit(clicked);
  else if (!u || !u.moved) deselect();
}

function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) * (canvas.width / rect.width) / TILE);
  const y = Math.floor((event.clientY - rect.top) * (canvas.height / rect.height) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

canvas.addEventListener('click', (event) => {
  const tile = tileFromEvent(event);
  if (tile) { state.cursor = tile; clickTile(tile.x, tile.y); }
});
canvas.addEventListener('mousemove', (event) => {
  const tile = tileFromEvent(event);
  state.hover = tile;
  state.pathPreview = null;
  if (!tile || state.busy || state.phase !== 'player') return;
  const u = state.selected;
  if (actionable(u) && !u.moved && state.moveTiles && state.moveTiles.has(key(tile.x, tile.y))) {
    state.pathPreview = pathTo(state.moveTiles.get(key(tile.x, tile.y)));
  }
  // Hovering a foe in range previews the forecast; the Attack button commits.
  const hovered = unitAt(state.units, tile.x, tile.y);
  if (actionable(u) && !u.acted && hovered && hovered.side === 'foe'
      && canAttackTile(state.map, u, tile.x, tile.y) && state.pendingTarget !== hovered) {
    showForecast(u, hovered);
  }
});

document.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  const cursor = state.cursor || (state.selected ? { x: state.selected.x, y: state.selected.y } : { x: 0, y: 0 });
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    state.cursor = {
      x: Math.max(0, Math.min(COLS - 1, cursor.x + moves[k][0])),
      y: Math.max(0, Math.min(ROWS - 1, cursor.y + moves[k][1])),
    };
    event.preventDefault();
  } else if (k === 'enter' || k === ' ') {
    if (state.pendingTarget) confirmAttack();
    else clickTile(cursor.x, cursor.y);
    event.preventDefault();
  } else if (k === 'tab') {
    const ready = alive(heroes()).filter((h) => !h.acted);
    if (ready.length) {
      const idx = ready.indexOf(state.selected);
      selectUnit(ready[(idx + 1) % ready.length]);
    }
    event.preventDefault();
  } else if (k === 'e') endTurn();
  else if (k === 'escape') { state.pendingTarget = null; state.targeting = null; refreshOverlays(); updateHud(); }
  else if (k === 'u') undoMove();
  else if (k === 'm') $('sound-btn').click();
  else if (k >= '1' && k <= '5') {
    const hero = heroes()[Number(k) - 1];
    if (hero && hero.alive) selectUnit(hero);
  }
});

function undoMove() {
  if (!state.undo || state.busy) return;
  const { unit, from } = state.undo;
  unit.x = from.x; unit.y = from.y; unit.px = from.x; unit.py = from.y;
  unit.moved = false;
  state.undo = null;
  state.pendingTarget = null;
  selectUnit(unit);
  log(`${unit.name} takes the move back.`);
}

async function confirmAttack() {
  const u = state.selected, target = state.pendingTarget;
  if (!actionable(u) || !target || !target.alive) return;
  await resolveAttack(u, target);
  await finishHeroAction(u);
}

$('confirm-attack').addEventListener('click', confirmAttack);
$('cancel-attack').addEventListener('click', () => { state.pendingTarget = null; updateHud(); });
$('ability-btn').addEventListener('click', useAbility);
$('wait-btn').addEventListener('click', async () => {
  if (actionable(state.selected)) { log(`${state.selected.name} waits.`); await finishHeroAction(state.selected); }
});
$('undo-btn').addEventListener('click', undoMove);
$('end-turn').addEventListener('click', endTurn);
$('restart-btn').addEventListener('click', () => { if (!state.busy) startBattle(state.battle); });
$('sound-btn').addEventListener('click', () => {
  $('sound-btn').textContent = toggleSound() ? '🔊 Sound on' : '🔇 Sound off';
});
$('help-btn').addEventListener('click', () => {
  showOverlay('How to play',
    'Each hero moves once (blue tiles) and acts once per turn: attack a foe on a red tile, ' +
    'use their ✦ ability, or Wait. Read the damage forecast before you commit — forest and ruins ' +
    'give cover, hills give +10% to hit, and foes in range counterattack. Archers cannot shoot ' +
    'adjacent foes. Kill the healer-hunting raiders before they focus your Cleric. Clear all ' +
    '3 battles; fewer turns than par earns 3 stars.',
    '▶ Back to battle', hideOverlay);
});

/* ---------------- HUD ---------------- */

export function log(text, cls = '') {
  const li = document.createElement('li');
  li.textContent = text;
  if (cls) li.className = cls;
  const list = $('log');
  list.prepend(li);
  while (list.children.length > 7) list.lastChild.remove();
  $('status').textContent = text;
}

export function showForecast(attacker, defender) {
  state.pendingTarget = defender;
  const fc = forecastAttack(state.map, attacker, defender);
  const def = CLASSES[defender.cls];
  $('forecast-body').innerHTML =
    `<span class="big">${attacker.name} → ${defender.name}</span><br>` +
    `Hit <b>${fc.hit}%</b> · Damage <b>${fc.damage}</b>${fc.lethal ? ' <b>(lethal!)</b>' : ''} · Crit ${fc.crit}%<br>` +
    (fc.reasons.length ? `<span class="why">Why: ${fc.reasons.join(' · ')}</span><br>` : '') +
    `<span class="why">${defender.name}: ${defender.hp}/${defender.maxHp} HP · armour ${def.armor}` +
    ` · standing on ${terrainAt(state.map, defender.x, defender.y).name}</span><br>` +
    (fc.counter
      ? `<span class="counter">⚠ Counterattack if it survives: ~${fc.counterDamage} damage back</span>`
      : '<span class="why">No counterattack — out of its range. Safe shot.</span>');
  updateHud();
}

function showOverlay(title, text, buttonText, onClick, stars = '') {
  const overlay = $('overlay');
  overlay.innerHTML = `<h2>${title}</h2>${stars ? `<div class="stars">${stars}</div>` : ''}` +
    `<p>${text}</p><button class="primary">${buttonText}</button>`;
  overlay.hidden = false;
  overlay.querySelector('button').addEventListener('click', onClick);
}
function hideOverlay() { $('overlay').hidden = true; }

export function updateHud() {
  const u = state.selected;
  $('objective').textContent = `${state.map.name} — ${state.map.objective}`;
  const banner = $('phase-banner');
  banner.textContent = state.phase === 'player' ? '▶ PLAYER PHASE'
    : state.phase === 'enemy' ? '▶ ENEMY PHASE' : 'BATTLE OVER';
  banner.className = state.phase === 'enemy' ? 'enemy' : '';
  banner.id = 'phase-banner';
  $('turn-count').textContent =
    `Turn ${state.turn} · Battle ${state.battle + 1} of 3 · Foes left ${alive(foes()).length}`;

  // Turn order chips: heroes first, then foes; spent/dead dimmed, actor lifted.
  $('turn-order').innerHTML = [...heroes(), ...foes()].map((unit) => {
    const cls = ['chip', unit.side === 'hero' ? 'ally' : 'enemy'];
    if (!unit.alive) cls.push('dead');
    else if (unit === u) cls.push('active');
    else if (unit.acted) cls.push('done');
    return `<div class="${cls.join(' ')}" title="${unit.name} — ${CLASSES[unit.cls].name}">` +
      `<b>${CLASSES[unit.cls].glyph}</b>` +
      `<small>${unit.alive ? unit.hp + ' HP' : 'DOWN'}</small></div>`;
  }).join('');

  if (u) {
    const c = CLASSES[u.cls];
    const t = terrainAt(state.map, u.x, u.y);
    $('unit-name').textContent = `${c.icon} ${u.name} — ${c.name}${u.side === 'foe' ? ' (enemy)' : ''}`;
    $('unit-role').textContent = `${c.role} · on ${t.name}${t.cover ? ` (cover −${t.cover}%)` : ''}` +
      (u.side === 'hero' ? (u.acted ? ' · acted ✓' : u.moved ? ' · moved, action left' : ' · ready') : ' · threat shown');
    $('unit-stats').innerHTML =
      `<span class="stat">HP <b>${Math.max(0, u.hp)}/${u.maxHp}</b></span>` +
      `<span class="stat">Move <b>${c.move}</b></span>` +
      `<span class="stat">Range <b>${c.range[0] === c.range[1] ? c.range[0] : c.range[0] + '–' + c.range[1]}</b></span>` +
      `<span class="stat">Damage <b>${c.damage}</b></span>` +
      `<span class="stat">Armour <b>${c.armor + u.guardBonus}</b></span>` +
      `<span class="stat">Crit <b>${c.crit}%</b></span>`;
    $('unit-hpfill').style.width = `${Math.max(0, u.hp / u.maxHp) * 100}%`;
    $('unit-ability').textContent = c.ability
      ? `✦ ${c.ability.text}${u.cooldown > 0 ? ` (ready in ${u.cooldown} turn${u.cooldown > 1 ? 's' : ''})` : ' (ready!)'}`
      : '';
  } else {
    $('unit-name').textContent = state.phase === 'enemy' ? 'Enemy phase…' : 'Select a unit';
    $('unit-role').textContent = 'Blue tiles = movement · Red tiles = attack range · Click a foe to see its threat';
    $('unit-stats').innerHTML = '';
    $('unit-hpfill').style.width = '100%';
    $('unit-ability').textContent = '';
  }

  $('forecast').hidden = !state.pendingTarget;
  const ability = u && CLASSES[u.cls].ability;
  $('ability-btn').disabled = !abilityReady(u);
  $('ability-btn').textContent = ability
    ? `✦ ${ability.name}${u.cooldown > 0 ? ` (${u.cooldown})` : ''}` : '✦ Ability';
  $('wait-btn').disabled = !actionable(u);
  $('undo-btn').disabled = !state.undo || state.busy;
  $('end-turn').disabled = state.phase !== 'player' || state.busy;
}

/* ---------------- main loop + boot ---------------- */

let lastTime = 0;
function frame(time) {
  const dt = Math.min(0.05, (time - lastTime) / 1000 || 0);
  lastTime = time;
  if (!state.frozen) {
    for (const unit of state.units) { // ease drawn position toward the logical tile
      unit.px += (unit.x - unit.px) * Math.min(1, dt * 11);
      unit.py += (unit.y - unit.py) * Math.min(1, dt * 11);
    }
    for (const f of state.floaters) f.t += dt;
    state.floaters = state.floaters.filter((f) => f.t < 1.4);
    for (const p of state.projectiles) p.t += dt * 2.4;
    state.projectiles = state.projectiles.filter((p) => p.t < 1.05);
  }
  drawBoard(ctx, state, state.frozen ? 1000 : time);
  requestAnimationFrame(frame);
}

startBattle(0);
const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot, { state, startBattle, selectUnit, showForecast, log, updateHud, refreshOverlays });
else selectUnit(state.units[0]);
requestAnimationFrame(frame);
