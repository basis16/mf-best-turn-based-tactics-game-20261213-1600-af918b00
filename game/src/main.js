// Lanternfall Wardens — game state machine and input.
// Flow per unit turn (fastest first): move (blue tiles) -> attack / ability / end turn,
// with a combat preview before any strike resolves. Enemy turns are planned by ai.js
// and resolved through exactly the same combat code as the player's.

import { MISSIONS, CLASSES, KEEPER_NAMES, COLS, ROWS } from './data.js';
import {
  makeUnit, reachableTiles, strikeTiles, inWeaponRange, combatForecast, counterForecast,
  turnOrder, applyDamage, healUnit, startOfTurn, unitAt, manhattan, key,
} from './board.js';
import { planEnemyTurn } from './ai.js';
import { draw, panelButtons, tileCenter, BOARD_X, BOARD_Y, TILE, VIEW_W, VIEW_H } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const sceneName = params.get('scene');

const state = {
  time: 0,
  missionIndex: 0,
  mission: MISSIONS[0],
  units: [],
  queue: [],
  queueIndex: 0,
  round: 1,
  activeId: null,
  phase: 'title', // title | intro | move | action | target | anim | enemy | won | lost | campaign
  mode: 'attack', // attack | ability (while targeting)
  reachable: null,
  strikeTiles: [],
  targetableIds: new Set(),
  splashTiles: [],
  preview: null,
  armedTargetId: null,
  hover: null,
  hoverUnit: null,
  cursor: { col: 1, row: 3 },
  keyboardActive: false,
  movedThisTurn: false,
  turnOrigin: null,
  hint: '',
  log: [],
  floaters: [],
  particles: [],
  projectiles: [],
  unitPositions: new Map(),
  flashUntil: new Map(),
  shakeUntil: 0,
  helpOpen: false,
  muted: false,
  stats: { kills: 0, losses: 0, damageDealt: 0 },
  inspectIndex: 0,
};
window.__lanternfall = state; // handy for debugging and screenshot staging

const activeUnit = () => state.units.find((u) => u.id === state.activeId) ?? null;
const alive = (team) => state.units.filter((u) => u.alive && u.team === team);

function log(line) {
  state.log.push(line);
  if (state.log.length > 30) state.log.shift();
  if (statusEl) statusEl.textContent = line;
}

function floater(unit, text, colour, size = 21) {
  const c = tileCenter(unit.col, unit.row);
  state.floaters.push({ x: c.x, y: c.y - 52, text, colour, size, start: state.time });
}

function burst(unit, colour, count = 14) {
  const c = tileCenter(unit.col, unit.row);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    state.particles.push({
      x: c.x, y: c.y - 6,
      vx: Math.cos(angle) * (0.4 + Math.random()),
      vy: Math.sin(angle) * (0.4 + Math.random()) - 0.5,
      radius: 2.5 + Math.random() * 3,
      colour, start: state.time, life: 620,
    });
  }
}

function syncPositions() {
  for (const unit of state.units) {
    if (!state.anim || state.anim.unitId !== unit.id) {
      state.unitPositions.set(unit.id, tileCenter(unit.col, unit.row));
    }
  }
}

// ---------------------------------------------------------------- mission setup
function setupMission(index, phase) {
  state.missionIndex = index;
  state.mission = MISSIONS[index];
  state.units = [];
  for (const [classId, col, row] of state.mission.players) {
    state.units.push(makeUnit(classId, col, row, KEEPER_NAMES[classId]));
  }
  const enemyCounts = {};
  for (const [classId, col, row] of state.mission.enemies) {
    enemyCounts[classId] = (enemyCounts[classId] ?? 0) + 1;
    const suffix = state.mission.enemies.filter(([c]) => c === classId).length > 1 ? ` ${enemyCounts[classId]}` : '';
    state.units.push(makeUnit(classId, col, row, CLASSES[classId].name + suffix));
  }
  state.round = 1;
  state.queue = turnOrder(state.units).map((u) => u.id);
  state.queueIndex = 0;
  state.activeId = state.queue[0];
  state.phase = phase;
  state.preview = null;
  state.reachable = null;
  state.strikeTiles = [];
  state.targetableIds = new Set();
  state.splashTiles = [];
  state.floaters = [];
  state.particles = [];
  state.projectiles = [];
  state.log = [`${state.mission.title} — ${state.mission.objective}`];
  state.hint = '';
  syncPositions();
}

function beginBattle() {
  state.queue = turnOrder(state.units).map((u) => u.id);
  state.queueIndex = -1;
  log('The lanterns flare. Fastest first — good luck, keeper!');
  advanceTurn();
}

