import { WORLD_SIZE } from '../src/data/map-config.js';
// Translate legacy combat fixtures onto the centerline of the extended map.
const MAP_SHIFT = (WORLD_SIZE - 2800) / 2;
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { createMinion } from '../src/engine/entities.js';
import { updateMinionsAI, updateTurretsAI } from '../src/engine/ai.js';
import { dealDamage, tryBasicAttack, updateProjectiles } from '../src/engine/combat.js';
import { LANE_COMBAT_RANGE, TURRET_ATTACK_RANGE } from '../src/data/constants.js';
import { CHAMPION_ACTION_ROWS, CHAMPION_ATLAS_GUIDES, CHAMPION_FRAME_COUNT, championActionPhase } from '../src/render/champion-animation.js';

function setup(type = 'melee') {
  const world = new GameWorld({ playerChampionId: 'annalita', enemyChampionId: 'slayther' });
  world.player.x = 1400 + MAP_SHIFT; world.player.y = 1400 + MAP_SHIFT;
  world.enemyBot.x = 1600 + MAP_SHIFT; world.enemyBot.y = 1400 + MAP_SHIFT;
  const minion = createMinion(type, 'blue');
  Object.assign(minion, { x: 1400 + MAP_SHIFT, y: 1400 + MAP_SHIFT, attackCooldown: 10 });
  const enemy = createMinion('caster', 'red');
  Object.assign(enemy, { x: 1700 + MAP_SHIFT, y: 1400 + MAP_SHIFT, attackCooldown: 10, effects: [{ type: 'stun', remaining: 99 }] });
  world.minions = [minion, enemy];
  const structure = world.structures.find(s => s.team === 'red' && s.structureKind === 'turret');
  Object.assign(structure, { x: 1550 + MAP_SHIFT, y: 1400 + MAP_SHIFT, requiresId: null, attackCooldown: 10 });
  world.structures = [structure];
  return { world, minion, enemy, structure };
}

for (const type of ['melee', 'caster', 'siege']) {
  test(type + ' prioritizes minions, structures, then champions and switches to arriving higher priorities', () => {
    const { world, minion, enemy, structure } = setup(type);
    updateMinionsAI(world, 0);
    assert.equal(minion.attackTargetId, enemy.id);
    enemy.x = 1780.01 + MAP_SHIFT;
    updateMinionsAI(world, 0);
    assert.equal(minion.attackTargetId, structure.id);
    structure.x = 1780.01 + MAP_SHIFT;
    updateMinionsAI(world, 0);
    assert.equal(minion.attackTargetId, world.enemyBot.id);
    enemy.x = 1780 + MAP_SHIFT;
    updateMinionsAI(world, 0);
    assert.equal(minion.attackTargetId, enemy.id);
  });

  test(type + ' protects allied champions at 325, clears beyond 325 and does not retain stale aggro on return', () => {
    const { world, minion, enemy } = setup(type);
    world.enemyBot.x = minion.x + 325;
    dealDamage(world, world.enemyBot, world.player, 10, 'physical');
    assert.equal(minion.championAggroId, world.enemyBot.id);
    updateMinionsAI(world, 0);
    assert.equal(minion.attackTargetId, world.enemyBot.id);
    world.enemyBot.x += 0.01;
    updateMinionsAI(world, 0);
    assert.equal(minion.championAggroId, null);
    assert.equal(minion.attackTargetId, enemy.id);
    world.enemyBot.x = minion.x + 200;
    updateMinionsAI(world, 0);
    assert.equal(minion.attackTargetId, enemy.id);
  });
}

test('champion basic attack triggers defense on windup and replaces a pending minion attack', () => {
  const { world, minion, enemy } = setup('caster');
  world.enemyBot.x = 1500 + MAP_SHIFT;
  enemy.x = 1600 + MAP_SHIFT;
  minion.attackCooldown = 0;
  assert.equal(tryBasicAttack(world, minion, enemy), true);
  assert.equal(minion.pendingAction.targetId, enemy.id);
  assert.equal(tryBasicAttack(world, world.enemyBot, world.player), true);
  assert.equal(minion.championAggroId, world.enemyBot.id);
  assert.equal(minion.pendingAction, null);
});

test('defense ignores out-of-range aggressors, friendly hits, minion attacks and untargetable/dead aggressors', () => {
  const { world, minion, enemy } = setup();
  world.enemyBot.x = 1780.01 + MAP_SHIFT;
  dealDamage(world, world.enemyBot, world.player, 10, 'physical');
  assert.equal(minion.championAggroId ?? null, null);
  dealDamage(world, enemy, world.player, 10, 'physical');
  assert.equal(minion.championAggroId ?? null, null);
  dealDamage(world, world.player, world.player, 10, 'physical');
  assert.equal(minion.championAggroId ?? null, null);
  world.enemyBot.x = 1600 + MAP_SHIFT;
  dealDamage(world, world.enemyBot, world.player, 10, 'physical');
  world.enemyBot.alive = false;
  updateMinionsAI(world, 0);
  assert.equal(minion.championAggroId, null);
  assert.equal(minion.attackTargetId, enemy.id);
  world.enemyBot.alive = true;
  world.enemyBot.effects = [{ type: 'stasis', remaining: 2 }];
  minion.championAggroId = world.enemyBot.id;
  updateMinionsAI(world, 0);
  assert.equal(minion.championAggroId, null);
});

