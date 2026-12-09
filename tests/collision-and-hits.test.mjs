import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { createMinion, createProjectile } from '../src/engine/entities.js';
import { resolveBodyCollisions } from '../src/engine/collision.js';
import { updateProjectiles } from '../src/engine/combat.js';
import { onAbilityProjectileHit } from '../src/engine/ability-system.js';
import { dist, segmentCircleEntry } from '../src/engine/math.js';

function setup(champion = 'annalita') {
  const world = new GameWorld({ playerChampionId: champion, enemyChampionId: 'slayther' });
  world.nextWaveTime = Infinity;
  world.structures = [];
  world.player.x = 1100; world.player.y = 1700;
  world.enemyBot.x = 2400; world.enemyBot.y = 400; world.enemyBot.isPlayer = true;
  return world;
}

test('ground bodies separate from each other and from live structures', () => {
  const world = setup();
  const structure = { id: 'wall', alive: true, x: 1400, y: 1400, radius: 44 };
  world.structures = [structure];
  for (let i = 0; i < 8; i++) {
    const minion = createMinion('melee', 'blue');
    minion.x = 1400; minion.y = 1400;
    world.minions.push(minion);
  }
  for (let i = 0; i < 30; i++) resolveBodyCollisions(world);
  for (const unit of world.minions) {
    assert.ok(Number.isFinite(unit.x) && Number.isFinite(unit.y));
    assert.ok(dist(unit, structure) >= unit.radius + structure.radius + 5.9);
    for (const other of world.minions) {
      if (other === unit) continue;
      assert.ok(dist(unit, other) >= unit.radius + other.radius + 5.9);
    }
  }
});

test('player can walk around a tower on the way to a destination', () => {
  const world = setup();
  const structure = {
    id: 'wall', alive: true, kind: 'structure', structureKind: 'turret',
    team: 'blue', x: 1400, y: 1400, radius: 44, hp: 2000, maxHp: 2000,
    attackRange: 0, attackSpeed: 0, attackDamage: 0, attackCooldown: 0, effects: [],
  };
  world.structures = [structure];
  world.issuePlayerMove(1700, 1100);
  for (let i = 0; i < 800; i++) {
    world.step(0.02);
    assert.ok(dist(world.player, structure) >= world.player.radius + structure.radius + 5.9);
  }
  assert.ok(dist(world.player, { x: 1700, y: 1100 }) < 3);
  world.issuePlayerMove(structure.x, structure.y);
  for (let i = 0; i < 500; i++) world.step(0.02);
  assert.equal(world.player.moveTarget, null);
});

test('swept contact catches a fast projectile and hits the nearest body first', () => {
  const world = setup();
  const near = createMinion('melee', 'red');
  const far = createMinion('melee', 'red');
  near.x = 1200; near.y = 1700;
  far.x = 1270; far.y = 1700;
  world.minions = [far, near];
  const projectile = createProjectile({
    kind: 'skillshot', ownerId: world.player.id, team: 'blue',
    x: 1100, y: 1700, vx: 1, vy: 0, speed: 10000, radius: 5,
    maxRange: 1000, pierce: false,
  });
  world.projectiles = [projectile];
  const hits = [];
  updateProjectiles(world, 0.05, (_world, _projectile, target) => hits.push(target.id));
  assert.deepEqual(hits, [near.id]);
  assert.equal(projectile.x, near.x - near.radius - projectile.radius);
  assert.equal(world.projectiles.length, 0);
});

test('a targeted projectile registers once when it touches the selected minion body', () => {
  const world = setup();
  const selected = createMinion('melee', 'red');
  const other = createMinion('melee', 'red');
  selected.x = 1300; selected.y = 1700;
  other.x = 1250; other.y = 1670;
  world.minions = [selected, other];
  const projectile = createProjectile({
    kind: 'basic', ownerId: world.player.id, targetId: selected.id, team: 'blue',
    x: 1100, y: 1700, speed: 10000, radius: 7, damage: 52, damageType: 'physical',
  });
  world.projectiles = [projectile];
  updateProjectiles(world, 0.05, onAbilityProjectileHit);
  assert.ok(selected.hp < selected.maxHp);
  assert.equal(other.hp, other.maxHp);
  const hp = selected.hp;
  updateProjectiles(world, 0.05, onAbilityProjectileHit);
  assert.equal(selected.hp, hp);
  assert.equal(projectile.x, selected.x - selected.radius - projectile.radius);
});

test('minion health never rises across real combat ticks and new waves have unique IDs', () => {
  const world = new GameWorld({ playerChampionId: 'reeva', enemyChampionId: 'slayther' });
  const recordedHealth = new Map();
  const seenUnits = new Map();
  let samples = 0;
  let damagedSamples = 0;
  for (let i = 0; i < 4000; i++) {
    world.step(0.02);
    const liveIds = new Set();
    for (const unit of world.minions) {
      assert.equal(liveIds.has(unit.id), false);
      liveIds.add(unit.id);
      if (seenUnits.has(unit.id)) assert.equal(seenUnits.get(unit.id), unit);
      seenUnits.set(unit.id, unit);
      if (recordedHealth.has(unit.id)) assert.ok(unit.hp <= recordedHealth.get(unit.id) + 1e-8);
      recordedHealth.set(unit.id, unit.hp);
      assert.ok(unit.hp >= 0 && unit.hp <= unit.maxHp);
      samples++;
      if (unit.hp < unit.maxHp) damagedSamples++;
    }
  }
  assert.ok(samples > 1000);
  assert.ok(damagedSamples > 100);
});

test('contact math handles zero-length segments and exact tangents', () => {
  assert.equal(segmentCircleEntry({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }, 1), null);
  assert.equal(segmentCircleEntry({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, 1), 0);
  assert.equal(segmentCircleEntry({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 1 }, 1), 0.5);
});

test('Reeva piercing attacks only damage secondary units behind the selected target', () => {
  const world = setup('reeva');
  const primary = createMinion('caster', 'red');
  const behind = createMinion('caster', 'red');
  const inFront = createMinion('caster', 'red');
  primary.x = 1400; primary.y = 1700;
  behind.x = 1500; behind.y = 1700;
  inFront.x = 1350; inFront.y = 1700;
  world.minions = [primary, behind, inFront];
  const projectile = createProjectile({
    kind: 'basic', ownerId: world.player.id, targetId: primary.id, team: 'blue',
    x: 1100, y: 1700, startX: 1100, startY: 1700, speed: 10000,
    radius: 7, damage: 52, damageType: 'physical', reevaEActive: true,
    reevaAdMult: 1.1, reevaPierceLength: 150, reevaPierceWidth: 70, reevaSecondaryMult: 0.6,
  });
  world.projectiles = [projectile];
  updateProjectiles(world, 0.05, onAbilityProjectileHit);
  assert.ok(primary.hp < primary.maxHp);
  assert.ok(behind.hp < behind.maxHp);
  assert.equal(inFront.hp, inFront.maxHp);
});