// ---------------------------------------------------------------- turn flow
function checkBattleEnd() {
  if (['won', 'lost', 'campaign'].includes(state.phase)) return true;
  if (alive('enemy').length === 0) {
    const final = state.missionIndex === MISSIONS.length - 1;
    state.phase = final ? 'campaign' : 'won';
    log(final ? 'The Tempest Herald is gone. The sky is relit!' : 'Mission complete!');
    sfx.victory();
    return true;
  }
  if (alive('player').length === 0) {
    state.phase = 'lost';
    log('All keepers have fallen…');
    sfx.defeat();
    return true;
  }
  return false;
}

function advanceTurn() {
  if (checkBattleEnd()) return;
  // Find the next living unit that has not acted this round.
  for (;;) {
    state.queueIndex += 1;
    if (state.queueIndex >= state.queue.length) {
      state.round += 1;
      for (const unit of state.units) unit.acted = false;
      state.queue = turnOrder(state.units).map((u) => u.id);
      state.queueIndex = 0;
      log(`— Round ${state.round} —`);
      if (!state.queue.length) { checkBattleEnd(); return; }
    }
    const unit = state.units.find((u) => u.id === state.queue[state.queueIndex]);
    if (unit && unit.alive && !unit.acted) {
      startUnitTurn(unit);
      return;
    }
  }
}

function startUnitTurn(unit) {
  state.activeId = unit.id;
  state.preview = null;
  state.armedTargetId = null;
  state.movedThisTurn = false;
  state.turnOrigin = { col: unit.col, row: unit.row };
  state.cursor = { col: unit.col, row: unit.row };
  syncPositions();

  for (const event of startOfTurn(state.mission, unit)) {
    log(event.text + (event.kind === 'heal' ? ` (+${event.amount} HP)` : ''));
    floater(unit, event.kind === 'heal' ? `+${event.amount}` : `-${event.amount}`,
      event.kind === 'heal' ? '#a8e6b0' : '#ffb37d', 19);
    if (event.died) handleDeath(unit);
  }
  if (!unit.alive) { setTimeout(advanceTurn, 500); return; }
  if (checkBattleEnd()) return;

  if (unit.stunned) {
    unit.stunned = false;
    unit.acted = true;
    log(`${unit.name} is stunned and loses the turn!`);
    floater(unit, 'STUNNED', '#ffe66e', 19);
    sfx.stun();
    state.phase = 'anim';
    setTimeout(advanceTurn, 750);
    return;
  }

  if (unit.team === 'enemy') {
    state.phase = 'enemy';
    state.reachable = null;
    state.strikeTiles = strikeTiles(state.mission, unit);
    state.hint = `${unit.name} is plotting…`;
    setTimeout(() => runEnemyTurn(unit), 480);
  } else {
    state.phase = 'move';
    state.reachable = reachableTiles(state.mission, state.units, unit);
    state.strikeTiles = strikeTiles(state.mission, unit);
    state.hint = `${unit.name}: click a blue tile to move (red corners = weapon range).`;
    sfx.turn();
  }
}

function endUnitTurn(unit) {
  unit.acted = true;
  state.preview = null;
  state.targetableIds = new Set();
  state.splashTiles = [];
  state.reachable = null;
  state.strikeTiles = [];
  state.phase = 'anim';
  setTimeout(advanceTurn, 380);
}

function handleDeath(unit) {
  burst(unit, unit.team === 'player' ? '#ffd98c' : '#c9a7eb', 22);
  log(unit.team === 'player' ? `${unit.name} has fallen!` : `${unit.name} dissolves into rain.`);
  if (unit.team === 'enemy') state.stats.kills += 1; else state.stats.losses += 1;
  sfx.death();
}

// ---------------------------------------------------------------- animation helpers
function animateMove(unit, path, done) {
  if (!path || path.length <= 1) { done(); return; }
  sfx.move();
  const segments = path.slice(1).map((p) => tileCenter(p.col, p.row));
  state.anim = { unitId: unit.id, from: tileCenter(unit.col, unit.row), segments, index: 0, start: state.time, perSegment: 150 };
  state.phase = state.phase === 'enemy' ? 'enemy' : 'anim';
  const tick = () => {
    if (!state.anim || state.anim.unitId !== unit.id) return;
    if (state.anim.index >= segments.length) {
      unit.col = path[path.length - 1].col;
      unit.row = path[path.length - 1].row;
      state.anim = null;
      syncPositions();
      done();
      return;
    }
    setTimeout(tick, 40);
  };
  setTimeout(tick, 40);
}