test('all turrets acquire at 400 and refuse targets outside that center-to-center range', () => {
  assert.equal(LANE_COMBAT_RANGE, 380);
  assert.equal(TURRET_ATTACK_RANGE, 400);
  const world = new GameWorld({ playerChampionId: 'annalita', enemyChampionId: 'slayther' });
  assert.ok(world.structures.filter(s => s.structureKind === 'turret').every(s => s.attackRange === 400));
  const turret = world.structures.find(s => s.team === 'red' && s.structureKind === 'turret');
  world.structures = [turret]; world.minions = [];
  turret.attackCooldown = 10;
  world.player.x = turret.x + 400; world.player.y = turret.y;
  updateTurretsAI(world, 0);
  assert.equal(turret.attackTargetId, world.player.id);
  world.player.x += 0.01;
  updateTurretsAI(world, 0);
  assert.equal(turret.attackTargetId, null);
});

test('ten-frame champion clips have distinct rows and release stays after windup', () => {
  assert.equal(CHAMPION_FRAME_COUNT, 10);
  assert.deepEqual(Object.values(CHAMPION_ACTION_ROWS), [0,1,2,3,4,5,6,7,8,9]);
  for (const guide of Object.values(CHAMPION_ATLAS_GUIDES)) {
    assert.equal(guide.rows.length, 11);
    assert.ok(guide.rows.every((v,i) => !i || v > guide.rows[i-1]));
  }
  assert.equal(championActionPhase('windup', 0, 0.4), 0);
  assert.equal(championActionPhase('windup', 0.4, 0.4), 4);
  assert.equal(championActionPhase('release', 0, 0.25), 5);
  assert.equal(championActionPhase('release', 0.25, 0.25), 9);
});

test('turret locks for .75 seconds and consecutive champion shots climb from 100% to 310%', () => {
  const {world, structure:t} = setup();
  world.minions = [];
  updateTurretsAI(world,0);
  function aim(time) {world.elapsedTime=time;updateTurretsAI(world,0);}
  t.attackCooldown=0;
  aim(.749);assert.equal(world.projectiles.length,0);
  for (let i=0;i<8;i++) {
    t.attackCooldown=0;
    aim(.75+i/.833);
    assert.equal(world.projectiles.length,i+1);
    const shot=world.projectiles.at(-1);
    assert.ok(Math.abs(shot.damage - 185*(1+.35*Math.min(6,i)))<1e-7);
    assert.equal(t.attackCooldown,1/.833);
  }
  world.player.x = t.x+401; aim(11);
  assert.equal(t.lockChampionId,null);
  world.player.x = t.x+399;t.attackCooldown=0;aim(12);aim(12.749);
  assert.equal(world.projectiles.length,8);
  aim(12.75);assert.equal(world.projectiles.at(-1).damage,185);
});

test('turret defense checks living hostile minions and both champions must be inside to draw aggro', () => {
  const {world,structure:t,minion} = setup();
  world.minions=[minion];
  updateTurretsAI(world,0);
  assert.equal(t.attackTargetId,minion.id);
  world.enemyBot.x=t.x+401;
  dealDamage(world,world.player,world.enemyBot,1,'true');
  assert.equal(t.forcedTargetId,null);
  world.enemyBot.x=t.x+400;
  dealDamage(world,world.player,world.enemyBot,1,'true');
  updateTurretsAI(world,0);
  assert.equal(t.lockChampionId,world.player.id);
  minion.x=t.x+400;minion.y=t.y;
  assert.equal(dealDamage(world,world.player,t,100,'true'),100);
  minion.x+=.01;
  assert.equal(dealDamage(world,world.player,t,100,'true'),33);
  minion.x=t.x;minion.alive=false;
  assert.equal(dealDamage(world,world.player,t,100,'true'),33);
  world.enemyBot.level=18; updateTurretsAI(world,0);
  assert.equal(t.attackDamage,315);
  world.champions.push({...world.enemyBot,id:'other',level:1});
  updateTurretsAI(world,0); assert.equal(t.attackDamage,250);
});

for (const team of ['blue','red']) {
  test(team+' turret flashes once at the moving victim on contact, without altering the shot',()=>{
    const {world,structure:t,minion}=setup();
    t.team=team;
    t.attackCooldown=0;
    const victim=team==='red'?world.player:minion;
    victim.team=team==='red'?'blue':'red';
    const hp=victim.hp;
    const impacts=()=>world.vfx.filter(v=>v.type==='impact' && v.style==='turret');
    assert.ok(tryBasicAttack(world,t,victim));
    const [shot]=world.projectiles;
    assert.equal(shot.radius,12);
    assert.equal(shot.speed,920);
    assert.equal(shot.damage,185);
    world.elapsedTime=.05;
    updateProjectiles(world,.05);
    assert.equal(impacts().length,0);
    assert.equal(victim.hp,hp);
    victim.y+=25;
    world.elapsedTime=.25;
    updateProjectiles(world,.2);
    assert.ok(victim.hp<hp);
    assert.equal(impacts().length,1);
    const [flash]=impacts();
    assert.deepEqual([flash.x,flash.y,flash.team,flash.targetKind],[victim.x,victim.y,team,victim.kind]);
    const after=victim.hp;
    world.elapsedTime+=.4;
    updateProjectiles(world,.4);
    world.updateVfx(.4);
    assert.equal(impacts().length,0);
    assert.equal(victim.hp,after);
  });
}
