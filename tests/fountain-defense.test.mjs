import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { createMinion } from '../src/engine/entities.js';
import { updateFountainDefenses } from '../src/engine/fountain.js';
import { updateTurretsAI } from '../src/engine/ai.js';
import { dealDamage } from '../src/engine/combat.js';

function setup() {
  const world=new GameWorld({playerChampionId:'slayther',enemyChampionId:'reeva'});
  const base=world.fountainDefenses.find(f=>f.team==='red');
  const victim=world.player;
  Object.assign(victim,{x:base.x-base.radius,y:base.y,hp:2000});
  function tick(dt) {
    world.elapsedTime+=dt;
    updateFountainDefenses(world,dt);
  }
  return {world,base,victim,tick};
}

test('both fountains apply 1000 true DPS independent of step size, with a full half second warning',()=>{
  for(const fps of [20,50,59,120]) {
    const {world,victim,tick}=setup();
    const blue=world.fountainDefenses.find(f=>f.team==='blue');
    const enemy=world.enemyBot;
    Object.assign(enemy,{x:blue.x,y:blue.y,hp:2000});
    victim.inventory=['linen','linen','linen'];
    const n=Math.floor(.5*fps);
    for(let i=0;i<n;i++) tick(1/fps);
    assert.equal(victim.hp,2000);
    for(let i=n;i<fps;i++) tick(1/fps);
    tick(.5);
    for(const c of [victim,enemy]) assert.ok(Math.abs(c.hp-1000)<1e-6);
  }
});

test('independent locks release on exit, death or untargetability and never hit friends',()=>{
  const {world,base,victim,tick}=setup();
  const enemy=world.enemyBot;
  const before=enemy.hp;
  tick(.4);
  const m=createMinion('melee','blue');
  Object.assign(m,{x:base.x,y:base.y});
  world.minions.push(m);
  const hp=m.hp;
  tick(.2);
  assert.equal(base.locks.size,2);
  assert.equal(m.hp,hp);
  victim.x-=1;
  tick(.4);
  assert.equal(base.locks.has(victim.id),false);
  assert.ok(Math.abs(m.hp-hp+100)<1e-6);
  victim.x++;
  tick(.45);
  assert.ok(Math.abs(victim.hp-1900)<1e-6);
  assert.equal(base.locks.has(m.id),false);
  victim.effects.push({type:'stasis',remaining:1});
  tick(.2);
  assert.equal(base.locks.size,0);
  assert.equal(enemy.hp,before);
});

test('fountain attributes executions and recent champion kills through normal combat',()=>{
  for(const assisted of [false,true]) {
    const {world,base,victim,tick}=setup();
    victim.hp=50;
    if (assisted) dealDamage(world,world.enemyBot,victim,1,'true');
    tick(.6);
    assert.equal(victim.alive,false);
    assert.equal(world.enemyBot.kills,Number(assisted));
    assert.equal(victim.deathRecap[0].id,assisted?world.enemyBot.id:base.id);
    if (!assisted) assert.equal(victim.deathRecap[0].amounts.Laser,50);
  }
});

test('turret lock starts on acquisition and resets on range exit and reacquisition',()=>{
  const {world,victim}=setup();
  const t=world.structures.find(s=>s.team==='red'&&s.structureKind==='turret');
  Object.assign(victim,{x:t.x-t.attackRange,y:t.y});
  updateTurretsAI(world,0);
  assert.equal(t.lockChampionId,victim.id);
  assert.equal(t.lockReadyAt,.75);
  victim.x-=1;
  updateTurretsAI(world,0);
  assert.equal(t.lockChampionId,null);
  victim.x+=2;
  world.elapsedTime=1;
  updateTurretsAI(world,0);
  assert.equal(t.lockReadyAt,1.75);
});
