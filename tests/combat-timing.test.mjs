import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { tryBasicAttack, dealDamage } from '../src/engine/combat.js';
import { castAbility } from '../src/engine/ability-system.js';
import { applyTimedEffect, hasStatus } from '../src/engine/status-effects.js';
import { computeUnitStats } from '../src/engine/stats.js';
import { createMinion } from '../src/engine/entities.js';
import { getChampionDrawHeight, TURRET_DRAW_HEIGHT } from '../assets/sprites/unit-sizes.js';

function setup(champion = 'annalita', distance = 200) {
  const world = new GameWorld({ playerChampionId: champion, enemyChampionId: 'slayther' });
  world.structures = [];
  world.nextWaveTime = Infinity;
  world.player.x = 1000;
  world.player.y = 1800;
  world.player.level = 18;
  world.player.ranks = { Q: 1, W: 1, E: 1, R: 1 };
  world.player.hp = computeUnitStats(world.player).maxHp;
  world.player.mana = 9999;
  world.enemyBot.x = 1000 + distance;
  world.enemyBot.y = 1800;
  world.enemyBot.isPlayer = true;
  return world;
}

function advance(world, seconds) {
  const ticks = Math.round(seconds * 100);
  for (let i = 0; i < ticks; i++) world.step(0.01);
}

test('basic attacks emit only after their configured windups', () => {
  for (const [id, delay, speed] of [['annalita', 0.4, 550], ['slayther', 0.36, 0], ['reeva', 0.24, 1180]]) {
    const world = setup(id, 100);
    const target = world.enemyBot;
    assert.equal(tryBasicAttack(world, world.player, target), true);
    advance(world, delay - 0.01);
    assert.equal(world.projectiles.length, 0);
    assert.equal(target.hp, target.def.stats.maxHp);
    assert.equal(world.vfx.some((effect) => effect.type === 'slash' || effect.type === 'muzzle'), false);
    advance(world, 0.01);
    if (speed > 0) {
      assert.equal(world.projectiles.length, 1);
      assert.equal(world.projectiles[0].speed, speed);
      assert.ok(world.vfx.some((effect) => effect.type === 'muzzle'));
    } else {
      assert.ok(target.hp < target.def.stats.maxHp);
      assert.ok(world.vfx.some((effect) => effect.type === 'slash'));
    }
  }
});

test('moving, stopping and changing attack targets cancel the old windup', () => {
  for (const command of ['move', 'stop', 'switch']) {
    const world = setup();
    tryBasicAttack(world, world.player, world.enemyBot);
    advance(world, 0.2);
    if (command === 'move') world.issuePlayerMove(900, 1800);
    if (command === 'stop') world.stopPlayerActions();
    if (command === 'switch') {
      const minion = createMinion('melee', 'red');
      minion.x = 1800; minion.y = 1000;
      world.minions.push(minion);
      world.issuePlayerSelectAndAttack(minion);
    }
    assert.equal(world.player.pendingAction, null);
    advance(world, 0.4);
    assert.equal(world.projectiles.some((projectile) => projectile.ownerId === world.player.id), false);
  }
});

test('CC and death cancel casts without delayed ghost effects after respawn', () => {
  for (const interruption of ['stun', 'stasis', 'death']) {
    const world = setup();
    castAbility(world, world.player, 'W', { x: 1100, y: 1700 });
    advance(world, 0.2);
    if (interruption === 'death') dealDamage(world, world.enemyBot, world.player, 999999, 'true');
    else applyTimedEffect(world.player, { type: interruption, remaining: 0.1 });
    assert.equal(world.player.pendingAction, null);
    advance(world, 0.5);
    assert.equal(world.zones.length, 0);
    if (interruption === 'death') {
      world.player.respawnTimer = 0.01;
      advance(world, 0.01);
      assert.equal(world.player.alive, true);
      assert.equal(world.player.pendingAction, null);
    }
  }
});

