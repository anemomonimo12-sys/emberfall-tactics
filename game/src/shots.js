// Emberfall Tactics — deterministic screenshot scenes behind ?shot=cover|battle|boss|victory.
// Each scene sets up a real mid-battle position with the game's own state and overlays
// (movement tiles, attack range, damage forecast), then freezes animation so the same
// URL always renders the same frame. Nothing here is reachable in normal play.

function place(state, id, x, y, hp = null) {
  const unit = state.units.find((u) => u.id === id || u.cls === id && u.side === 'foe' && !u._placed);
  if (!unit) return null;
  unit._placed = true;
  unit.x = x; unit.y = y; unit.px = x; unit.py = y;
  if (hp !== null) unit.hp = hp;
  return unit;
}

function foeAt(state, cls, nth = 0) {
  return state.units.filter((u) => u.side === 'foe' && u.cls === cls)[nth];
}

export function stageShot(name, api) {
  const { state, startBattle, selectUnit, showForecast, log, updateHud, refreshOverlays } = api;
  state.frozen = true;

  if (name === 'battle') {
    // Battle 2: the mage lines up an Ember Nova on two clustered raiders in the ruins.
    startBattle(1);
    state.turn = 4;
    place(state, 'bram', 5, 4, 27); place(state, 'wren', 2, 3, 23);
    const sola = place(state, 'sola', 5, 6, 16);
    place(state, 'mira', 4, 7, 25); place(state, 'fenn', 7, 6, 19);
    place(state, 'brute', 7, 4, 21); place(state, 'skitter', 6, 2, 18);
    place(state, 'stinger', 11, 3, 20); place(state, 'hexer', 8, 5, 12);
    place(state, 'brute', 8, 7, 30); place(state, 'skitter', 6, 8, 9);
    state.units.find((u) => u.id === 'bram').acted = true;
    selectUnit(sola);
    state.targeting = 'nova';
    refreshOverlays();
    state.floaters.push({ x: 7, y: 4, text: '−9', color: '#ffe9a8', big: false, t: 0.35 });
    log('🔥 Ember Nova: click a tile within 3 — every foe in the 3×3 blast takes 10.');
    log('Wren hits Stinger for 9 — 11/20 HP left.', 'good');
    updateHud();
    return;
  }

  if (name === 'boss') {
    // Battle 3: Bram faces the Ash Warlord at the gate, forecast open, party closing in.
    startBattle(2);
    state.turn = 5;
    const bram = place(state, 'bram', 8, 4, 24);
    place(state, 'wren', 6, 2, 18); place(state, 'sola', 6, 6, 21);
    place(state, 'mira', 5, 4, 20); place(state, 'fenn', 8, 6, 15);
    const warlord = place(state, 'warlord', 9, 4, 31);
    place(state, 'brute', 9, 2, 17); place(state, 'brute', 9, 6, 30);
    place(state, 'hexer', 10, 3, 19); place(state, 'stinger', 10, 5, 11);
    place(state, 'skitter', 7, 1, 0); place(state, 'skitter', 10, 7, 18);
    for (const u of state.units) if (u.hp <= 0) u.alive = false;
    bram.guardBonus = 3;
    selectUnit(bram);
    showForecast(bram, warlord);
    log('🛡 Bram raises Bulwark: +3 armour for adjacent allies.', 'good');
    log('👑 The Warlord\'s cleave catches Fenn for 6!', 'bad');
    updateHud();
    return;
  }

  if (name === 'victory') {
    // Campaign cleared: the victory overlay over the final battlefield.
    startBattle(2);
    state.turn = 7;
    state.phase = 'over';
    place(state, 'bram', 8, 4, 19); place(state, 'wren', 7, 2, 14);
    place(state, 'sola', 7, 6, 21); place(state, 'mira', 6, 4, 25);
    place(state, 'fenn', 9, 5, 11);
    for (const foe of state.units.filter((u) => u.side === 'foe')) foe.alive = false;
    selectUnit(state.units[0]);
    const overlay = document.getElementById('overlay');
    overlay.innerHTML = '<h2>👑 THE GATE IS YOURS!</h2><div class="stars">★★★</div>' +
      '<p>The Ash Warlord has fallen in 7 turns (par 8). Emberfall is free — campaign complete. ' +
      'Play again and chase 3 stars on every battle!</p>' +
      '<button class="primary">↻ Play the campaign again</button>';
    overlay.hidden = false;
    log('☠ Ash Warlord is down!', 'good');
    updateHud();
    return;
  }

  // Cover (default): Battle 1 at the ford — Wren selected, movement and attack range
  // overlays up, damage forecast open on the brute holding the bridge.
  startBattle(0);
  state.turn = 3;
  place(state, 'bram', 6, 3, 30);
  const wren = place(state, 'wren', 4, 3, 23);
  place(state, 'sola', 5, 5, 21); place(state, 'mira', 4, 6, 25);
  place(state, 'fenn', 6, 6, 22);
  const brute = place(state, 'brute', 7, 3, 18);
  place(state, 'brute', 8, 5, 30); place(state, 'stinger', 10, 2, 20);
  place(state, 'skitter', 8, 7, 13); place(state, 'hexer', 10, 4, 19);
  state.units.find((u) => u.id === 'bram').acted = true;
  selectUnit(wren);
  showForecast(wren, brute);
  state.floaters.push({ x: 8, y: 7, text: 'CRIT −12', color: '#ffd94d', big: true, t: 0.3 });
  log('Fenn hits Skitter for 12 (critical!) — 13/18 HP left.', 'good');
  log('Raider Brute hits Bram for 7 — 30/36 HP left.', 'bad');
  updateHud();
}