function updateAnimation() {
  const anim = state.anim;
  if (!anim) return;
  const elapsed = state.time - anim.start;
  const index = Math.floor(elapsed / anim.perSegment);
  if (index >= anim.segments.length) {
    anim.index = anim.segments.length;
    const last = anim.segments[anim.segments.length - 1];
    state.unitPositions.set(anim.unitId, last);
    return;
  }
  anim.index = index;
  const from = index === 0 ? anim.from : anim.segments[index - 1];
  const to = anim.segments[index];
  const t = (elapsed - index * anim.perSegment) / anim.perSegment;
  const ease = t * t * (3 - 2 * t);
  state.unitPositions.set(anim.unitId, {
    x: from.x + (to.x - from.x) * ease,
    y: from.y + (to.y - from.y) * ease - Math.sin(ease * Math.PI) * 5,
  });
}

// ---------------------------------------------------------------- combat
function missReason(forecast) {
  const cover = forecast.reasons.find((r) => r.includes('cover'));
  if (cover) return 'MISS — pine cover!';
  if (forecast.reasons.some((r) => r.includes('above'))) return 'MISS — target above!';
  if (forecast.reasons.some((r) => r.includes('long shot'))) return 'MISS — long shot!';
  return 'MISS — dodged!';
}

// Resolve one strike. opts: {pierce, abilityId, noCounter, onDone}
function resolveStrike(attacker, defender, opts = {}) {
  const forecast = combatForecast(state.mission, attacker, defender, { pierce: !!opts.pierce });
  const dist = manhattan(attacker, defender);
  const from = tileCenter(attacker.col, attacker.row);
  const to = tileCenter(defender.col, defender.row);
  sfx.swing();
  if (dist > 1) {
    state.projectiles.push({
      from: { x: from.x, y: from.y - 14 }, to: { x: to.x, y: to.y - 12 },
      start: state.time, duration: 300, arc: 42,
      colour: CLASSES[attacker.classId].colour, radius: opts.abilityId === 'flask' ? 7 : 4.5,
    });
  }
  setTimeout(() => {
    state.projectiles = state.projectiles.filter((p) => state.time - p.start < p.duration);
    const roll = Math.random() * 100;
    if (roll >= forecast.hit) {
      floater(defender, missReason(forecast), '#d8cdea', 18);
      log(`${attacker.name} attacks ${defender.name} — ${missReason(forecast).replace('MISS — ', 'missed: ')}`);
      sfx.miss();
      finishStrike(attacker, defender, opts, false);
      return;
    }
    const crit = Math.random() * 100 < forecast.critChance;
    const amount = crit ? forecast.critDamage : forecast.damage;
    const result = applyDamage(defender, amount);
    state.flashUntil.set(defender.id, state.time + 180);
    if (attacker.team === 'player') state.stats.damageDealt += result.dealt;
    floater(defender, crit ? `CRIT ${amount}!` : `-${amount}`, crit ? '#ffe66e' : '#ffffff', crit ? 26 : 22);
    if (result.absorbed) floater(defender, `shield absorbed ${result.absorbed}`, '#8ad8f2', 15);
    burst(defender, crit ? '#ffe66e' : '#ff9db4', crit ? 20 : 12);
    if (crit || result.died) state.shakeUntil = state.time + 260;
    log(`${attacker.name} hits ${defender.name} for ${amount}${crit ? ' (critical!)' : ''}. ${defender.name} HP ${defender.hp}/${defender.maxHp}.`);
    if (crit) sfx.crit(); else sfx.hit();

    if (opts.abilityId === 'jolt' && defender.alive) {
      defender.stunned = true;
      floater(defender, 'STUNNED', '#ffe66e', 19);
      log(`${defender.name} is stunned!`);
      sfx.stun();
    }
    if (opts.abilityId === 'flask') {
      // Splash: neighbouring foes take half and everyone splashed burns.
      for (const other of state.units) {
        if (!other.alive || other.team === attacker.team) continue;
        if (manhattan(other, defender) > 1) continue;
        if (other.id !== defender.id) {
          const splash = Math.ceil(forecast.damage / 2);
          const r = applyDamage(other, splash);
          floater(other, `-${splash}`, '#ffb37d', 19);
          burst(other, '#ff9a4d', 10);
          log(`Splash burns ${other.name} for ${splash}.`);
          if (r.died) handleDeath(other);
        }
        if (other.alive) other.burnTurns = Math.max(other.burnTurns, 2);
      }
      sfx.burn();
    }
    if (result.died) handleDeath(defender);
    finishStrike(attacker, defender, opts, true);
  }, dist > 1 ? 320 : 190);
}

