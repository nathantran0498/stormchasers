import { WORLD_SIZE } from '../src/data/map-config.js';
// Translate legacy combat fixtures onto the centerline of the extended map.
const MAP_SHIFT = (WORLD_SIZE - 2800) / 2;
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
  world.player.x = 1000 + MAP_SHIFT;
  world.player.y = 1800 + MAP_SHIFT;
  world.player.level = 18;
  world.player.ranks = { Q: 1, W: 1, E: 1, R: 1 };
  world.player.hp = computeUnitStats(world.player).maxHp;
  world.player.mana = 9999;
  world.enemyBot.x = 1000 + MAP_SHIFT + distance;
  world.enemyBot.y = 1800 + MAP_SHIFT;
  world.enemyBot.isPlayer = true;
  return world;
}

function advance(world, seconds) {
  const ticks = Math.round(seconds * 100);
  for (let i = 0; i < ticks; i++) world.step(0.01);
}

test('basic attacks emit only after their configured windups', () => {
  for (const [id, delay, speed] of [['annalita', 0.25, 725], ['slayther', 0.28, 0], ['reeva', 0.27, 1180]]) {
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
    if (command === 'move') world.issuePlayerMove(900 + MAP_SHIFT, 1800 + MAP_SHIFT);
    if (command === 'stop') world.stopPlayerActions();
    if (command === 'switch') {
      const minion = createMinion('melee', 'red');
      minion.x = 1800 + MAP_SHIFT; minion.y = 1000 + MAP_SHIFT;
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
    castAbility(world, world.player, 'W', { x: 1100 + MAP_SHIFT, y: 1700 + MAP_SHIFT });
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

test('Annalita Q travels its fixed distance over 0.785 seconds and hits progressively once', () => {
  const world = setup('annalita', 150);
  castAbility(world, world.player, 'Q', { x: 1001 + MAP_SHIFT, y: 1800 + MAP_SHIFT });
  advance(world, 0.29);
  assert.equal(world.projectiles.length, 0);
  advance(world, 0.01);
  const wave = world.projectiles[0];
  assert.equal(wave.kind, 'frostWave');
  assert.equal(wave.maxRange, 400);
  assert.equal(wave.speed, 400 / .785);
  assert.equal(wave.radius * 2, 95);
  advance(world, 0.2);
  assert.equal(world.enemyBot.hp, world.enemyBot.def.stats.maxHp);
  advance(world, 0.15);
  assert.ok(world.enemyBot.hp < world.enemyBot.def.stats.maxHp);
  assert.equal(wave.hitIds.size, 1);
  const hp = world.enemyBot.hp;
  advance(world, .43);
  world.step(.004);
  assert.ok(world.projectiles.includes(wave));
  world.step(.001);
  assert.equal(world.projectiles.length, 0);
  assert.ok(Math.abs(wave.traveled - 400) < 1e-8);
  assert.ok(world.enemyBot.hp >= hp);
});

test('Annalita W starts after 0.3s with a shared 150-unit aura radius', () => {
  const world = setup('annalita', 150);
  castAbility(world, world.player, 'W', { x: 1075 + MAP_SHIFT, y: 1800 + MAP_SHIFT });
  advance(world, 0.29);
  assert.equal(world.zones.length, 0);
  assert.equal(hasStatus(world.player, 'msBonus'), false);
  advance(world, 0.01);
  assert.equal(world.zones[0].radius, 150);
  assert.equal(world.zones[0].auraRadius, 150);
  assert.equal(hasStatus(world.player, 'msBonus'), true);
  assert.equal(hasStatus(world.enemyBot, 'slow'), true);
});

test('Annalita E targets one unit after 0.3s and rejects targets beyond 310 units', () => {
  const world = setup('annalita', 210);
  const bystander = createMinion('melee', 'red');
  bystander.x = 1150 + MAP_SHIFT; bystander.y = 1800 + MAP_SHIFT;
  world.minions.push(bystander);
  const hp = bystander.hp;
  castAbility(world, world.player, 'E', { targetId: world.enemyBot.id });
  advance(world, 0.29);
  assert.equal(world.projectiles.length, 0);
  advance(world, 0.01);
  assert.equal(world.projectiles[0].targetId, world.enemyBot.id);
  assert.equal(world.projectiles[0].speed, 965);
  advance(world, 0.3);
  assert.ok(world.enemyBot.hp < world.enemyBot.def.stats.maxHp);
  // The minion may move/attack but is never struck by E on its way to the selected champion.
  assert.equal(bystander.hp, hp);
  const far = setup('annalita', 310 + 0.01);
  assert.equal(castAbility(far, far.player, 'E', { targetId: far.enemyBot.id }).reason, 'out_of_range');
});

test('Annalita R applies stasis only at 0.3s', () => {
  const world = setup('annalita', 200);
  castAbility(world, world.player, 'R', { targetId: world.enemyBot.id });
  advance(world, 0.29);
  assert.equal(hasStatus(world.enemyBot, 'stasis'), false);
  advance(world, 0.01);
  assert.equal(hasStatus(world.enemyBot, 'stasis'), true);
});

test('Slayther W range buff is consumed by the empowered hit and expires correctly', () => {
  const world = setup('slayther', 165);
  assert.equal(computeUnitStats(world.player).attackRange, 155);
  assert.equal(tryBasicAttack(world, world.player, world.enemyBot), false);
  castAbility(world, world.player, 'W');
  advance(world, 0.1);
  assert.equal(computeUnitStats(world.player).attackRange, 170);
  assert.equal(tryBasicAttack(world, world.player, world.enemyBot), true);
  advance(world, 0.28);
  assert.equal(computeUnitStats(world.player).attackRange, 155);
  const expiry = setup('slayther', 165);
  castAbility(expiry, expiry.player, 'W');
  advance(expiry, 5.21);
  assert.equal(computeUnitStats(expiry.player).attackRange, 155);
});

test('Slayther Q/E/R wait before applying their effects', () => {
  for (const [slot, delay] of [['Q', 0.75], ['E', 0.27], ['R', 0.5]]) {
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
  assert.equal(TURRET_DRAW_HEIGHT, 285);
  assert.equal(getChampionDrawHeight('slayther'), 125);
  assert.equal(getChampionDrawHeight('annalita'), 116.5);
  assert.equal(getChampionDrawHeight('reeva'), 114);
  for (const [id, range, speed] of [['annalita', 300, 285], ['slayther', 155, 280], ['reeva', 325, 290]]) {
    const world = setup(id);
    const stats = computeUnitStats(world.player);
    assert.equal(stats.attackRange, range);
    assert.equal(stats.moveSpeed, speed);
  }
});

test('targeted shots follow fleeing targets but fizzle on death, without charging twice', () => {
  for (const invalid of ['dead', 'range']) {
    const world = setup('annalita', 210);
    const mana = world.player.mana;
    const cost = world.player.def.abilities.E.cost[0];
    assert.equal(castAbility(world, world.player, 'E', { targetId: world.enemyBot.id }).ok, true);
    assert.equal(castAbility(world, world.player, 'E', { targetId: world.enemyBot.id }).ok, false);
    assert.equal(world.player.mana, mana - cost);
    advance(world, 0.2);
    if (invalid === 'dead') dealDamage(world, world.player, world.enemyBot, 99999, 'true');
    else world.enemyBot.x = 1500 + MAP_SHIFT;
    advance(world, 0.4);
    if (invalid === 'range') {
      assert.equal(world.projectiles[0].targetId, world.enemyBot.id);
      const hp = world.enemyBot.hp;
      advance(world, 0.4);
      assert.ok(world.enemyBot.hp < hp);
    }
    assert.equal(world.projectiles.length, 0);
    assert.equal(world.player.pendingAction, null);
  }
});

test('all Reeva abilities use their default windups and new ranges', () => {
  for (const [slot, delay] of [['Q', 0.27], ['W', 0.3], ['E', 0.1], ['R', 0.3]]) {
    const world = setup('reeva', 100);
    castAbility(world, world.player, slot, { targetId: world.enemyBot.id, x: 1100 + MAP_SHIFT, y: 1800 + MAP_SHIFT });
    advance(world, delay - 0.01);
    assert.equal(world.projectiles.length, 0);
    assert.equal(world.zones.length, 0);
    assert.equal(hasStatus(world.player, 'reevaE'), false);
    assert.equal(world.enemyBot.hp, world.enemyBot.def.stats.maxHp);
    advance(world, 0.01);
    if (slot === 'Q') assert.equal(world.projectiles[0].abilityKey, 'reeva_Q');
    if (slot === 'W') assert.equal(world.zones[0].radius, 135);
    if (slot === 'E') {
      const buff = world.player.effects.find((effect) => effect.type === 'reevaE');
      assert.equal(buff.pierceLength, 175);
      assert.equal(buff.pierceWidth, 55);
    }
    if (slot === 'R') assert.ok(world.enemyBot.hp < world.enemyBot.def.stats.maxHp);
  }
  const world = setup('reeva', 325.01);
  assert.equal(castAbility(world, world.player, 'Q', { targetId: world.enemyBot.id }).ok, false);
});

test('new cast boundaries and exact wave lifespan are respected', () => {
  const world = setup('slayther', 225 + 0.01);
  assert.equal(castAbility(world, world.player, 'R', { targetId: world.enemyBot.id }).ok, false);
  const q = setup();
  castAbility(q, q.player, 'Q', { x: 1010 + MAP_SHIFT, y: 1800 + MAP_SHIFT });
  advance(q, 0.3);
  assert.equal(q.projectiles[0].traveled, 0);
  advance(q, 0.78);
  assert.equal(q.projectiles.length, 1);
  q.step(.005);
  assert.equal(q.projectiles.length, 0);
});

test('Obnoxious Cloud emits one gas jet per affected enemy at release', () => {
  for (const distance of [140, 800]) {
    const world = setup('reeva', distance);
    for (const [team, offset] of [['red', 170], ['blue', 120], ['red', 740]]) {
      const unit = createMinion('caster', team);
      Object.assign(unit, { x: world.player.x, y: world.player.y + offset });
      world.minions.push(unit);
    }
    assert.ok(castAbility(world, world.player, 'R').ok);
    advance(world, .29);
    assert.ok(!world.vfx.some(v => v.abilityKey === 'reeva_R'));
    advance(world, .01);
    const cloud = world.vfx.find(v => v.abilityKey === 'reeva_R');
    assert.equal(cloud.hits.filter(hit => hit.kind === 'minion').length, 1);
    assert.equal(cloud.hits.filter(hit => hit.kind === 'champion').length, Number(distance < 375));
  }
});

test('Slayther can continue and redirect movement during Q and E, then hits from his release position', () => {
  for (const slot of ['Q', 'E']) {
    const world = setup('slayther');
    const {player, enemyBot} = world;
    const start = {x: player.x, y: player.y};
    const ability = player.def.abilities[slot];
    enemyBot.x = start.x + ability.radius + enemyBot.radius + 6;
    world.issuePlayerMove(start.x + 240, start.y);
    assert.ok(castAbility(world, player, slot).ok);
    advance(world, .08);
    assert.ok(player.x > start.x + 6);
    world.issuePlayerMove(start.x + 220, start.y + 60);
    advance(world, ability.castTime - .09);
    assert.ok(player.y > start.y);
    assert.equal(player.pendingAction.slot, slot);
    assert.equal(castAbility(world, player, 'W').ok, false);
    assert.equal(hasStatus(enemyBot, 'armorShred'), false);
    const hp = enemyBot.hp;
    advance(world, .01);
    assert.equal(player.pendingAction, null);
    assert.ok(slot === 'Q' ? enemyBot.hp < hp : hasStatus(enemyBot, 'armorShred'));
  }
});

test('Annalita Q grazes the lateral edge of the 95-unit strip and misses just outside it', () => {
  for (const [offset, expectedHit] of [[-.01, true],[.01, false]]) {
    const world = setup('annalita', 390);
    const {player, enemyBot} = world;
    enemyBot.y = player.y + 47.5 + enemyBot.radius + offset;
    assert.ok(castAbility(world, player, 'Q', {x:player.x+400, y:player.y}).ok);
    advance(world, .3);
    const wave = world.projectiles[0];
    advance(world, .79);
    assert.equal(wave.hitIds.has(enemyBot.id), expectedHit);
  }
});

test('Butchering Leap commits its landing and damage when the marked champion flees', () => {
  for (const fleeDuringWindup of [true,false]) {
    const world = setup('slayther',220);
    const {player,enemyBot:target} = world;
    const landingX = target.x;
    target.hp = 9999;
    assert.ok(castAbility(world,player,'R',{targetId:target.id}).ok);
    if (fleeDuringWindup) target.x += 600;
    advance(world,player.def.abilities.R.castTime);
    assert.ok(player.activeLeap);
    target.x += 600;
    const before = target.hp;
    advance(world,player.def.abilities.R.leapDuration+.05);
    assert.ok(Math.abs(player.x-landingX)<1);
    assert.ok(target.hp < before);
    assert.equal(world.vfx.filter(v=>v.abilityKey==='slayther_R' && v.landing).length,1);
  }
});

test('stunning Slayther during R windup cancels both the leap and the hit', () => {
  const world = setup('slayther',220);
  const {player,enemyBot:target} = world;
  const start = player.x, hp = target.hp;
  assert.ok(castAbility(world,player,'R',{targetId:target.id}).ok);
  applyTimedEffect(player,{type:'stun',remaining:2},target);
  advance(world,1);
  assert.equal(player.x,start);
  assert.equal(target.hp,hp);
  assert.equal(player.activeLeap,null);
});

test('activated basic attack buffs reset the recovery timer only on successful release', () => {
  for (const [hero,slot] of [['slayther','W'],['reeva','E'],['barnard','E'],['ciara','E']]) {
    const world = setup(hero,100), c = world.player;
    const point = {x:c.x+20,y:c.y};
    c.attackCooldown = 2;
    assert.ok(castAbility(world,c,slot,point).ok);
    assert.equal(c.attackCooldown,2);
    advance(world,c.def.abilities[slot].castTime+.01);
    assert.equal(c.attackCooldown,0,hero);
    advance(world,.2);
    assert.ok(tryBasicAttack(world,c,world.enemyBot),hero);
    assert.ok(c.pendingAction.releaseAt > world.elapsedTime);
    const interrupted = setup(hero,100), other = interrupted.player;
    other.attackCooldown = 2;
    assert.ok(castAbility(interrupted,other,slot,point).ok);
    applyTimedEffect(other,{type:'stun',remaining:1},interrupted.enemyBot);
    advance(interrupted,.5);
    assert.ok(other.attackCooldown > 1);
  }
});

test('basic attacks and unit spells check range only when starting the windup', () => {
  for (const [hero, slot] of [['slayther'], ['reeva'], ['verosa','Q'], ['annalita','R'], ['reeva','Q'], ['arin','Q'], ['arin','R']]) {
    const world = setup(hero, 385);
    const {player, enemyBot:target} = world;
    const start = () => slot ? castAbility(world, player, slot, {targetId:target.id}).ok :
      tryBasicAttack(world, player, target);
    assert.equal(start(), false, hero);
    target.x = player.x + 110;
    assert.equal(start(), true, hero);
    const hp = target.hp;
    advance(world, .05);
    target.x = player.x + 550;
    advance(world, 1);
    assert.ok(target.hp < hp, hero);
  }
});

test('a fleeing enemy can still dodge an area attack', () => {
  const world = setup('slayther', 110);
  const hp = world.enemyBot.hp;
  assert.ok(castAbility(world, world.player, 'Q', {}).ok);
  world.enemyBot.x += 450;
  advance(world, 1);
  assert.equal(world.enemyBot.hp, hp);
});

test('minions finish a committed attack after losing sight and aggro', () => {
  for (const type of ['melee','caster','siege']) {
    const world = setup('annalita', 250);
    const minion = createMinion(type, 'blue');
    Object.assign(minion, {x:world.enemyBot.x-100, y:world.enemyBot.y});
    world.minions.push(minion);
    const hp = world.enemyBot.hp;
    assert.ok(tryBasicAttack(world, minion, world.enemyBot));
    world.enemyBot.x += 450;
    advance(world, 1.6);
    assert.ok(world.enemyBot.hp < hp, type);
    assert.equal(minion.attackTargetId, null);
  }
});

test('Icicle Shard shatters once on contact and carries the target height reference', () => {
  const world = setup('annalita', 310);
  const target = world.enemyBot;
  const bursts = () => world.vfx.filter(v => v.type === 'burst' && v.style === 'annalita');
  assert.ok(castAbility(world, world.player, 'E', {targetId:target.id}).ok);
  advance(world, .46);
  assert.equal(bursts().length, 0);
  advance(world, .16);
  assert.equal(bursts().length, 1);
  const [burst] = bursts();
  assert.equal(burst.targetKind, target.kind);
  assert.equal(burst.targetChampion, target.championId);
  assert.equal(burst.x, target.x);
  assert.equal(burst.y, target.y);
});

test('Slayther axe impact tracks the victim and consumes Iron Discipline on contact', () => {
  for (const empowered of [false,true]) {
    const world = setup('slayther',135);
    const {player,enemyBot} = world;
    if (empowered) {
      assert.ok(castAbility(world,player,'W').ok);
      advance(world,.1);
    }
    assert.ok(tryBasicAttack(world,player,enemyBot));
    const impacts = () => world.vfx.filter(v => v.type==='impact' && v.style==='slayther');
    advance(world,.27);
    assert.equal(impacts().length,0);
    assert.equal(hasStatus(player,'slaytherW'),empowered);
    advance(world,.01);
    assert.equal(impacts().length,1);
    const [cut] = impacts();
    assert.equal(cut.empowered,empowered);
    assert.equal(cut.targetChampion,enemyBot.championId);
    assert.deepEqual([cut.x,cut.y],[enemyBot.x,enemyBot.y]);
    assert.equal(hasStatus(player,'slaytherW'),false);
  }
});
