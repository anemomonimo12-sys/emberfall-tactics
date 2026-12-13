// Emberfall Tactics — canvas renderer: terrain, range overlays, unit tokens, HP bars,
// floating combat text and projectiles. Reads state, never changes it.

import { COLS, ROWS, TILE, CLASSES } from './config.js';

const TERRAIN_FILL = {
  '.': ['#7fae56', '#74a24e'], F: ['#4d7c3f', '#457139'], H: ['#b09a63', '#a38d58'],
  R: ['#8d8578', '#7f776a'], W: ['#2e6fb7', '#2a64a6'], B: ['#9a6b42', '#8d613a'],
  '#': ['#5b5468', '#524b5e'],
};

function drawTerrainTile(ctx, ch, x, y, time) {
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = TERRAIN_FILL[ch][(x + y) % 2];
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(20,30,16,.35)';
  ctx.strokeRect(px + .5, py + .5, TILE - 1, TILE - 1);
  ctx.save();
  ctx.translate(px, py);
  if (ch === 'F') { // three pines
    for (const [tx, ty, s] of [[16, 34, 1], [38, 26, 1.25], [28, 46, .85]]) {
      ctx.fillStyle = '#5a3d22'; ctx.fillRect(tx - 2, ty + 10 * s, 4, 8 * s);
      ctx.fillStyle = '#1f4d2a';
      ctx.beginPath(); ctx.moveTo(tx, ty - 16 * s); ctx.lineTo(tx - 11 * s, ty + 12 * s); ctx.lineTo(tx + 11 * s, ty + 12 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2c6b3a';
      ctx.beginPath(); ctx.moveTo(tx, ty - 16 * s); ctx.lineTo(tx - 6 * s, ty + 4 * s); ctx.lineTo(tx + 6 * s, ty + 4 * s); ctx.closePath(); ctx.fill();
    }
  } else if (ch === 'H') { // hill peak + contour
    ctx.strokeStyle = 'rgba(90,70,35,.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(8, 50); ctx.lineTo(32, 16); ctx.lineTo(57, 50); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(20, 50); ctx.lineTo(32, 32); ctx.lineTo(45, 50); ctx.stroke();
    ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.moveTo(26, 25); ctx.lineTo(32, 16); ctx.lineTo(38, 25); ctx.lineTo(32, 29); ctx.closePath(); ctx.fill();
  } else if (ch === 'W') { // river waves, drifting with time
    ctx.strokeStyle = 'rgba(190,225,255,.75)'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const wy = 14 + i * 18, off = ((time / 40 + i * 13 + x * 7) % 26) - 13;
      ctx.beginPath();
      ctx.moveTo(6 + off, wy); ctx.quadraticCurveTo(18 + off, wy - 6, 30 + off, wy);
      ctx.quadraticCurveTo(42 + off, wy + 6, 54 + off, wy); ctx.stroke();
    }
  } else if (ch === 'B') { // bridge planks
    ctx.fillStyle = '#6e4a2a';
    for (let i = 0; i < 5; i++) ctx.fillRect(4, 6 + i * 12, TILE - 8, 3);
    ctx.fillStyle = '#54381f'; ctx.fillRect(2, 0, 5, TILE); ctx.fillRect(TILE - 7, 0, 5, TILE);
  } else if (ch === 'R') { // broken pillars
    ctx.fillStyle = '#cfc6b4';
    ctx.fillRect(12, 18, 10, 34); ctx.fillRect(42, 28, 10, 24);
    ctx.fillStyle = '#a89d88'; ctx.fillRect(9, 13, 16, 6); ctx.fillRect(39, 23, 16, 6);
    ctx.fillRect(24, 48, 18, 6);
    ctx.strokeStyle = 'rgba(60,52,40,.5)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(17, 20); ctx.lineTo(14, 36); ctx.lineTo(19, 50); ctx.stroke();
  } else if (ch === '#') { // cliff rocks
    ctx.fillStyle = '#3f3949';
    ctx.beginPath(); ctx.moveTo(4, 58); ctx.lineTo(18, 20); ctx.lineTo(34, 40); ctx.lineTo(46, 12); ctx.lineTo(62, 58); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6d647e';
    ctx.beginPath(); ctx.moveTo(46, 12); ctx.lineTo(62, 58); ctx.lineTo(46, 58); ctx.closePath(); ctx.fill();
  } else { // plains: grass tufts, deterministic per tile
    ctx.strokeStyle = 'rgba(46,84,32,.6)'; ctx.lineWidth = 2;
    const seed = (x * 31 + y * 17) % 5;
    for (let i = 0; i < 3; i++) {
      const gx = 12 + ((seed + i * 17) % 40), gy = 18 + ((seed * 3 + i * 15) % 34);
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 7);
      ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 6, gy - 8); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawOverlays(ctx, state, time) {
  const pulse = 0.16 + 0.07 * Math.sin(time / 220);
  if (state.moveTiles) {
    for (const node of state.moveTiles.values()) {
      ctx.fillStyle = `rgba(40,130,255,${pulse + 0.3})`;
      ctx.fillRect(node.x * TILE + 2, node.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(160,210,255,.85)'; ctx.lineWidth = 2;
      ctx.strokeRect(node.x * TILE + 3, node.y * TILE + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = 'rgba(235,248,255,.95)';
      ctx.beginPath(); ctx.arc(node.x * TILE + TILE / 2, node.y * TILE + TILE / 2, 4.5, 0, 7); ctx.fill();
    }
  }
  for (const t of state.attackTiles || []) {
    ctx.fillStyle = `rgba(255,70,60,${pulse})`;
    ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = 'rgba(255,90,80,.95)'; ctx.lineWidth = 3;
    ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
  }
  for (const t of state.abilityTiles || []) {
    ctx.fillStyle = `rgba(190,110,255,${pulse + 0.08})`;
    ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = 'rgba(210,150,255,.95)'; ctx.lineWidth = 3;
    ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
  }
  if (state.pathPreview && state.pathPreview.length > 1) {
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
    ctx.beginPath();
    state.pathPreview.forEach((p, i) => {
      const cx = p.x * TILE + TILE / 2, cy = p.y * TILE + TILE / 2;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
  }
  if (state.hover) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.strokeRect(state.hover.x * TILE + 2, state.hover.y * TILE + 2, TILE - 4, TILE - 4);
  }
  if (state.cursor) {
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3; ctx.setLineDash([8, 5]);
    ctx.strokeRect(state.cursor.x * TILE + 5, state.cursor.y * TILE + 5, TILE - 10, TILE - 10);
    ctx.setLineDash([]);
  }
}

/** Hand-drawn class emblems (vector shapes, so they render identically everywhere). */
function drawClassEmblem(ctx, cls, cx, cy, hero) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (cls === 'knight') { // shield
    ctx.beginPath();
    ctx.moveTo(0, -13); ctx.lineTo(10, -9); ctx.lineTo(10, 2);
    ctx.quadraticCurveTo(10, 10, 0, 14); ctx.quadraticCurveTo(-10, 10, -10, 2);
    ctx.lineTo(-10, -9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = hero ? '#1d4c96' : '#8e1f16';
    ctx.fillRect(-2, -8, 4, 15); ctx.fillRect(-6, -3, 12, 4);
  } else if (cls === 'archer') { // bow + arrow
    ctx.beginPath(); ctx.arc(-3, 0, 12, -1.15, 1.15); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2, -11); ctx.lineTo(2, 11); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(11, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(5, -4); ctx.lineTo(5, 4); ctx.closePath(); ctx.fill();
  } else if (cls === 'mage' || cls === 'hexer') { // flame / hex flame
    ctx.beginPath();
    ctx.moveTo(0, -15); ctx.quadraticCurveTo(9, -4, 8, 4);
    ctx.quadraticCurveTo(7, 12, 0, 13); ctx.quadraticCurveTo(-7, 12, -8, 4);
    ctx.quadraticCurveTo(-9, -5, -3, -9); ctx.quadraticCurveTo(-3, -3, 1, -1);
    ctx.quadraticCurveTo(0, -8, 0, -15); ctx.fill();
    ctx.fillStyle = cls === 'mage' ? '#ff9d2e' : '#d28aff';
    ctx.beginPath(); ctx.arc(0, 6, 4, 0, 7); ctx.fill();
  } else if (cls === 'cleric') { // cross
    ctx.fillRect(-3.5, -13, 7, 26); ctx.fillRect(-10, -4, 20, 7);
  } else if (cls === 'scout') { // dagger
    ctx.beginPath();
    ctx.moveTo(9, -13); ctx.lineTo(12, -10); ctx.lineTo(-2, 6); ctx.lineTo(-6, 2); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-9, -1); ctx.lineTo(-1, -9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4, 4); ctx.lineTo(-10, 11); ctx.stroke();
  } else if (cls === 'brute') { // axe
    ctx.beginPath(); ctx.moveTo(-8, 13); ctx.lineTo(7, -11); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(2, -13); ctx.quadraticCurveTo(15, -11, 14, 1);
    ctx.quadraticCurveTo(8, -3, 3, -2); ctx.closePath(); ctx.fill();
  } else if (cls === 'stinger') { // target
    for (const r of [12, 7.5, 3]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, 7); ctx.fill();
  } else if (cls === 'skitter') { // scorpion tail + claws
    ctx.beginPath(); ctx.arc(0, 3, 10, 0.4, 2.7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(9, -6); ctx.lineTo(14, -13); ctx.lineTo(6, -12); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(-9, 9, 4.5, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(9, 9, 4.5, 0, 7); ctx.stroke();
  } else if (cls === 'warlord') { // crown
    ctx.beginPath();
    ctx.moveTo(-13, 9); ctx.lineTo(-13, -6); ctx.lineTo(-6, 2); ctx.lineTo(0, -11);
    ctx.lineTo(6, 2); ctx.lineTo(13, -6); ctx.lineTo(13, 9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8e1f16';
    for (const x of [-7, 0, 7]) { ctx.beginPath(); ctx.arc(x, 4, 2.2, 0, 7); ctx.fill(); }
  }
  ctx.restore();
}

function drawUnit(ctx, unit, state, time) {
  const cx = unit.px * TILE + TILE / 2, cy = unit.py * TILE + TILE / 2;
  const hero = unit.side === 'hero';
  const boss = unit.cls === 'warlord';
  const r = boss ? 27 : 23;
  const spent = hero && unit.acted && state.phase === 'player';
  ctx.save();
  if (spent) ctx.globalAlpha = 0.55;
  // ground shadow + token
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + r - 2, r * 0.85, 7, 0, 0, 7); ctx.fill();
  const grad = ctx.createRadialGradient(cx - 8, cy - 10, 4, cx, cy, r + 4);
  if (hero) { grad.addColorStop(0, '#7db4ff'); grad.addColorStop(1, '#1d4c96'); }
  else { grad.addColorStop(0, '#ff9a8a'); grad.addColorStop(1, '#8e1f16'); }
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.lineWidth = boss ? 4 : 3;
  ctx.strokeStyle = boss ? '#ffd94d' : hero ? '#d8ecff' : '#ffd2c8';
  ctx.stroke();
  // class emblem + letter badge (silhouette reads even when shrunk)
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  drawClassEmblem(ctx, unit.cls, cx, cy - 2, hero);
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillStyle = hero ? '#0d2c57' : '#571109';
  ctx.beginPath(); ctx.arc(cx + r - 6, cy + r - 8, 9, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillText(CLASSES[unit.cls].glyph, cx + r - 6, cy + r - 7);
  if (unit.guardBonus > 0) { ctx.font = '15px sans-serif'; ctx.fillText('🛡', cx - r + 4, cy - r + 6); }
  ctx.restore();

  // selected ring
  if (state.selected === unit) {
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, r + 6 + Math.sin(time / 180) * 2, 0, 7); ctx.stroke();
  }
  if (state.targeted === unit) {
    ctx.strokeStyle = '#ff4030'; ctx.lineWidth = 4;
    const s = r + 9;
    ctx.beginPath();
    ctx.moveTo(cx - s, cy); ctx.lineTo(cx - s + 12, cy); ctx.moveTo(cx + s - 12, cy); ctx.lineTo(cx + s, cy);
    ctx.moveTo(cx, cy - s); ctx.lineTo(cx, cy - s + 12); ctx.moveTo(cx, cy + s - 12); ctx.lineTo(cx, cy + s);
    ctx.stroke();
  }
  // HP bar + number
  const w = 52, frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(10,10,16,.8)'; ctx.fillRect(cx - w / 2 - 1, cy + r + 3, w + 2, 11);
  ctx.fillStyle = frac > 0.5 ? '#57d977' : frac > 0.25 ? '#ffb347' : '#ff5040';
  ctx.fillRect(cx - w / 2, cy + r + 4, w * frac, 9);
  ctx.font = 'bold 10.5px Verdana, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.fillText(`${unit.hp}/${unit.maxHp}`, cx, cy + r + 9);
}

/** Draw the whole board for one frame. `state` is the game state from main.js. */
export function drawBoard(ctx, state, time) {
  ctx.clearRect(0, 0, COLS * TILE, ROWS * TILE);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTerrainTile(ctx, state.map.rows[y][x], x, y, time);
  }
  drawOverlays(ctx, state, time);
  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, unit, state, time);
  // projectiles
  for (const p of state.projectiles) {
    const t = Math.min(1, p.t);
    const x = (p.fromX + (p.toX - p.fromX) * t) * TILE + TILE / 2;
    const y = (p.fromY + (p.toY - p.fromY) * t - Math.sin(t * Math.PI) * 0.55) * TILE + TILE / 2;
    ctx.font = '22px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(p.icon, x, y);
  }
  // floating combat text: damage, MISS, CRIT, heals — feedback at the point of impact
  for (const f of state.floaters) {
    const alpha = Math.max(0, 1 - f.t / 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `bold ${f.big ? 30 : 22}px Verdana, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,8,20,.9)';
    const x = f.x * TILE + TILE / 2, y = f.y * TILE + 18 - f.t * 34;
    ctx.strokeText(f.text, x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, x, y);
    ctx.restore();
  }
}