function finishStrike(attacker, defender, opts, hitLanded) {
  void hitLanded;
  if (checkBattleEnd()) return;
  const counter = !opts.noCounter && defender.alive && attacker.alive
    ? counterForecast(state.mission, attacker, defender) : null;
  if (counter) {
    setTimeout(() => {
      log(`${defender.name} counterattacks!`);
      resolveCounter(defender, attacker, () => endUnitTurn(attacker));
    }, 520);
  } else {
    setTimeout(() => endUnitTurn(attacker), 420);
  }
}

function resolveCounter(defender, attacker, done) {
  const forecast = combatForecast(state.mission, defender, attacker, { counter: true });
  const dist = manhattan(defender, attacker);
  if (dist > 1) {
    const from = tileCenter(defender.col, defender.row);
    const to = tileCenter(attacker.col, attacker.row);
    state.projectiles.push({
      from: { x: from.x, y: from.y - 14 }, to: { x: to.x, y: to.y - 12 },
      start: state.time, duration: 280, arc: 36,
      colour: CLASSES[defender.classId].colour, radius: 4.5,
    });
  }
  sfx.swing();
  setTimeout(() => {
    if (Math.random() * 100 >= forecast.hit) {
      floater(attacker, missReason(forecast), '#d8cdea', 17);
      log(`${defender.name}'s counter misses.`);
      sfx.miss();
    } else {
      const result = applyDamage(attacker, forecast.damage);
      state.flashUntil.set(attacker.id, state.time + 180);
      floater(attacker, `-${forecast.damage}`, '#ff9db4', 21);
      burst(attacker, '#ff9db4', 10);
      log(`Counter hits ${attacker.name} for ${forecast.damage}. HP ${attacker.hp}/${attacker.maxHp}.`);
      sfx.hit();
      if (result.died) handleDeath(attacker);
    }
    if (!checkBattleEnd()) done();
  }, dist > 1 ? 300 : 180);
}

// ---------------------------------------------------------------- abilities & targeting
function abilityTargets(unit) {
  const ability = CLASSES[unit.classId].ability;
  if (!ability) return [];
  if (ability.id === 'mend') {
    return alive('player').filter((u) => manhattan(unit, u) <= 2);
  }
  if (ability.id === 'aegis') return [unit];
  return alive('enemy').filter((u) => inWeaponRange(state.mission, unit, u));
}

function enterTargeting(mode) {
  const unit = activeUnit();
  if (!unit) return;
  state.mode = mode;
  const targets = mode === 'attack'
    ? alive('enemy').filter((u) => inWeaponRange(state.mission, unit, u))
    : abilityTargets(unit);
  if (!targets.length) {
    state.hint = mode === 'attack'
      ? 'No sprite in weapon range — move closer or end turn.'
      : 'No valid ability target in range.';
    log(state.hint);
    state.phase = 'action';
    return;
  }
  if (mode === 'ability' && CLASSES[unit.classId].ability.id === 'aegis') {
    castAegis(unit);
    return;
  }
  state.phase = 'target';
  state.targetableIds = new Set(targets.map((u) => u.id));
  state.strikeTiles = strikeTiles(state.mission, unit);
  state.armedTargetId = null;
  state.preview = null;
  state.hint = mode === 'attack'
    ? 'Click a sprite to preview, click again to strike.'
    : `${CLASSES[unit.classId].ability.name}: click a target to preview, click again to use.`;
}

function castAegis(unit) {
  unit.cooldown = CLASSES[unit.classId].ability.cooldown;
  const allies = alive('player').filter((u) => manhattan(unit, u) <= 1);
  for (const ally of allies) {
    ally.shield = Math.min(12, ally.shield + 8);
    floater(ally, '+8 SHIELD', '#8ad8f2', 18);
    burst(ally, '#8ad8f2', 10);
  }
  log(`${unit.name}'s Aegis Lantern shields ${allies.map((a) => a.name).join(', ')}.`);
  sfx.shield();
  state.phase = 'anim';
  setTimeout(() => endUnitTurn(unit), 650);
}

function castMend(unit, target) {
  unit.cooldown = CLASSES[unit.classId].ability.cooldown;
  const from = tileCenter(unit.col, unit.row);
  const to = tileCenter(target.col, target.row);
  state.projectiles.push({
    from: { x: from.x, y: from.y - 18 }, to: { x: to.x, y: to.y - 14 },
    start: state.time, duration: 340, arc: 52, colour: '#8ad8f2', radius: 6,
  });
  setTimeout(() => {
    const healed = healUnit(target, 12);
    target.burnTurns = 0;
    target.stunned = false;
    floater(target, `+${healed} HP`, '#a8e6b0', 22);
    burst(target, '#a8e6b0', 14);
    log(`${unit.name}'s Mending Tide heals ${target.name} for ${healed} and cleanses status.`);
    sfx.heal();
    setTimeout(() => endUnitTurn(unit), 500);
  }, 360);
}

