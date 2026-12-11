import { WORLD_SIZE } from '../src/data/map-config.js';
// Translate legacy combat fixtures onto the centerline of the extended map.
const MAP_SHIFT = (WORLD_SIZE - 2800) / 2;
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
  world.player.x = 1100 + MAP_SHIFT; world.player.y = 1700 + MAP_SHIFT;
  world.enemyBot.x = 2400 + MAP_SHIFT; world.enemyBot.y = 400 + MAP_SHIFT; world.enemyBot.isPlayer = true;
  return world;
}

test('ground bodies separate from each other and from live structures', () => {
  const world = setup();
  const structure = { id: 'wall', alive: true, x: 1400 + MAP_SHIFT, y: 1400 + MAP_SHIFT, radius: 44 };
  world.structures = [structure];
  for (let i = 0; i < 8; i++) {
    const minion = createMinion('melee', 'blue');
    minion.x = 1400 + MAP_SHIFT; minion.y = 1400 + MAP_SHIFT;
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
    team: 'blue', x: 1400 + MAP_SHIFT, y: 1400 + MAP_SHIFT, radius: 44, hp: 2000, maxHp: 2000,
    attackRange: 0, attackSpeed: 0, attackDamage: 0, attackCooldown: 0, effects: [],
  };
  world.structures = [structure];
  world.issuePlayerMove(1700 + MAP_SHIFT, 1100 + MAP_SHIFT);
  for (let i = 0; i < 800; i++) {
    world.step(0.02);
    assert.ok(dist(world.player, structure) >= world.player.radius + structure.radius + 5.9);
  }
  assert.ok(dist(world.player, { x: 1700 + MAP_SHIFT, y: 1100 + MAP_SHIFT }) < 3);
  world.issuePlayerMove(structure.x, structure.y);
  for (let i = 0; i < 500; i++) world.step(0.02);
  assert.equal(world.player.moveTarget, null);
});

