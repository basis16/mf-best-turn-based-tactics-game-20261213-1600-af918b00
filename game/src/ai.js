// Lanternfall Wardens — enemy AI. Each sprite scores every tile it can reach by the
// expected value of attacking from there (damage, kill bonus, focus on wounded or
// fragile keepers), minus the danger of standing there, plus a pull toward the
// nearest keeper so the fight always closes. Pure logic: returns a plan, main.js
// animates and resolves it with the same combat maths the player sees.

import { CLASSES } from './data.js';
import { reachableTiles, combatForecast, inWeaponRange, terrainAt, manhattan } from './board.js';

function expectedDamage(forecast) {
  return (forecast.hit / 100) * (forecast.damage + (forecast.critChance / 100) * (forecast.critDamage - forecast.damage));
}

// How much return fire a tile invites next round (rough: sum of foes who could
// reach-and-hit it, halved because they may have better things to do).
function dangerAt(mission, units, unit, col, row) {
  let danger = 0;
  for (const foe of units) {
    if (!foe.alive || foe.team === unit.team) continue;
    const reach = CLASSES[foe.classId].move + CLASSES[foe.classId].range[1];
    if (Math.abs(foe.col - col) + Math.abs(foe.row - row) <= reach) {
      danger += Math.max(0, CLASSES[foe.classId].atk - CLASSES[unit.classId].def) * 0.45;
    }
  }
  return danger;
}

export function planEnemyTurn(mission, units, unit) {
  const keepers = units.filter((u) => u.alive && u.team === 'player');
  if (!keepers.length) return { path: null, target: null, ability: false };
  const tiles = reachableTiles(mission, units, unit);
  const abilityReady = CLASSES[unit.classId].ability && unit.cooldown === 0;
  let best = null;

  for (const node of tiles.values()) {
    const ghost = { ...unit, col: node.col, row: node.row };
    const terrain = terrainAt(mission, node.col, node.row);
    let score = -dangerAt(mission, units, unit, node.col, node.row);
    if (terrain.name === 'Storm rift') score -= 6;
    if (terrain.cover) score += 2;
    if (terrain.height) score += 1.5;
    // Pull toward the nearest keeper so sprites engage instead of camping.
    const nearest = Math.min(...keepers.map((k) => Math.abs(k.col - node.col) + Math.abs(k.row - node.row)));
    score -= nearest * 1.6;

    let bestTarget = null;
    let bestTargetScore = 0;
    let useAbility = false;
    for (const keeper of keepers) {
      if (!inWeaponRange(mission, ghost, keeper)) continue;
      const forecast = combatForecast(mission, ghost, keeper);
      let value = expectedDamage(forecast) * 2;
      if (forecast.damage >= keeper.hp + keeper.shield) value += 14; // finishing blow
      value += (1 - keeper.hp / keeper.maxHp) * 5; // focus the wounded
      if (keeper.classId === 'mender') value += 3; // sprites hate healers
      // Abilities: stun a healthy keeper, splash a cluster.
      if (abilityReady && CLASSES[unit.classId].ability.id === 'jolt' && !keeper.stunned && keeper.hp > 8) {
        value += 7; useAbility = true;
      }
      if (abilityReady && CLASSES[unit.classId].ability.id === 'flask') {
        const neighbours = keepers.filter((k) => k.id !== keeper.id && manhattan(k, keeper) === 1).length;
        if (neighbours > 0) { value += neighbours * 6; useAbility = true; }
      }
      if (value > bestTargetScore) { bestTargetScore = value; bestTarget = keeper; }
    }
    score += bestTargetScore;
    if (!best || score > best.score) {
      best = { score, path: node.path, col: node.col, row: node.row, target: bestTarget, ability: useAbility && !!bestTarget };
    }
  }
  return best ?? { path: null, target: null, ability: false };
}