test('Annalita Q travels a scaled fixed distance over one second and hits progressively once', () => {
  const world = setup('annalita', 225 * 225 / 325);
  castAbility(world, world.player, 'Q', { x: 1001, y: 1800 });
  advance(world, 0.39);
  assert.equal(world.projectiles.length, 0);
  advance(world, 0.01);
  const wave = world.projectiles[0];
  assert.equal(wave.kind, 'frostWave');
  assert.equal(wave.maxRange, 450 * (225 / 325));
  assert.equal(wave.speed, 450 * (225 / 325));
  assert.equal(wave.radius * 2, 90 * (225 / 325));
  advance(world, 0.2);
  assert.equal(world.enemyBot.hp, world.enemyBot.def.stats.maxHp);
  advance(world, 0.2);
  assert.equal(world.enemyBot.hp, world.enemyBot.def.stats.maxHp);
  advance(world, 0.1);
  assert.ok(world.enemyBot.hp < world.enemyBot.def.stats.maxHp);
  assert.equal(wave.hitIds.size, 1);
  const hp = world.enemyBot.hp;
  advance(world, 0.5);
  assert.equal(world.projectiles.length, 0);
  assert.ok(Math.abs(wave.traveled - 450 * (225 / 325)) < 1e-8);
  assert.ok(world.enemyBot.hp >= hp);
});

test('Annalita W starts after 0.4s with a shared scaled aura radius', () => {
  const world = setup('annalita', 150);
  castAbility(world, world.player, 'W', { x: 1075, y: 1800 });
  advance(world, 0.39);
  assert.equal(world.zones.length, 0);
  assert.equal(hasStatus(world.player, 'msBonus'), false);
  advance(world, 0.01);
  assert.equal(world.zones[0].radius, 170 * (225 / 325));
  assert.equal(world.zones[0].auraRadius, 170 * (225 / 325));
  assert.equal(hasStatus(world.player, 'msBonus'), true);
  assert.equal(hasStatus(world.enemyBot, 'slow'), true);
});

test('Annalita E targets one unit after 0.52s and rejects targets beyond the scaled range', () => {
  const world = setup('annalita', 300 * (225 / 325));
  const bystander = createMinion('melee', 'red');
  bystander.x = 1150; bystander.y = 1800;
  world.minions.push(bystander);
  const hp = bystander.hp;
  castAbility(world, world.player, 'E', { targetId: world.enemyBot.id });
  advance(world, 0.51);
  assert.equal(world.projectiles.length, 0);
  advance(world, 0.01);
  assert.equal(world.projectiles[0].targetId, world.enemyBot.id);
  advance(world, 0.3);
  assert.ok(world.enemyBot.hp < world.enemyBot.def.stats.maxHp);
  // The minion may move/attack but is never struck by E on its way to the selected champion.
  assert.equal(bystander.hp, hp);
  const far = setup('annalita', 400 * (225 / 325) + 0.01);
  assert.equal(castAbility(far, far.player, 'E', { targetId: far.enemyBot.id }).reason, 'out_of_range');
});

test('Annalita R applies stasis only at 0.48s', () => {
  const world = setup('annalita', 200);
  castAbility(world, world.player, 'R', { targetId: world.enemyBot.id });
  advance(world, 0.47);
  assert.equal(hasStatus(world.enemyBot, 'stasis'), false);
  advance(world, 0.01);
  assert.equal(hasStatus(world.enemyBot, 'stasis'), true);
});

test('Slayther W range buff is consumed by the empowered hit and expires correctly', () => {
  const world = setup('slayther', 160 * (110 / 155));
  assert.equal(computeUnitStats(world.player).attackRange, 110);
  assert.equal(tryBasicAttack(world, world.player, world.enemyBot), false);
  castAbility(world, world.player, 'W');
  advance(world, 0.16);
  assert.equal(computeUnitStats(world.player).attackRange, 165 * (110 / 155));
  assert.equal(tryBasicAttack(world, world.player, world.enemyBot), true);
  advance(world, 0.36);
  assert.equal(computeUnitStats(world.player).attackRange, 110);
  const expiry = setup('slayther', 160 * (110 / 155));
  castAbility(expiry, expiry.player, 'W');
  advance(expiry, 5.21);
  assert.equal(computeUnitStats(expiry.player).attackRange, 110);
});

