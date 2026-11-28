// simulation.test.mjs — Node tests for the turkey escape sim (no browser needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, autopilotInput, snapshot } from '../game/src/sim.js';
import { STAGE_COUNT } from '../game/src/stages.js';
import { poseGame } from '../game/src/poses.js';

const IDLE = { up: false, down: false, left: false, right: false, dash: false, hidePressed: false, gobblePressed: false, click: null, pause: false, restart: false, start: false };

function start(g) { step(g, { ...IDLE, start: true }); assert.equal(g.screen, 'play'); }

function run(g, seconds, inputFn = autopilotInput) {
  const n = Math.floor(seconds * 60);
  for (let i = 0; i < n; i++) step(g, inputFn(g));
  return g;
}

test('determinism: same seed + same inputs = identical snapshots', () => {
  const a = createGame('seed-42'); start(a);
  const b = createGame('seed-42'); start(b);
  run(a, 30); run(b, 30);
  assert.equal(snapshot(a), snapshot(b));
  // A different seed changes the seeded scenery (falling leaves), not the layout.
  const c = createGame('seed-43');
  assert.notEqual(c.stage.leaves[0].x, a.stage.leaves[0].x);
});

test('autopilot finishes stage 1 in under 4 minutes', () => {
  const g = createGame('auto-1'); start(g);
  run(g, 240);
  assert.ok(g.stageIdx >= 1 || g.screen === 'escaped', `still stage ${g.stageIdx}, lives ${g.lives}, screen ${g.screen}`);
});

test('autopilot can escape all four stages', () => {
  const g = createGame('auto-all'); start(g);
  run(g, 60 * 12);
  assert.equal(g.screen, 'escaped');
  assert.ok(g.score > 1000, `score ${g.score}`);
});

test('farmer chases when the turkey enters the vision cone', () => {
  const g = createGame('chase-1'); start(g);
  const farmer = g.enemies[0];
  g.player.x = farmer.x + Math.cos(farmer.dir) * 120;
  g.player.y = farmer.y + Math.sin(farmer.dir) * 120;
  let chased = false;
  for (let i = 0; i < 120; i++) {
    step(g, IDLE);
    if (farmer.state === 'chase') { chased = true; break; }
  }
  assert.ok(chased, `farmer state ${farmer.state}`);
});

test('hiding in a haystack keeps the turkey unseen and drops the alarm', () => {
  const g = createGame('hide-1'); start(g);
  const spot = g.stage.hides[0];
  g.player.x = spot.x; g.player.y = spot.y;
  g.alarm = 60;
  step(g, { ...IDLE, hidePressed: true });
  assert.equal(g.player.hidden, true);
  const farmer = g.enemies[0];
  farmer.x = g.player.x + 100; farmer.y = g.player.y;
  farmer.dir = Math.PI;
  let seen = false;
  for (let i = 0; i < 180; i++) {
    step(g, IDLE);
    if (farmer.state === 'chase') seen = true;
  }
  assert.equal(seen, false);
  assert.ok(g.alarm < 60, `alarm ${g.alarm}`);
});

test('oven heat burns a life when the turkey lingers by the oven', () => {
  const g = createGame('oven-1'); start(g);
  // Jump to stage 3 (kitchen) by clearing earlier stages.
  while (g.stageIdx < 2 && g.screen === 'play') {
    g.collected = g.stage.quota;
    g.player.x = g.stage.exit.x + 5;
    g.player.y = g.stage.exit.y + 60;
    step(g, autopilotInput(g));
    run(g, 1);
    if (g.time > 300) break;
  }
  assert.equal(g.stageIdx, 2);
  const oven = g.stage.ovens[0];
  g.player.x = oven.x + oven.w / 2;
  g.player.y = oven.y + oven.h + 60;
  g.player.invuln = 0;
  const livesBefore = g.lives;
  run(g, 1, () => IDLE);
  assert.ok(g.player.heat > 0, `heat ${g.player.heat}`);
  run(g, 5, () => IDLE);
  assert.ok(g.lives < livesBefore || g.player.heat >= 99, `lives ${g.lives}, heat ${g.player.heat}`);
});

test('gobble scares the dog away', () => {
  const g = createGame('dog-1'); start(g);
  while (g.stageIdx < 1 && g.screen === 'play') {
    g.collected = g.stage.quota;
    g.player.x = g.stage.exit.x + 5;
    g.player.y = g.stage.exit.y + 60;
    step(g, autopilotInput(g));
    run(g, 1);
    if (g.time > 300) break;
  }
  assert.equal(g.stageIdx, 1);
  const dog = g.enemies.find((e) => e.kind === 'dog');
  assert.ok(dog, 'stage 2 has a dog');
  step(g, { ...IDLE, gobblePressed: true });
  assert.ok(dog.fleeTimer > 0, `fleeTimer ${dog.fleeTimer}`);
});

test('corn decoy distracts the farmer (dog ignores it)', () => {
  const g = createGame('decoy-1'); start(g);
  const farmer = g.enemies[0];
  farmer.x = 600; farmer.y = 360; farmer.dir = 0;
  g.player.kernels = 2;
  step(g, { ...IDLE, click: { x: 600, y: 200 } });
  assert.ok(g.decoy, 'decoy placed');
  let investigated = false;
  for (let i = 0; i < 240; i++) {
    step(g, IDLE);
    if (farmer.state === 'investigate' || farmer.state === 'suspicious') { investigated = true; break; }
  }
  assert.ok(investigated, `farmer state ${farmer.state}`);
});

test('near-miss blade pass pays +25 without costing a life', () => {
  const g = createGame('nearmiss-1'); start(g);
  const livesBefore = g.lives;
  const scoreBefore = g.score;
  // A knife flying 30px above the turkey, straight into a wall.
  g.player.x = 640; g.player.y = 360;
  // Keep the farmer far away so only our scripted knife is in play.
  const farmer = g.enemies[0];
  farmer.x = 1100; farmer.y = 100; farmer.state = 'patrol';
  farmer.patrol = [{ x: 1100, y: 100 }, { x: 1150, y: 100 }];
  g.projectiles.push({ kind: 'knife', x: g.player.x - 300, y: g.player.y - 30, vx: 520, vy: 0, spin: 0, minD: Infinity, life: 2 });
  run(g, 3, () => IDLE);
  assert.equal(g.lives, livesBefore);
  assert.ok(g.nearMisses >= 1, `nearMisses ${g.nearMisses}`);
  assert.ok(g.score >= scoreBefore + 25);
});

test('screenshot poses build without throwing and land on the right screens', () => {
  const title = poseGame('title', 'shot-1');
  assert.equal(title.screen, 'title');
  const play = poseGame('play', 'shot-1');
  assert.equal(play.screen, 'play');
  assert.equal(play.stageIdx, 1);
  assert.ok(play.enemies.some((e) => e.state === 'chase'), 'cover pose has a chase');
  const kitchen = poseGame('kitchen', 'shot-1');
  assert.equal(kitchen.screen, 'play');
  assert.equal(kitchen.stageIdx, 2);
  const end = poseGame('end', 'shot-1');
  assert.equal(end.screen, 'escaped');
});

test('stage count is four', () => {
  assert.equal(STAGE_COUNT, 4);
});
