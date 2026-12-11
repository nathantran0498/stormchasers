import { WORLD_SIZE } from '../src/data/map-config.js';
// Translate legacy combat fixtures onto the centerline of the extended map.
const MAP_SHIFT = (WORLD_SIZE - 2800) / 2;
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { createMinion } from '../src/engine/entities.js';
import { tryBasicAttack, updateBasicAttackWindups } from '../src/engine/combat.js';
import { updateBotChampionsAI } from '../src/engine/ai.js';
import { computeUnitStats } from '../src/engine/stats.js';
import { applyTimedEffect } from '../src/engine/status-effects.js';
import { resolveSpriteFacing } from '../src/render/sprite-direction.js';
import { describeAbility } from '../src/ui/ability-description.js';

test('sprite mirroring retains direction near vertical movement but allows deliberate turns', () => {
  let direction = 1;
  for (let i = 0; i < 100; i++) {
    direction = resolveSpriteFacing(Math.PI / 2 + Math.sin(i) * 0.08, direction);
    assert.equal(direction, 1);
  }
  direction = resolveSpriteFacing(Math.PI, direction);
  assert.equal(direction, -1);
  for (let i = 0; i < 100; i++) {
    direction = resolveSpriteFacing(-Math.PI / 2 + Math.sin(i) * 0.08, direction);
    assert.equal(direction, -1);
  }
  assert.equal(resolveSpriteFacing(0, direction), 1);
});

test('ranged bot maintains aim toward its opponent during backward movement', () => {
  const world = new GameWorld({ playerChampionId: 'slayther', enemyChampionId: 'reeva' });
  world.structures = [];
  world.player.x = 1500 + MAP_SHIFT; world.player.y = 1300 + MAP_SHIFT;
  world.enemyBot.x = 1580 + MAP_SHIFT; world.enemyBot.y = 1220 + MAP_SHIFT;
  world.enemyBot.skillPoints = 0;
  world.enemyBot.cooldowns = { Q: 99, W: 99, E: 99, R: 99 };
  world.enemyBot.attackCooldown = 1;
  const start = { x: world.enemyBot.x, y: world.enemyBot.y };
  for (let i = 0; i < 20; i++) {
    updateBotChampionsAI(world, 0.016);
    assert.ok(Math.cos(world.enemyBot.facing) < 0);
  }
  assert.ok(world.enemyBot.x > start.x);
  assert.ok(world.enemyBot.y < start.y);
});

test('low-health retreat has a recovery threshold instead of oscillating at 25%', () => {
  const world = new GameWorld({ playerChampionId: 'slayther', enemyChampionId: 'reeva' });
  world.structures = [];
  const bot = world.enemyBot;
  bot.x = 1600 + MAP_SHIFT; bot.y = 1200 + MAP_SHIFT;
  const maximum = computeUnitStats(bot).maxHp;
  // A nearby opponent makes retreat on foot necessary.
  world.player.x = bot.x + 350; world.player.y = bot.y;
  bot.hp = maximum * 0.249;
  updateBotChampionsAI(world, 0.016);
  assert.equal(bot.retreating, true);
  bot.hp = maximum * 0.251;
  updateBotChampionsAI(world, 0.016);
  assert.equal(bot.retreating, true);
  bot.hp = maximum * 0.56;
  updateBotChampionsAI(world, 0.016);
  assert.equal(bot.retreating, false);
});

test('minion windups release the attack and projectile at the correct animation phase', () => {
  for (const type of ['melee', 'caster']) {
    const world = new GameWorld({ playerChampionId: 'annalita', enemyChampionId: 'slayther' });
    const minion = createMinion(type, 'blue');
    minion.x = 1400 + MAP_SHIFT; minion.y = 1400 + MAP_SHIFT;
    world.enemyBot.x = 1450 + MAP_SHIFT; world.enemyBot.y = 1400 + MAP_SHIFT;
    world.minions = [minion];
    const target = world.enemyBot;
    const hp = target.hp;
    assert.equal(tryBasicAttack(world, minion, target), true);
    assert.equal(minion.visualEvent.phase, 'windup');
    assert.equal(target.hp, hp);
    world.elapsedTime = minion.attackWindup - 0.001;
    updateBasicAttackWindups(world);
    assert.equal(target.hp, hp);
    assert.equal(world.projectiles.length, 0);
    world.elapsedTime = minion.attackWindup;
    updateBasicAttackWindups(world);
    assert.equal(minion.visualEvent.phase, 'release');
    assert.equal(minion.pendingAction, null);
    if (type === 'melee') {
      assert.ok(target.hp < hp);
      assert.ok(world.vfx.some(effect => effect.type === 'slash'));
    } else {
      assert.equal(world.projectiles.length, 1);
      assert.equal(world.projectiles[0].ownerId, minion.id);
    }
  }
});

test('a stunned minion cannot start or finish an attack', () => {
  const world = new GameWorld({ playerChampionId: 'annalita', enemyChampionId: 'slayther' });
  const minion = createMinion('caster', 'blue');
  world.minions = [minion];
  minion.x = world.enemyBot.x - 50;
  minion.y = world.enemyBot.y;
  tryBasicAttack(world, minion, world.enemyBot);
  applyTimedEffect(minion, { type: 'stun', remaining: 1 });
  world.elapsedTime = 1;
  updateBasicAttackWindups(world);
  assert.equal(world.projectiles.length, 0);
  assert.equal(tryBasicAttack(world, minion, world.enemyBot), false);
});

test('both minion types are slower than every champion base speed', () => {
  const slowestChampion = 280;
  assert.equal(createMinion('melee', 'blue').moveSpeed, 235);
  assert.equal(createMinion('caster', 'red').moveSpeed, 225);
  assert.ok(createMinion('melee', 'blue').moveSpeed < slowestChampion);
  assert.ok(createMinion('caster', 'red').moveSpeed < slowestChampion);
});

test('player descriptions retain computed damage while omitting cast timing and added range metadata', () => {
  for (const id of ['annalita', 'slayther', 'reeva']) {
    const world = new GameWorld({ playerChampionId: id, enemyChampionId: 'slayther' });
    for (const slot of ['P', 'Q', 'W', 'E', 'R']) {
      const text = describeAbility(world.player, slot);
      assert.doesNotMatch(text, /windup|cast time|Range \d|Radius \d|\bAD\b|\bAP\b|NaN|undefined/i);
    }
  }
  const world = new GameWorld({ playerChampionId: 'annalita', enemyChampionId: 'slayther' });
  assert.match(describeAbility(world.player, 'Q'), /70 magic damage/);
  assert.match(describeAbility(world.player, 'Q'), /30\.0%/);
});

test('each minion type uses its configured attack interval', () => {
  const world = new GameWorld({ playerChampionId: 'annalita', enemyChampionId: 'slayther' });
  for (const [type, speed] of [['melee', 0.73], ['caster', 0.6], ['siege', 0.5]]) {
    const minion = createMinion(type, 'blue');
    minion.x = world.enemyBot.x - 50;
    minion.y = world.enemyBot.y;
    world.minions.push(minion);
    assert.equal(minion.attackSpeed, speed);
    assert.equal(tryBasicAttack(world, minion, world.enemyBot), true);
    assert.equal(minion.attackCooldown, 1 / speed);
  }
  assert.ok(createMinion('melee', 'blue').attackSpeed > createMinion('caster', 'blue').attackSpeed);
});