test('Slayther Q/E/R wait before applying their effects', () => {
  for (const [slot, delay] of [['Q', 0.6], ['E', 0.4], ['R', 0.52]]) {
    const world = setup('slayther', 100);
    castAbility(world, world.player, slot, { targetId: world.enemyBot.id });
    advance(world, delay - 0.01);
    assert.equal(world.enemyBot.hp, world.enemyBot.def.stats.maxHp);
    assert.equal(hasStatus(world.enemyBot, 'armorShred'), false);
    assert.equal(world.player.activeLeap, null);
    advance(world, 0.01);
    if (slot === 'Q') assert.ok(world.enemyBot.hp < world.enemyBot.def.stats.maxHp);
    if (slot === 'E') assert.equal(hasStatus(world.enemyBot, 'armorShred'), true);
    if (slot === 'R') assert.ok(world.player.activeLeap);
  }
});

test('drawing ratio, new movement speeds and attack ranges match the requested values', () => {
  assert.equal(TURRET_DRAW_HEIGHT, 200);
  assert.equal(getChampionDrawHeight('slayther'), 125);
  assert.equal(getChampionDrawHeight('annalita'), 116.5);
  assert.equal(getChampionDrawHeight('reeva'), 114);
  for (const [id, range, speed] of [['annalita', 225, 285], ['slayther', 110, 280], ['reeva', 240, 290]]) {
    const world = setup(id);
    const stats = computeUnitStats(world.player);
    assert.equal(stats.attackRange, range);
    assert.equal(stats.moveSpeed, speed);
  }
});

test('targeted casts fizzle if the target dies or leaves range, without charging twice', () => {
  for (const invalid of ['dead', 'range']) {
    const world = setup('annalita', 300 * (225 / 325));
    const mana = world.player.mana;
    const cost = world.player.def.abilities.E.cost[0];
    assert.equal(castAbility(world, world.player, 'E', { targetId: world.enemyBot.id }).ok, true);
    assert.equal(castAbility(world, world.player, 'E', { targetId: world.enemyBot.id }).ok, false);
    assert.equal(world.player.mana, mana - cost);
    advance(world, 0.3);
    if (invalid === 'dead') dealDamage(world, world.player, world.enemyBot, 99999, 'true');
    else world.enemyBot.x = 1500;
    advance(world, 0.4);
    assert.equal(world.projectiles.length, 0);
    assert.equal(world.player.pendingAction, null);
  }
});

test('all Reeva abilities use their default windups and new ranges', () => {
  for (const [slot, delay] of [['Q', 0.28], ['W', 0.28], ['E', 0.16], ['R', 0.4]]) {
    const world = setup('reeva', 100);
    castAbility(world, world.player, slot, { targetId: world.enemyBot.id, x: 1100, y: 1800 });
    advance(world, delay - 0.01);
    assert.equal(world.projectiles.length, 0);
    assert.equal(world.zones.length, 0);
    assert.equal(hasStatus(world.player, 'reevaE'), false);
    assert.equal(world.enemyBot.hp, world.enemyBot.def.stats.maxHp);
    advance(world, 0.01);
    if (slot === 'Q') assert.equal(world.projectiles[0].abilityKey, 'reeva_Q');
    if (slot === 'W') assert.equal(world.zones[0].radius, 190 * (240 / 350));
    if (slot === 'E') {
      const buff = world.player.effects.find((effect) => effect.type === 'reevaE');
      assert.equal(buff.pierceLength, 150 * (240 / 350));
      assert.equal(buff.pierceWidth, 70 * (240 / 350));
    }
    if (slot === 'R') assert.ok(world.enemyBot.hp < world.enemyBot.def.stats.maxHp);
  }
  const world = setup('reeva', 240.01);
  assert.equal(castAbility(world, world.player, 'Q', { targetId: world.enemyBot.id }).ok, false);
});

test('new cast boundaries and exact wave lifespan are respected', () => {
  const world = setup('slayther', 180 * (110 / 155) + 0.01);
  assert.equal(castAbility(world, world.player, 'R', { targetId: world.enemyBot.id }).ok, false);
  const q = setup();
  castAbility(q, q.player, 'Q', { x: 1010, y: 1800 });
  advance(q, 0.4);
  assert.equal(q.projectiles[0].traveled, 0);
  advance(q, 0.99);
  assert.equal(q.projectiles.length, 1);
  advance(q, 0.01);
  assert.equal(q.projectiles.length, 0);
});
