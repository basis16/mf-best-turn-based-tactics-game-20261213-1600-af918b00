// Lanternfall Wardens — static game data: terrain, unit classes and the three missions.
// Everything here is plain data; rules live in board.js, presentation in render.js.

export const COLS = 11;
export const ROWS = 8;

// Terrain legend used by the mission maps below.
//   .  meadow        open ground
//   T  pinewood      cover: attackers lose 20 hit against a unit standing here
//   ^  high perch    +10 hit, and ranged weapons reach one tile farther
//   ~  sky-pond      impassable
//   L  lantern shrine  +2 defence, and the keeper mends 3 HP at the start of its turn
//   R  storm rift    passable, but standing in it at turn start costs 3 HP
export const TERRAIN = {
  '.': { name: 'Meadow', moveCost: 1, defence: 0, cover: 0, height: 0, passable: true, blurb: 'Open ground.' },
  T: { name: 'Pinewood', moveCost: 2, defence: 1, cover: 20, height: 0, passable: true, blurb: 'Cover: foes lose 20 hit vs you, +1 defence. Slow to cross.' },
  '^': { name: 'High perch', moveCost: 2, defence: 0, cover: 0, height: 1, passable: true, blurb: '+10 hit, ranged weapons reach +1 tile. Slow to climb.' },
  '~': { name: 'Sky-pond', moveCost: 99, defence: 0, cover: 0, height: 0, passable: false, blurb: 'Impassable water.' },
  L: { name: 'Lantern shrine', moveCost: 1, defence: 2, cover: 0, height: 0, passable: true, blurb: '+2 defence, mend 3 HP at turn start.' },
  R: { name: 'Storm rift', moveCost: 1, defence: 0, cover: 0, height: 0, passable: true, blurb: 'Crackling rift: lose 3 HP at turn start.' },
};

// Unit classes. range is [min, max] in Manhattan tiles. ability is the special action
// each class can use instead of a normal attack (cooldown in that unit's own turns).
export const CLASSES = {
  warden: {
    name: 'Lantern Warden', team: 'player', hp: 30, atk: 9, def: 4, move: 4, speed: 5,
    range: [1, 1], colour: '#f2b04e', dark: '#8a5a1d',
    ability: { id: 'aegis', name: 'Aegis Lantern', cooldown: 3, blurb: 'Shield self and adjacent allies for 8.' },
    blurb: 'Front-line keeper. Tough, hits hard up close.',
  },
  archer: {
    name: 'Gale Archer', team: 'player', hp: 20, atk: 8, def: 1, move: 4, speed: 8,
    range: [2, 3], colour: '#7fd08a', dark: '#2f6b3c',
    ability: { id: 'pierce', name: 'Piercing Gust', cooldown: 3, blurb: 'A shot that ignores cover and defence.' },
    blurb: 'Long bow. Deadly from a perch, fragile up close.',
  },
  alchemist: {
    name: 'Ember Alchemist', team: 'player', hp: 19, atk: 7, def: 1, move: 3, speed: 6,
    range: [1, 2], colour: '#ef7d54', dark: '#8c3a22',
    ability: { id: 'flask', name: 'Cinder Flask', cooldown: 2, blurb: 'Splash: target and neighbours take damage and burn.' },
    blurb: 'Lobs ember flasks. Splash damage sets foes burning.',
  },
  mender: {
    name: 'Tide Mender', team: 'player', hp: 21, atk: 5, def: 2, move: 4, speed: 7,
    range: [1, 2], colour: '#5ec8d8', dark: '#256b78',
    ability: { id: 'mend', name: 'Mending Tide', cooldown: 2, blurb: 'Heal an ally for 12 and cleanse burn/stun.' },
    blurb: 'Healer. Weak attack, keeps the wardens standing.',
  },
  scout: {
    name: 'Clockwork Scout', team: 'player', hp: 22, atk: 7, def: 2, move: 6, speed: 10,
    range: [1, 1], colour: '#c9a7eb', dark: '#6b4a94',
    ability: { id: 'jolt', name: 'Spring Jolt', cooldown: 3, blurb: 'Strike that stuns: the foe skips its next turn.' },
    blurb: 'Fastest on the board. Darts in, stuns, darts out.',
  },
  imp: {
    name: 'Storm Imp', team: 'enemy', hp: 16, atk: 6, def: 1, move: 4, speed: 7,
    range: [1, 1], colour: '#8d7fb8', dark: '#463a6e',
    ability: null, blurb: 'A spiteful gust with claws.',
  },
  spitter: {
    name: 'Hail Spitter', team: 'enemy', hp: 15, atk: 7, def: 0, move: 3, speed: 6,
    range: [2, 3], colour: '#7fa8c9', dark: '#37597a',
    ability: null, blurb: 'Spits hailstones from afar.',
  },
  husk: {
    name: 'Bramble Husk', team: 'enemy', hp: 34, atk: 7, def: 4, move: 3, speed: 3,
    range: [1, 1], colour: '#6f9e5f', dark: '#35512c',
    ability: null, blurb: 'Slow, thorny, very hard to shift.',
  },
  wisp: {
    name: 'Volt Wisp', team: 'enemy', hp: 14, atk: 6, def: 0, move: 6, speed: 11,
    range: [1, 2], colour: '#e8d44d', dark: '#8a7a1d',
    ability: { id: 'jolt', name: 'Static Snap', cooldown: 3, blurb: 'A crackling strike that stuns.' },
    blurb: 'Quick as lightning, and it stuns.',
  },
  herald: {
    name: 'Tempest Herald', team: 'enemy', hp: 46, atk: 10, def: 3, move: 4, speed: 6,
    range: [1, 2], colour: '#b85c8d', dark: '#5e2a46',
    ability: { id: 'flask', name: 'Stormburst', cooldown: 3, blurb: 'Splash damage that burns.' },
    blurb: 'The voice of the coming storm. Defeat it to relight the sky.',
  },
};