test('swept contact catches a fast projectile and hits the nearest body first', () => {
  const world = setup();
  const near = createMinion('melee', 'red');
  const far = createMinion('melee', 'red');
  near.x = 1200 + MAP_SHIFT; near.y = 1700 + MAP_SHIFT;
  far.x = 1270 + MAP_SHIFT; far.y = 1700 + MAP_SHIFT;
  world.minions = [far, near];
  const projectile = createProjectile({
    kind: 'skillshot', ownerId: world.player.id, team: 'blue',
    x: 1100 + MAP_SHIFT, y: 1700 + MAP_SHIFT, vx: 1, vy: 0, speed: 10000, radius: 5,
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
  selected.x = 1300 + MAP_SHIFT; selected.y = 1700 + MAP_SHIFT;
  other.x = 1250 + MAP_SHIFT; other.y = 1670 + MAP_SHIFT;
  world.minions = [selected, other];
  const projectile = createProjectile({
    kind: 'basic', ownerId: world.player.id, targetId: selected.id, team: 'blue',
    x: 1100 + MAP_SHIFT, y: 1700 + MAP_SHIFT, speed: 10000, radius: 7, damage: 52, damageType: 'physical',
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
  assert.equal(segmentCircleEntry({ x: 0 + MAP_SHIFT, y: 0 + MAP_SHIFT }, { x: 0 + MAP_SHIFT, y: 0 + MAP_SHIFT }, { x: 10 + MAP_SHIFT, y: 0 + MAP_SHIFT }, 1), null);
  assert.equal(segmentCircleEntry({ x: 0 + MAP_SHIFT, y: 0 + MAP_SHIFT }, { x: 0 + MAP_SHIFT, y: 0 + MAP_SHIFT }, { x: 0 + MAP_SHIFT, y: 0 + MAP_SHIFT }, 1), 0);
  assert.equal(segmentCircleEntry({ x: 0 + MAP_SHIFT, y: 0 + MAP_SHIFT }, { x: 10 + MAP_SHIFT, y: 0 + MAP_SHIFT }, { x: 5 + MAP_SHIFT, y: 1 + MAP_SHIFT }, 1), 0.5);
});

test('Reeva piercing attacks only damage secondary units behind the selected target', () => {
  const world = setup('reeva');
  const primary = createMinion('caster', 'red');
  const behind = createMinion('caster', 'red');
  const inFront = createMinion('caster', 'red');
  primary.x = 1400 + MAP_SHIFT; primary.y = 1700 + MAP_SHIFT;
  behind.x = 1500 + MAP_SHIFT; behind.y = 1700 + MAP_SHIFT;
  inFront.x = 1350 + MAP_SHIFT; inFront.y = 1700 + MAP_SHIFT;
  world.minions = [primary, behind, inFront];
  const projectile = createProjectile({
    kind: 'basic', ownerId: world.player.id, targetId: primary.id, team: 'blue',
    x: 1100 + MAP_SHIFT, y: 1700 + MAP_SHIFT, startX: 1100, startY: 1700, speed: 10000,
    radius: 7, damage: 52, damageType: 'physical', reevaEActive: true,
    reevaAdMult: 1.1, reevaPierceLength: 150, reevaPierceWidth: 70, reevaSecondaryMult: 0.6,
  });
  world.projectiles = [projectile];
  updateProjectiles(world, 0.05, onAbilityProjectileHit);
  assert.ok(primary.hp < primary.maxHp);
  assert.ok(behind.hp < behind.maxHp);
  assert.equal(inFront.hp, inFront.maxHp);
});

test('ice pillar displaces both teams, routes ground units around its core, and expires', async () => {
  const { castAbility, updateAbilityCasts, updateZones } = await import('../src/engine/ability-system.js');
  const { moveUnitToward } = await import('../src/engine/ai.js');
  const world = setup();
  const center = { x: WORLD_SIZE/2, y: WORLD_SIZE/2 };
  Object.assign(world.player, center);
  world.player.ranks.W = 1;
  assert.ok(castAbility(world, world.player, 'W', center).ok);
  updateAbilityCasts(world);
  assert.equal(world.zones.length, 0);
  world.elapsedTime += .3;
  updateAbilityCasts(world);
  const pillar = world.zones[0];
  world.minions = ['red','blue'].flatMap(team => ['melee','caster'].map(type => createMinion(type, team)));
  const units = [...world.champions, ...world.minions];
  for (const unit of units) Object.assign(unit, center);
  resolveBodyCollisions(world);
  for (const unit of units) assert.ok(dist(unit, center) >= pillar.coreRadius + unit.radius - .001);
  // Walk each class across a diameter. They must reach the far side without
  // entering the core, including the caster whose W created the terrain.
  for (const unit of units) {
    unit.x = center.x - 120;
    unit.y = center.y;
    for (let i = 0; i < 200; i++) {
      moveUnitToward(unit, center.x+120, center.y, 200, .02, null, world);
      assert.ok(dist(unit, center) >= pillar.coreRadius + unit.radius - .001);
    }
    assert.ok(dist(unit, {x:center.x+120,y:center.y}) < 3);
  }
  world.elapsedTime += pillar.duration;
  updateZones(world, pillar.duration);
  assert.equal(world.zones.length, 0);
  for (let i = 0; i < 60; i++)
    moveUnitToward(world.player, center.x, center.y, 200, .02, null, world);
  assert.ok(dist(world.player, center) < 3);
});

test('siege carts march past both allied turrets on each side', () => {
  for (const team of ['blue','red']) {
    const world = new GameWorld({playerChampionId:'annalita',enemyChampionId:'reeva'});
    world.structures = world.structures.filter(s=>s.team===team);
    world.enemyBot.isPlayer=true;
    world.nextWaveTime=Infinity;
    const cart=createMinion('siege',team);
    world.minions=[cart];
    for(let i=0;i<260;i++) world.step(.05);
    assert.ok(cart.waypointIndex>=3,team+' cart must reach and pass lane midpoint');
  }
});
