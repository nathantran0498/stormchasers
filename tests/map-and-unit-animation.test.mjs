import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP_CONFIG, WORLD_SIZE, ORIGINAL_LANE_LENGTH, LANE_LENGTH, LANE_HALF_WIDTH, lanePoint } from '../src/data/map-config.js';
import { MINION_DEATH_DURATION } from '../src/data/constants.js';
import { MINION_DRAW_HEIGHT, MINION_DRAW_WIDTH } from '../assets/sprites/unit-sizes.js';
import { computeUnitStats } from '../src/engine/stats.js';
import { Camera } from '../src/render/camera.js';
import { constrainToPlayableLane, dist } from '../src/engine/math.js';
import { GameWorld } from '../src/engine/game-world.js';
import { createMinion } from '../src/engine/entities.js';
import { dealDamage, canTargetUnit } from '../src/engine/combat.js';
import { snapshotWorld, restoreWorld } from '../src/persistence/save-game.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);

test('lane grows 1200 along its centerline and 1.5 times across it, including structures and spawns', () => {
  close(LANE_LENGTH - ORIGINAL_LANE_LENGTH, 1200);
  close(dist(MAP_CONFIG.laneStart, MAP_CONFIG.laneEnd), LANE_LENGTH);
  assert.equal(LANE_HALF_WIDTH * 2, 720);
  for (const structure of MAP_CONFIG.structures) {
    assert.ok(structure.x > 0 && structure.x < WORLD_SIZE && structure.y > 0 && structure.y < WORLD_SIZE);
    close(structure.x + structure.y, WORLD_SIZE);
  }
  const center = lanePoint(.5), across = LANE_HALF_WIDTH / Math.SQRT2;
  const edge = { x: center.x + across, y: center.y + across };
  const point = constrainToPlayableLane(edge.x, edge.y);
  close(point.x, edge.x); close(point.y, edge.y);
  const outside = constrainToPlayableLane(edge.x + 80, edge.y + 80);
  close(outside.x, edge.x); close(outside.y, edge.y);
});

test('zoomed-out camera inverts screen/world positions and can center either fountain at every viewport size', () => {
  const camera = new Camera();
  assert.equal(camera.zoom, .88);
  camera.resize(1280, 720); camera.snapTo(lanePoint(.5));
  for (const [x, y] of [[0, 0], [640, 360], [1280, 720], [348, 215]]) {
    const point = camera.screenToWorld(x, y), screen = camera.worldToScreen(point.x, point.y);
    close(screen.x, x); close(screen.y, y);
  }
  close(camera.screenToWorld(1280, 0).x - camera.screenToWorld(0, 0).x, 1280 / .88);
  camera.x = camera.y = -1000; camera.clampPosition();
  close(camera.x, 0); close(camera.y, 0);
  camera.x = camera.y = WORLD_SIZE + 1000; camera.clampPosition();
  close(camera.x, WORLD_SIZE); close(camera.y, WORLD_SIZE);
  for (const [width, height] of [[1280, 720], [3440, 1440], [800, 1024]]) {
    camera.resize(width, height);
    for (const fountain of Object.values(MAP_CONFIG.fountains)) {
      camera.snapTo(fountain);
      const p = camera.worldToScreen(fountain.x, fountain.y);
      close(p.x, width / 2); close(p.y, height / 2);
    }
  }
});

test('larger minions keep requested ranges; dead minions finish their clip without targets, collisions or repeated rewards', () => {
  close(MINION_DRAW_HEIGHT, 42.7 * 2); close(MINION_DRAW_WIDTH, 36.4 * 2);
  const world = new GameWorld({ playerChampionId: 'annalita', enemyChampionId: 'slayther' });
  world.nextWaveTime = Infinity; world.structures = [];
  world.enemyBot.isPlayer = true;
  Object.assign(world.player, lanePoint(.5)); Object.assign(world.enemyBot, lanePoint(.9));
  const minion = createMinion('melee', 'red'); Object.assign(minion, lanePoint(.51));
  world.minions = [minion];
  assert.equal(minion.attackRange, 130); assert.equal(createMinion('caster', 'blue').attackRange, 300);
  dealDamage(world, world.player, minion, 9999, 'true');
  assert.equal(minion.visualEvent.duration, MINION_DEATH_DURATION);
  assert.equal(canTargetUnit(world, world.player, minion), false);
  assert.equal(world.getEnemiesOf('blue').includes(minion), false);
  const xp = world.player.xp;
  dealDamage(world, world.player, minion, 9999, 'true');
  assert.equal(world.player.cs, 1); assert.equal(world.player.xp, xp);
  for (let i = 0; i < 23; i++) world.step(.05);
  assert.ok(world.minions.includes(minion));
  world.step(.05);
  assert.equal(world.minions.includes(minion), false);
});

test('legacy match coordinates migrate once to the extended map while preserving progress and in-flight range', () => {
  const world = new GameWorld({ playerChampionId: 'reeva', enemyChampionId: 'slayther' });
  const snapshot = snapshotWorld(world);
  delete snapshot.mapRevision;
  Object.assign(snapshot.champions[0], { x: 1400, y: 1400, hp: 321, cs: 17 });
  snapshot.projectiles = [{ id: 'proj_999', kind: 'frostWave', alive: true, team: 'blue', ownerId: world.player.id,
    x: 1420, y: 1380, startX: 1400, startY: 1400, vx: Math.SQRT1_2, vy: -Math.SQRT1_2,
    speed: 310, radius: 35, maxRange: 310, traveled: Math.hypot(20, 20), hitIds: [] }];
  const restored = restoreWorld(snapshot);
  close(restored.player.x, WORLD_SIZE / 2); close(restored.player.y, WORLD_SIZE / 2);
  assert.equal(restored.player.hp, 321); assert.equal(restored.player.cs, 17);
  const projectile = restored.projectiles[0];
  close(Math.hypot(projectile.vx, projectile.vy), 1);
  close(dist(projectile, { x: projectile.startX, y: projectile.startY }), projectile.traveled);
  assert.equal(projectile.maxRange, 310);
  const resumed = restoreWorld(snapshotWorld(restored));
  close(resumed.player.x, restored.player.x); close(resumed.player.y, restored.player.y);
});

test('allied fountain pulses both resources after each half second of continuous presence', () => {
  const world = new GameWorld({ playerChampionId: 'annalita', enemyChampionId: 'reeva' });
  const p = world.player;
  const stats = computeUnitStats(p);
  p.hp = p.mana = 10;
  world.updateChampions(.49);
  close(p.hp, 10 + stats.hpRegen * .49);
  close(p.mana, 10 + stats.manaRegen * .49);
  Object.assign(p, { x: world.enemyBot.spawnX, y: world.enemyBot.spawnY });
  world.updateChampions(.01);
  close(p.fountainElapsed, 0);
  Object.assign(p, { x: p.spawnX, y: p.spawnY });
  for (let i = 0; i < 30; i++) world.updateChampions(1 / 60);
  close(p.hp, 10 + stats.hpRegen + stats.maxHp * .075);
  close(p.mana, 10 + stats.manaRegen + stats.maxMana * .075);
  p.hp = stats.maxHp - 1;
  p.mana = stats.maxMana - 1;
  world.updateChampions(.5);
  close(p.hp, stats.maxHp);
  close(p.mana, stats.maxMana);
});
