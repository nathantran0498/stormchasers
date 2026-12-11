import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { updateBotChampionsAI } from '../src/engine/ai.js';
import { lanePoint } from '../src/data/map-config.js';
import { dist } from '../src/engine/math.js';
import { dealDamage } from '../src/engine/combat.js';

test('each bot buys its starter at the fountain with its own gold', () => {
  for (const [champion, starter] of Object.entries({annalita:'amore', slayther:'oak', reeva:'bow'})) {
    const world = new GameWorld({playerChampionId:'annalita', enemyChampionId:champion});
    updateBotChampionsAI(world, .05);
    assert.deepEqual(world.enemyBot.inventory, [starter]);
    assert.equal(world.enemyBot.gold, 50);
    assert.equal(world.player.gold, 500);
  }
});

test('an injured bot can recall from lane and incoming damage interrupts the channel', () => {
  const world = new GameWorld({playerChampionId:'annalita', enemyChampionId:'reeva'});
  const bot = world.enemyBot;
  Object.assign(bot, lanePoint(.5), {hp:50});
  updateBotChampionsAI(world, .05);
  assert.equal(bot.recallEnd, 8);
  dealDamage(world, world.player, bot, 10, 'true');
  assert.equal(bot.recallEnd, null);
  assert.deepEqual(bot.inventory, []);
});

test('Reeva commits a lethal Q under the outer turret and retreats from the same healthy target', () => {
  for (const lethal of [true,false]) {
    const world = new GameWorld({playerChampionId:'annalita', enemyChampionId:'reeva'});
    const bot = world.enemyBot, turret = world.structures.find(s => s.id === 'blue_outer_turret');
    Object.assign(bot, lanePoint(.41));
    Object.assign(world.player, lanePoint(.36));
    if (lethal) world.player.hp = 15;
    const initial = dist(bot,turret);
    updateBotChampionsAI(world,.05);
    if (lethal) {
      assert.equal(bot.pendingAction?.slot, 'Q');
      assert.equal(bot.pendingAction.payload.targetId, world.player.id);
    } else {
      assert.ok(dist(bot,turret) > initial);
      assert.equal(bot.retreating,true);
    }
  }
});