function buildPreview(attacker, defender) {
  const ability = state.mode === 'ability' ? CLASSES[attacker.classId].ability : null;
  if (ability?.id === 'mend') {
    return {
      attacker, defender, abilityName: ability.name,
      forecast: { hit: 100, damage: 0, critChance: 0, critDamage: 0, reasons: ['healing always lands'] },
      counter: null, note: `heal 12 HP, cleanse burn/stun`,
    };
  }
  const pierce = ability?.id === 'pierce';
  const forecast = combatForecast(state.mission, attacker, defender, { pierce });
  const counter = ability?.id === 'flask' ? null : counterForecast(state.mission, attacker, defender);
  let note = null;
  if (ability?.id === 'flask') note = 'splash: neighbours take half, all burn 2 turns';
  if (ability?.id === 'jolt') note = 'on hit: stun (skips next turn)';
  if (ability?.id === 'pierce') note = 'ignores cover and defence';
  return { attacker, defender, forecast, counter, abilityName: ability?.name ?? null, note };
}

function confirmTarget(target) {
  const unit = activeUnit();
  if (!unit || !state.targetableIds.has(target.id)) return;
  if (state.armedTargetId !== target.id) {
    state.armedTargetId = target.id;
    state.preview = buildPreview(unit, target);
    updateSplash(target);
    sfx.select();
    return;
  }
  // Second click: commit.
  const ability = state.mode === 'ability' ? CLASSES[unit.classId].ability : null;
  state.preview = null;
  state.targetableIds = new Set();
  state.splashTiles = [];
  state.phase = 'anim';
  if (ability?.id === 'mend') { castMend(unit, target); return; }
  if (ability) unit.cooldown = ability.cooldown;
  resolveStrike(unit, target, {
    pierce: ability?.id === 'pierce',
    abilityId: ability?.id ?? null,
    noCounter: ability?.id === 'flask',
  });
}

function updateSplash(target) {
  const unit = activeUnit();
  const ability = state.mode === 'ability' && unit ? CLASSES[unit.classId].ability : null;
  if (ability?.id === 'flask' && target) {
    state.splashTiles = [{ col: target.col, row: target.row },
      ...[[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dc, dr]) => ({ col: target.col + dc, row: target.row + dr }))
        .filter((t) => t.col >= 0 && t.col < COLS && t.row >= 0 && t.row < ROWS)];
  } else {
    state.splashTiles = [];
  }
}

// ---------------------------------------------------------------- enemy turn
function runEnemyTurn(unit) {
  if (!unit.alive || checkBattleEnd()) return;
  const plan = planEnemyTurn(state.mission, state.units, unit);
  const afterMove = () => {
    syncPositions();
    if (plan.target && plan.target.alive && inWeaponRange(state.mission, unit, plan.target)) {
      const ability = plan.ability ? CLASSES[unit.classId].ability : null;
      if (ability) unit.cooldown = ability.cooldown;
      log(`${unit.name} ${ability ? `uses ${ability.name} on` : 'attacks'} ${plan.target.name}!`);
      state.phase = 'anim';
      resolveStrike(unit, plan.target, {
        abilityId: ability?.id ?? null,
        noCounter: ability?.id === 'flask',
      });
    } else {
      log(`${unit.name} prowls closer.`);
      endUnitTurn(unit);
    }
  };
  if (plan.path && plan.path.length > 1) {
    animateMove(unit, plan.path, () => setTimeout(afterMove, 220));
  } else {
    setTimeout(afterMove, 260);
  }
}

// ---------------------------------------------------------------- player actions
function playerMoveTo(node) {
  const unit = activeUnit();
  if (!unit) return;
  state.reachable = null;
  animateMove(unit, node.path, () => {
    state.movedThisTurn = node.path.length > 1;
    state.strikeTiles = strikeTiles(state.mission, unit);
    const targets = alive('enemy').filter((u) => inWeaponRange(state.mission, unit, u));
    if (targets.length) {
      enterTargeting('attack');
    } else {
      state.phase = 'action';
      state.hint = `${unit.name}: no sprite in range. Use an ability or end turn (Space).`;
    }
  });
}

