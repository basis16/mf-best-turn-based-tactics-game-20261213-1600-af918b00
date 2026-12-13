// Logic tests for Lanternfall Wardens — run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, CLASSES } from '../game/src/data.js';
import {
  makeUnit, reachableTiles, weaponRange, combatForecast, counterForecast,
  turnOrder, applyDamage, startOfTurn, key,
} from '../game/src/board.js';
import { planEnemyTurn } from '../game/src/ai.js';

const mission = MISSIONS[0];

test('every mission map is 11x8 with legal spawns on passable tiles', () => {
  for (const m of MISSIONS) {
    assert.equal(m.map.length, 8);
    for (const row of m.map) assert.equal(row.length, 11);
    const taken = new Set();
    for (const [cls, col, row] of [...m.players, ...m.enemies]) {
      assert.ok(CLASSES[cls], cls);
      assert.notEqual(m.map[row][col], '~', `${cls} spawns in pond`);
      assert.ok(!taken.has(key(col, row)), 'spawn overlap');
      taken.add(key(col, row));
    }
    assert.equal(m.players.length, 5);
    assert.ok(m.enemies.length >= 5);
  }
});

test('movement respects terrain cost, ponds and enemy blocking', () => {
  const scout = makeUnit('scout', 2, 4); // move 6
  const tiles = reachableTiles(mission, [scout], scout);
  assert.ok(tiles.has(key(2, 4)), 'can stay');
  assert.ok(!tiles.has(key(5, 2)), 'pond unreachable');
  // Pinewood at (4,4) costs 2 to enter: path (2,4)->(3,4)->(4,4) = 1+2 = 3.
  assert.equal(tiles.get(key(4, 4)).cost, 3);
  const blocker = makeUnit('imp', 3, 4);
  const blocked = reachableTiles(mission, [scout, blocker], scout);
  assert.ok(!blocked.has(key(3, 4)), 'cannot stop on enemy');
});

test('high perch extends ranged weapons only', () => {
  const archer = makeUnit('archer', 7, 1); // '^' tile on mission 1
  assert.deepEqual(weaponRange(mission, archer), [2, 4]);
  const warden = makeUnit('warden', 7, 1);
  assert.deepEqual(weaponRange(mission, warden), [1, 1]);
});

test('forecast: cover lowers hit, pierce ignores it, counter is weaker', () => {
  const archer = makeUnit('archer', 6, 1);
  const impInPines = makeUnit('imp', 8, 0); // 'T' tile
  const plain = combatForecast(mission, archer, impInPines);
  const pierced = combatForecast(mission, archer, impInPines, { pierce: true });
  assert.ok(pierced.hit > plain.hit);
  assert.ok(pierced.damage > plain.damage);
  assert.ok(plain.reasons.some((r) => r.includes('cover')));
  const warden = makeUnit('warden', 8, 1);
  const counter = counterForecast(mission, warden, impInPines);
  assert.ok(counter && counter.damage < combatForecast(mission, impInPines, warden).damage);
  const farArcher = makeUnit('archer', 4, 0);
  assert.equal(counterForecast(mission, farArcher, impInPines), null, 'melee cannot counter at range');
});

test('turn order is fastest first, shield absorbs before HP', () => {
  const units = [makeUnit('husk', 0, 0), makeUnit('scout', 1, 0), makeUnit('wisp', 2, 0)];
  assert.deepEqual(turnOrder(units).map((u) => u.classId), ['wisp', 'scout', 'husk']);
  const warden = makeUnit('warden', 0, 0);
  warden.shield = 8;
  const r = applyDamage(warden, 11);
  assert.equal(r.absorbed, 8);
  assert.equal(warden.hp, warden.maxHp - 3);
});

test('start of turn: shrine mends, rift and burn bite', () => {
  const hurt = makeUnit('warden', 1, 3); // 'L' shrine on mission 1
  hurt.hp = 20;
  startOfTurn(mission, hurt);
  assert.equal(hurt.hp, 23);
  const burning = makeUnit('imp', 0, 0);
  burning.burnTurns = 2;
  const events = startOfTurn(mission, burning);
  assert.equal(burning.hp, burning.maxHp - 3);
  assert.equal(events[0].kind, 'burn');
});

test('enemy AI closes distance and attacks when it can', () => {
  const imp = makeUnit('imp', 9, 2);
  const warden = makeUnit('warden', 6, 2);
  const plan = planEnemyTurn(mission, [imp, warden], imp);
  assert.ok(plan.target, 'imp should find the warden in reach');
  assert.equal(plan.target.id, warden.id);
  const far = makeUnit('imp', 10, 0);
  const keeper = makeUnit('warden', 0, 7);
  const approach = planEnemyTurn(mission, [far, keeper], far);
  assert.ok(Math.abs(approach.col - 0) + Math.abs(approach.row - 7) < 17, 'moves toward keeper');
});
