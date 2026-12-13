# mf-best-turn-based-tactics-game-20261213-1600-af918b00

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/basis16/mf-best-turn-based-tactics-game-20261213-1600-af918b00/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/basis16/mf-best-turn-based-tactics-game-20261213-1600-af918b00/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Lanternfall Wardens** — a complete, original turn-based tactics game in plain
static files (no build step, no libraries, no network requests, no image or audio
assets: every sprite is drawn with canvas vector shapes and every sound is
synthesised with WebAudio).

Five sky-lantern keepers defend a drifting island from storm sprites across
**three missions**, ending with the Tempest Herald. Units act **fastest-first**
on an 11×8 grid — the turn-order bar at the top always shows who is next.

## How to play

- On a keeper's turn: **move** on the blue tiles (red corner tiles are weapon
  range), then **attack**, use an **ability**, or **end turn**. Undo Move takes
  a move back before you commit.
- Clicking a sprite first opens a **combat preview** — hit chance, damage,
  critical chance, the enemy's counterattack, and *why* (cover, high ground,
  long shot). Click again to strike. Misses explain themselves on the board.
- **Terrain matters:** pinewood gives cover (−20 enemy hit, +1 defence) but is
  slow to cross; high perches grant +10 hit and +1 bow range; lantern shrines
  give +2 defence and mend 3 HP; storm rifts bite for 3 HP; sky-ponds block.
- **Five keeper classes**, each with a cooldown ability: Lantern Warden
  (Aegis shield), Gale Archer (Piercing Gust), Ember Alchemist (Cinder Flask
  splash + burn), Tide Mender (heal + cleanse), Clockwork Scout (stunning
  Spring Jolt). Status effects: burn, stun, shield.
- **Enemy AI** scores every reachable tile by expected damage, finishing blows,
  focus on wounded keepers and healers, splash/stun opportunities, and the
  danger of standing there — then animates its move and strike.
- Keepers heal between missions; win all three to relight the sky.

### Controls

Mouse, or keyboard: **WASD / arrows** move the cursor, **Enter** confirms,
**Esc** cancels (or undoes a move), **Tab** inspects the next keeper,
**Space** ends the turn, **1/2** attack/ability, **H** help, **M** mute,
**R** restart mission.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
# hand-in program (copies game/ + screenshots/ and writes dossier.json):
MAKEFUN_OUTPUT_DIR=out node main.ts
# logic tests (movement, terrain, forecasts, turn order, AI):
node --test tests/logic.test.mjs
```

Any static file server works too — `game/index.html` is the entry point and the
game makes zero network requests. Screenshot staging scenes are built in:
`index.html?scene=cover|preview|ability|victory` renders real mid-battle states.

## Source layout

- `game/src/data.js` — terrain, unit classes, the three missions (pure data)
- `game/src/board.js` — movement/pathfinding, weapon ranges, combat forecasts,
  turn order, status upkeep (pure logic, unit-tested)
- `game/src/ai.js` — enemy tile/target scoring
- `game/src/render.js` — all canvas drawing: board, unit silhouettes, overlays,
  turn-order bar, preview panel
- `game/src/main.js` — state machine, input, animation, combat resolution
- `game/src/audio.js` — procedural WebAudio sound effects
- `tests/logic.test.mjs` — Node test suite for the rules and AI
- `main.ts` — hand-in program; `vendor/makefun-game.ts` — kit library (unchanged)

---

<sub>Entered on [make.fun](https://make.fun/?ref=pdmvjxrd&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