function undoMove() {
  const unit = activeUnit();
  if (!unit || !state.movedThisTurn || !state.turnOrigin) return;
  unit.col = state.turnOrigin.col;
  unit.row = state.turnOrigin.row;
  state.movedThisTurn = false;
  state.preview = null;
  state.targetableIds = new Set();
  state.splashTiles = [];
  state.phase = 'move';
  state.reachable = reachableTiles(state.mission, state.units, unit);
  state.strikeTiles = strikeTiles(state.mission, unit);
  state.hint = `${unit.name}: move undone. Click a blue tile.`;
  syncPositions();
  sfx.select();
}

function pressButton(id) {
  const unit = activeUnit();
  if (id === 'help') { state.helpOpen = !state.helpOpen; return; }
  if (id === 'sound') {
    state.muted = !isMuted();
    setMuted(state.muted);
    return;
  }
  if (!unit || unit.team !== 'player') return;
  if (id === 'attack' && ['action', 'target'].includes(state.phase)) enterTargeting('attack');
  else if (id === 'ability' && ['action', 'target'].includes(state.phase) && unit.cooldown === 0) enterTargeting('ability');
  else if (id === 'wait' && ['move', 'action', 'target'].includes(state.phase)) {
    log(`${unit.name} holds position.`);
    endUnitTurn(unit);
  } else if (id === 'undo') undoMove();
}

function advanceOverlay() {
  if (state.phase === 'title') {
    setupMission(0, 'intro');
  } else if (state.phase === 'intro') {
    beginBattle();
  } else if (state.phase === 'won') {
    setupMission(state.missionIndex + 1, 'intro');
  } else if (state.phase === 'lost') {
    setupMission(state.missionIndex, 'intro');
  } else if (state.phase === 'campaign') {
    state.stats = { kills: 0, losses: 0, damageDealt: 0 };
    setupMission(0, 'title');
  }
}

// ---------------------------------------------------------------- input
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW_W / rect.width),
    y: (event.clientY - rect.top) * (VIEW_H / rect.height),
  };
}

function tileAtPoint(point) {
  const col = Math.floor((point.x - BOARD_X) / TILE);
  const row = Math.floor((point.y - BOARD_Y) / TILE);
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
  return { col, row };
}

canvas.addEventListener('mousemove', (event) => {
  const point = canvasPoint(event);
  const tile = tileAtPoint(point);
  state.hover = tile;
  state.hoverUnit = tile ? unitAt(state.units, tile.col, tile.row) : null;
  if (state.phase === 'target' && state.hoverUnit && state.targetableIds.has(state.hoverUnit.id)) {
    state.preview = buildPreview(activeUnit(), state.hoverUnit);
    updateSplash(state.hoverUnit);
  } else if (state.phase === 'target' && state.armedTargetId == null) {
    state.preview = null;
    state.splashTiles = [];
  }
});

canvas.addEventListener('click', (event) => {
  const point = canvasPoint(event);
  if (state.helpOpen) { state.helpOpen = false; return; }
  if (['title', 'intro', 'won', 'lost', 'campaign'].includes(state.phase)) { advanceOverlay(); return; }
  for (const button of panelButtons(state)) {
    if (button.enabled && point.x >= button.x && point.x <= button.x + button.w
      && point.y >= button.y && point.y <= button.y + button.h) {
      pressButton(button.id);
      return;
    }
  }
  const tile = tileAtPoint(point);
  if (!tile) return;
  state.cursor = tile;
  const clicked = unitAt(state.units, tile.col, tile.row);
  const unit = activeUnit();
  if (!unit || unit.team !== 'player') return;
  if (state.phase === 'move') {
    if (clicked && clicked.team === 'enemy' && inWeaponRange(state.mission, unit, clicked)) {
      // Attack without moving: stay, then target.
      state.movedThisTurn = false;
      enterTargeting('attack');
      confirmTarget(clicked);
      return;
    }
    const node = state.reachable?.get(key(tile.col, tile.row));
    if (node) playerMoveTo(node);
  } else if (state.phase === 'action') {
    if (clicked && clicked.team === 'enemy' && inWeaponRange(state.mission, unit, clicked)) {
      enterTargeting('attack');
      confirmTarget(clicked);
    }
  } else if (state.phase === 'target') {
    if (clicked && state.targetableIds.has(clicked.id)) confirmTarget(clicked);
  }
});

canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  if (state.phase === 'target') {
    state.phase = 'action';
    state.preview = null;
    state.armedTargetId = null;
    state.targetableIds = new Set();
    state.splashTiles = [];
  }
});

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'h') { state.helpOpen = !state.helpOpen; return; }
  if (state.helpOpen && (k === 'escape' || k === 'enter')) { state.helpOpen = false; return; }
  if (k === 'm') { pressButton('sound'); return; }
  if (['title', 'intro', 'won', 'lost', 'campaign'].includes(state.phase)) {
    if (k === 'enter' || k === ' ') { event.preventDefault(); advanceOverlay(); }
    return;
  }
  if (k === 'r') { setupMission(state.missionIndex, 'intro'); return; }
  const unit = activeUnit();
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    event.preventDefault();
    state.keyboardActive = true;
    const [dc, dr] = moves[k];
    state.cursor = {
      col: Math.max(0, Math.min(COLS - 1, state.cursor.col + dc)),
      row: Math.max(0, Math.min(ROWS - 1, state.cursor.row + dr)),
    };
    state.hover = state.cursor;
    state.hoverUnit = unitAt(state.units, state.cursor.col, state.cursor.row);
    if (state.phase === 'target' && state.hoverUnit && state.targetableIds.has(state.hoverUnit.id)) {
      state.preview = buildPreview(unit, state.hoverUnit);
      updateSplash(state.hoverUnit);
    }
    return;
  }
  if (!unit || unit.team !== 'player') return;
  if (k === 'tab') {
    event.preventDefault();
    const keepers = alive('player');
    state.inspectIndex = (state.inspectIndex + 1) % keepers.length;
    const keeper = keepers[state.inspectIndex];
    state.cursor = { col: keeper.col, row: keeper.row };
    state.hover = state.cursor;
    state.hoverUnit = keeper;
    state.keyboardActive = true;
  } else if (k === ' ') {
    event.preventDefault();
    pressButton('wait');
  } else if (k === 'escape') {
    if (state.phase === 'target') {
      state.phase = 'action';
      state.preview = null;
      state.armedTargetId = null;
      state.targetableIds = new Set();
      state.splashTiles = [];
    } else if (state.phase === 'action' && state.movedThisTurn) undoMove();
  } else if (k === 'enter') {
    event.preventDefault();
    const tile = state.cursor;
    const clicked = unitAt(state.units, tile.col, tile.row);
    if (state.phase === 'move') {
      if (clicked && clicked.team === 'enemy' && inWeaponRange(state.mission, unit, clicked)) {
        enterTargeting('attack');
        confirmTarget(clicked);
      } else {
        const node = state.reachable?.get(key(tile.col, tile.row));
        if (node) playerMoveTo(node);
      }
    } else if (state.phase === 'action') {
      if (clicked && clicked.team === 'enemy' && inWeaponRange(state.mission, unit, clicked)) {
        enterTargeting('attack');
        confirmTarget(clicked);
      }
    } else if (state.phase === 'target' && clicked && state.targetableIds.has(clicked.id)) {
      confirmTarget(clicked);
    }
  } else if (k === '1') pressButton('attack');
  else if (k === '2') pressButton('ability');
});

// ---------------------------------------------------------------- screenshot scenes
// ?scene=cover|preview|ability|victory stages a real mid-battle state (same code,
// same renderer) so screenshots show the game itself at distinct moments.
function place(classId, col, row, hp = null, extra = {}) {
  const unit = state.units.find((u) => u.classId === classId && u.alive && !u._placed);
  if (!unit) return null;
  unit._placed = true;
  unit.col = col;
  unit.row = row;
  if (hp != null) unit.hp = hp;
  Object.assign(unit, extra);
  return unit;
}

