// Lanternfall Wardens — pure board rules: movement, ranges, combat maths, turn order.
// No DOM, no rendering: this module is unit-tested directly under Node (tests/logic.test.mjs).

import { COLS, ROWS, TERRAIN, CLASSES } from './data.js';

export const key = (col, row) => `${col},${row}`;
export const inBounds = (col, row) => col >= 0 && col < COLS && row >= 0 && row < ROWS;
export const manhattan = (a, b) => Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
export const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

export function terrainAt(mission, col, row) {
  return TERRAIN[mission.map[row][col]] ?? TERRAIN['.'];
}

let nextUnitId = 1;
export function makeUnit(classId, col, row, displayName) {
  const cls = CLASSES[classId];
  return {
    id: nextUnitId++, classId, col, row,
    name: displayName ?? cls.name,
    team: cls.team, hp: cls.hp, maxHp: cls.hp,
    shield: 0, burnTurns: 0, stunned: false, cooldown: 0,
    acted: false, alive: true,
  };
}

export function unitAt(units, col, row) {
  return units.find((u) => u.alive && u.col === col && u.row === row) ?? null;
}

// Dijkstra over terrain move costs. Enemies block the path entirely; allies may be
// passed through but not stopped on. Returns a Map key -> {col,row,cost,path:[{col,row}...]}.
export function reachableTiles(mission, units, unit) {
  const budget = CLASSES[unit.classId].move;
  const best = new Map();
  const start = { col: unit.col, row: unit.row, cost: 0, path: [{ col: unit.col, row: unit.row }] };
  best.set(key(unit.col, unit.row), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const current = frontier.shift();
    if (current.cost > (best.get(key(current.col, current.row))?.cost ?? Infinity)) continue;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const col = current.col + dc;
      const row = current.row + dr;
      if (!inBounds(col, row)) continue;
      const terrain = terrainAt(mission, col, row);
      if (!terrain.passable) continue;
      const occupant = unitAt(units, col, row);
      if (occupant && occupant.team !== unit.team) continue; // cannot move through foes
      const cost = current.cost + terrain.moveCost;
      if (cost > budget) continue;
      const existing = best.get(key(col, row));
      if (!existing || cost < existing.cost) {
        const node = { col, row, cost, path: [...current.path, { col, row }] };
        best.set(key(col, row), node);
        frontier.push(node);
      }
    }
  }
  // Stopping on an occupied tile (ally or self handled by caller) is not allowed,
  // except the unit's own starting tile, which means "stay".
  for (const [k, node] of best) {
    const occupant = unitAt(units, node.col, node.row);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

// Weapon reach from a tile: high perch extends ranged (max range >= 2) weapons by one.
export function weaponRange(mission, unit, fromCol = unit.col, fromRow = unit.row) {
  const [min, max] = CLASSES[unit.classId].range;
  const bonus = max >= 2 && terrainAt(mission, fromCol, fromRow).height > 0 ? 1 : 0;
  return [min, max + bonus];
}

export function inWeaponRange(mission, attacker, target, fromCol = attacker.col, fromRow = attacker.row) {
  const [min, max] = weaponRange(mission, attacker, fromCol, fromRow);
  const dist = Math.abs(fromCol - target.col) + Math.abs(fromRow - target.row);
  return dist >= min && dist <= max;
}

// Tiles a unit could strike from where it stands (for the range overlay).
export function strikeTiles(mission, unit, fromCol = unit.col, fromRow = unit.row) {
  const [min, max] = weaponRange(mission, unit, fromCol, fromRow);
  const tiles = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const dist = Math.abs(fromCol - col) + Math.abs(fromRow - row);
      if (dist >= min && dist <= max) tiles.push({ col, row });
    }
  }
  return tiles;
}

// Combat forecast. opts: {pierce} ignores cover+defence; {counter} is a counterattack
// (60% damage). Returns hit %, damage range shown to the player, crit %, and the
// human-readable reasons, so a miss can explain itself ("pine cover", "high perch"...).
export function combatForecast(mission, attacker, defender, opts = {}) {
  const atk = CLASSES[attacker.classId];
  const def = CLASSES[defender.classId];
  const atkTerrain = terrainAt(mission, attacker.col, attacker.row);
  const defTerrain = terrainAt(mission, defender.col, defender.row);
  const reasons = [];
  let hit = 88;
  if (atkTerrain.height > defTerrain.height) { hit += 10; reasons.push('high perch +10'); }
  if (defTerrain.height > atkTerrain.height) { hit -= 10; reasons.push('target above −10'); }
  if (!opts.pierce && defTerrain.cover) { hit -= defTerrain.cover; reasons.push(`${defTerrain.name.toLowerCase()} cover −${defTerrain.cover}`); }
  if (opts.pierce) reasons.push('piercing: ignores cover & defence');
  const dist = manhattan(attacker, defender);
  if (dist >= 3) { hit -= (dist - 2) * 5; reasons.push('long shot'); }
  hit = clamp(hit, 30, 100);
  const defence = opts.pierce ? 0 : def.def + defTerrain.defence;
  let damage = Math.max(1, atk.atk - defence);
  if (opts.counter) damage = Math.max(1, Math.round(damage * 0.6));
  const critChance = 10;
  const critDamage = Math.round(damage * 1.5);
  return { hit, damage, critChance, critDamage, reasons, defence };
}

// Would the defender counterattack if it survives? Only if the attacker stands
// inside the defender's own weapon range.
export function counterForecast(mission, attacker, defender) {
  if (!inWeaponRange(mission, defender, attacker)) return null;
  return combatForecast(mission, defender, attacker, { counter: true });
}

// Initiative: fastest first; ties broken by team (keepers first) then id, so the
// order is stable and readable on the turn-order bar.
export function turnOrder(units) {
  return units
    .filter((u) => u.alive)
    .slice()
    .sort((a, b) =>
      CLASSES[b.classId].speed - CLASSES[a.classId].speed ||
      (a.team === b.team ? a.id - b.id : a.team === 'player' ? -1 : 1));
}

// Apply damage through shield first. Returns {dealt, absorbed, died}.
export function applyDamage(unit, amount) {
  const absorbed = Math.min(unit.shield, amount);
  unit.shield -= absorbed;
  const dealt = amount - absorbed;
  unit.hp -= dealt;
  const died = unit.hp <= 0;
  if (died) { unit.hp = 0; unit.alive = false; }
  return { dealt, absorbed, died };
}

export function healUnit(unit, amount) {
  const healed = Math.min(amount, unit.maxHp - unit.hp);
  unit.hp += healed;
  return healed;
}

// Start-of-turn upkeep: shrine mending, rift bite, burn ticks, cooldowns.
// Returns event strings for the battle log / floating text.
export function startOfTurn(mission, unit) {
  const events = [];
  if (!unit.alive) return events;
  const terrain = terrainAt(mission, unit.col, unit.row);
  if (terrain.name === 'Lantern shrine' && unit.hp < unit.maxHp) {
    events.push({ kind: 'heal', amount: healUnit(unit, 3), text: `Shrine mends ${unit.name}` });
  }
  if (terrain.name === 'Storm rift') {
    const r = applyDamage(unit, 3);
    events.push({ kind: 'rift', amount: 3, died: r.died, text: `Rift bites ${unit.name} for 3` });
  }
  if (unit.alive && unit.burnTurns > 0) {
    unit.burnTurns -= 1;
    const r = applyDamage(unit, 3);
    events.push({ kind: 'burn', amount: 3, died: r.died, text: `${unit.name} burns for 3` });
  }
  if (unit.cooldown > 0) unit.cooldown -= 1;
  return events;
}