export const PLAYER_ROSTER = ['warden', 'archer', 'alchemist', 'mender', 'scout'];
export const KEEPER_NAMES = { warden: 'Bram', archer: 'Sylvi', alchemist: 'Pell', mender: 'Maris', scout: 'Tik' };

// Three missions on one drifting sky-island. `players`/`enemies` are [classId, col, row].
export const MISSIONS = [
  {
    title: 'Mission 1 — First Gusts',
    objective: 'Defeat every storm sprite.',
    intro: 'Storm sprites are worrying the outer lanterns. Drive them off the meadow!',
    map: [
      '....T...T..',
      '..T....^...',
      '.....~~....',
      '.L...~~..T.',
      '....T......',
      '..^....T...',
      '.....~~..L.',
      '.T....~~...',
    ],
    players: [['warden', 1, 3], ['archer', 0, 2], ['alchemist', 1, 5], ['mender', 0, 4], ['scout', 2, 4]],
    enemies: [['imp', 9, 2], ['imp', 8, 5], ['spitter', 10, 3], ['husk', 9, 4], ['imp', 7, 6]],
  },
  {
    title: 'Mission 2 — The Rift Garden',
    objective: 'Defeat every storm sprite. Mind the rifts!',
    intro: 'Rifts crackle through the garden. Use the pines and perches — and keep off the rifts.',
    map: [
      '.T..R...^.T',
      '...R..T....',
      '^....~~..R.',
      '...T.~~....',
      '.R...T..L..',
      '....~~...T.',
      '.T..~~.R...',
      '..^...R..T.',
    ],
    players: [['warden', 1, 4], ['archer', 0, 3], ['alchemist', 1, 6], ['mender', 0, 5], ['scout', 2, 3]],
    enemies: [['wisp', 9, 1], ['imp', 8, 3], ['spitter', 10, 4], ['husk', 8, 5], ['imp', 9, 6], ['spitter', 7, 0]],
  },
  {
    title: 'Mission 3 — Relight the Sky',
    objective: 'Defeat the Tempest Herald and its court.',
    intro: 'The Herald itself has come for the great lantern. Hold the shrine and bring it down!',
    map: [
      '..T...^..T.',
      '....R......',
      '.^..~~..R..',
      '....~~...T.',
      '..T....L...',
      '....R....^.',
      '.L...~~....',
      '..T..~~..T.',
    ],
    players: [['warden', 2, 4], ['archer', 1, 3], ['alchemist', 2, 6], ['mender', 1, 5], ['scout', 3, 4]],
    enemies: [['herald', 9, 3], ['wisp', 8, 1], ['husk', 8, 4], ['spitter', 10, 5], ['imp', 7, 6], ['imp', 9, 6], ['wisp', 10, 2]],
  },
];