function stageScene(name) {
  if (name === 'cover') {
    setupMission(0, 'move');
    state.round = 2;
    const scout = place('scout', 5, 4, 18);
    const wispLess = place('imp', 7, 3, 11);
    place('warden', 4, 4, 24, { shield: 8, acted: true });
    const archer = place('archer', 3, 2, 20);
    place('alchemist', 3, 5, 15, { acted: true });
    place('mender', 2, 4, 21);
    place('imp', 8, 5, 16);
    place('spitter', 9, 2, 15);
    place('husk', 8, 4, 27, { burnTurns: 1 });
    place('imp', 6, 6, 9);
    void scout; void wispLess;
    state.queue = turnOrder(state.units).map((u) => u.id);
    state.activeId = archer.id;
    state.phase = 'move';
    state.reachable = reachableTiles(state.mission, state.units, archer);
    state.strikeTiles = strikeTiles(state.mission, archer);
    state.hover = { col: 5, row: 1 };
    state.cursor = { col: 3, row: 2 };
    state.hint = 'Sylvi: click a blue tile to move (red corners = weapon range).';
    state.log = [
      'Bram’s Aegis Lantern shields Bram, Tik.',
      'Pell hits Bramble Husk for 4. Bramble Husk HP 27/34.',
      '— Round 2 — Sylvi to move. The perch at top extends her bow!',
    ];
  } else if (name === 'preview') {
    setupMission(0, 'target');
    state.round = 3;
    const warden = place('warden', 6, 4, 22, { shield: 8 });
    const husk = place('husk', 7, 4, 19, { burnTurns: 2 });
    place('archer', 4, 2, 14, { acted: true });
    place('alchemist', 4, 5, 19);
    place('mender', 3, 4, 17);
    place('scout', 5, 6, 12, { acted: true });
    place('imp', 8, 2, 8);
    place('spitter', 9, 3, 15);
    place('imp', 9, 6, 16);
    place('imp', 7, 1, 11, { stunned: true });
    state.queue = turnOrder(state.units).map((u) => u.id);
    state.activeId = warden.id;
    state.mode = 'attack';
    state.phase = 'target';
    state.movedThisTurn = true;
    state.targetableIds = new Set([husk.id]);
    state.strikeTiles = strikeTiles(state.mission, warden);
    state.preview = buildPreview(warden, husk);
    state.armedTargetId = husk.id;
    state.hover = { col: 7, row: 4 };
    state.log = [
      'Pell’s Cinder Flask sets Bramble Husk burning!',
      'Tik stuns Storm Imp 2 with Spring Jolt.',
      'Bram sizes up the Husk — check the counterattack before striking.',
    ];
  } else if (name === 'ability') {
    setupMission(1, 'target');
    state.round = 2;
    const alchemist = place('alchemist', 5, 4, 16);
    const imp = place('imp', 6, 4, 13);
    place('warden', 4, 3, 26, { acted: true });
    place('archer', 3, 2, 20);
    place('mender', 3, 5, 21, { acted: true });
    place('scout', 5, 6, 19);
    place('husk', 7, 4, 30);
    place('imp', 6, 3, 16);
    place('spitter', 9, 4, 15);
    place('wisp', 8, 1, 14);
    place('spitter', 7, 0, 12);
    state.queue = turnOrder(state.units).map((u) => u.id);
    state.activeId = alchemist.id;
    state.mode = 'ability';
    state.phase = 'target';
    state.movedThisTurn = true;
    state.targetableIds = new Set(state.units.filter((u) => u.alive && u.team === 'enemy' && inWeaponRange(state.mission, alchemist, u)).map((u) => u.id));
    state.strikeTiles = strikeTiles(state.mission, alchemist);
    state.preview = buildPreview(alchemist, imp);
    state.armedTargetId = imp.id;
    state.hover = { col: 6, row: 4 };
    updateSplash(imp);
    state.log = [
      'Maris heals Bram for 12 and cleanses status.',
      'Volt Wisp crackles over the rift garden…',
      'Pell shakes a Cinder Flask — three sprites in the splash!',
    ];
  } else if (name === 'victory') {
    setupMission(2, 'campaign');
    state.round = 6;
    place('warden', 1, 6, 18, { shield: 4 });
    place('archer', 2, 1, 12);
    place('alchemist', 9, 6, 9);
    place('mender', 1, 3, 15);
    place('scout', 10, 1, 16);
    for (const enemy of alive('enemy')) { enemy.alive = false; enemy.hp = 0; enemy.acted = true; }
    state.stats = { kills: 18, losses: 2, damageDealt: 214 };
    state.queue = turnOrder(state.units).map((u) => u.id);
    state.activeId = state.units[0].id;
    state.phase = 'campaign';
    state.log = [
      'Sylvi’s Piercing Gust finds the Herald’s heart!',
      'The Tempest Herald dissolves into harmless rain.',
      'Every lantern on the island burns bright again.',
    ];
  }
  syncPositions();
}

// ---------------------------------------------------------------- boot + loop
function resize() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(VIEW_W * scale * dpr);
  canvas.height = Math.round(VIEW_H * scale * dpr);
  canvas.style.width = `${Math.round(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.round(VIEW_H * scale)}px`;
}
window.addEventListener('resize', resize);
resize();

if (sceneName) {
  stageScene(sceneName);
} else {
  setupMission(0, 'title');
}

function frame(now) {
  state.time = sceneName ? 5200 : now;
  updateAnimation();
  state.floaters = state.floaters.filter((f) => state.time - f.start < 1300);
  state.particles = state.particles.filter((p) => state.time - p.start < p.life);
  state.projectiles = state.projectiles.filter((p) => state.time - p.start < p.duration + 60);
  const scaleX = canvas.width / VIEW_W;
  const scaleY = canvas.height / VIEW_H;
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  draw(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
