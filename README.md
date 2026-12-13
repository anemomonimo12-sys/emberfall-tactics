# Emberfall Tactics

An original turn-based tactics game for the browser: five heroes, three hand-made
battles, terrain that changes the plan, and an Ash Warlord waiting at the gate.

![Emberfall Tactics at the ford](screenshots/1-cover.jpg)

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Or serve `game/` with any static file server. No build step, no network requests,
no dependencies — plain HTML, CSS and ES modules.

## How it plays

- **Grid & turns** — 12×9 maps. Each hero moves once (blue tiles) and acts once per
  turn; the turn-order chips up top track who is ready, spent or down. Then the enemy
  phase answers, one foe at a time.
- **Five hero classes** — Knight (armour, Bulwark), Archer (range 2–3, Piercing Shot),
  Ember Mage (Ember Nova 3×3 blast), Cleric (Mend heal), Scout (move 6, Slipstream,
  30% crit). Abilities run on cooldowns.
- **Terrain matters** — forest −20% and ruins −30% to be hit, hills +10% to hit and
  −10% to be shot from below, rivers block movement except at bridges, cliffs and
  trees break line of sight. Movement pays terrain costs.
- **Damage forecast** — hover or click a foe in range to see hit %, damage, crit,
  *why* the odds are what they are, and whether it counterattacks, before committing.
- **Enemy AI** — foes score every reachable tile: expected damage, kill bonuses,
  focus on the wounded and the healer, counterattack and exposure penalties, cover.
  Hexers blast clustered heroes; the Warlord cleaves everyone adjacent.
- **Campaign** — Ember Ford → Thornwood Ruins → The Ashen Gate, party resting between
  battles, star rating against par turns. Keyboard: Tab cycles heroes, arrows/WASD
  move the cursor, Enter confirms, E ends the turn, U undoes a move, M mutes.

## Layout

- `game/index.html`, `game/style.css` — page and HUD
- `game/src/config.js` — terrain, classes, maps
- `game/src/rules.js` — movement reach, line of sight, ranges, damage forecast
- `game/src/ai.js` — enemy planning
- `game/src/render.js` — canvas board, overlays, unit tokens, combat floaters
- `game/src/main.js` — state, turn flow, input, HUD
- `game/src/sound.js` — synthesized WebAudio effects (no audio files)
- `game/src/shots.js` — deterministic `?shot=` scenes used for the screenshots
- `main.ts` — make.fun hand-in: copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — 4 screenshots of the game (first is the cover)

MIT licensed — see `LICENSE`.
