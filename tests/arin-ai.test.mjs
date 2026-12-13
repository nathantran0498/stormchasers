import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { updateBotChampionsAI } from '../src/engine/ai.js';
import { createMinion } from '../src/engine/entities.js';
import { lanePoint } from '../src/data/map-config.js';
import { dealDamage } from '../src/engine/combat.js';

function setup(distance, ranks={}) {
  const w = new GameWorld({playerChampionId:'annalita',enemyChampionId:'arin'});
  w.structures = [];
  Object.assign(w.enemyBot,lanePoint(.5),{skillPoints:0});
  Object.assign(w.enemyBot.ranks,ranks);
  Object.assign(w.player,{x:w.enemyBot.x+distance,y:w.enemyBot.y});
  return w;
}
const decide = w=>updateBotChampionsAI(w,.04);

test('Arin targets the champion with Q through a minion wave',()=>{
  const w=setup(230,{Q:1,W:1}), b=w.enemyBot;
  const blocker=createMinion('melee','blue');
  Object.assign(blocker,{x:b.x+100,y:b.y});
  w.minions.push(blocker);
  decide(w);
  assert.equal(b.pendingAction?.slot,'Q');
  assert.equal(b.pendingAction.payload.targetId,w.player.id);
  assert.equal(b.cooldowns.W,0);
});

test('Arin holds a blocked chain and leads a moving champion when the lane clears',()=>{
  const w=setup(230,{W:1}), b=w.enemyBot;
  const blocker=createMinion('melee','blue');
  Object.assign(blocker,{x:b.x+100,y:b.y}); w.minions.push(blocker);
  decide(w);
  assert.equal(b.cooldowns.W,0);
  blocker.alive=false;
  w.elapsedTime+=.04; w.player.y+=4;
  decide(w);
  assert.equal(b.pendingAction?.slot,'W');
  assert.ok(b.pendingAction.payload.y>w.player.y);
});

test('Arin uses a melee attack to detonate her mark and preserves W',()=>{
  const w=setup(100,{W:1,Q:1,R:1});
  w.player.effects.push({type:'kunaiMark',tag:w.enemyBot.id,remaining:2,damage:70,speed:.1});
  decide(w);
  assert.equal(w.enemyBot.pendingAction?.kind,'attack');
  assert.equal(w.enemyBot.cooldowns.W,0);
});

test('Arin swaps through the target even after her shadow has passed it',()=>{
  const w=setup(140,{E:1}), b=w.enemyBot, x=b.x;
  b.phantom={x:x+260,y:b.y}; b.cooldowns.E=8;
  decide(w);
  assert.equal(b.x,x+260);
  assert.ok(!b.phantom);
});

test('Arin chooses a lethal R above 55% health and rejects a fatal turret landing',()=>{
  for(const [rank,turret] of [[1,false],[2,false],[3,false],[3,true]]){
    const w=setup(230,{R:rank}), b=w.enemyBot;
    w.player.hp=w.player.def.stats.maxHp*.6;
    if(turret){
      const t=new GameWorld({playerChampionId:'annalita',enemyChampionId:'arin'}).structures.find(s=>s.id==='blue_outer_turret');
      Object.assign(t,{x:b.x+325,y:b.y,attackDamage:315,lockChampionId:b.id,consecutiveShots:5});
      w.structures.push(t);
    }
    decide(w);
    assert.equal(b.pendingAction?.slot==='R',rank===3 && !turret);
  }
});

test('Arin sends a defensive shadow home and swaps once it opens distance',()=>{
  const w=setup(-180,{E:1}), b=w.enemyBot;
  b.hp=90; decide(w);
  assert.equal(b.pendingAction?.slot,'E');
  assert.ok(b.pendingAction.payload.y<b.y);
  b.pendingAction=null;
  b.phantom={x:b.x+180,y:b.y-180};
  decide(w);
  assert.ok(!b.phantom);
});

test('damage during approaches advances the matchup defense purchase ahead of AP',()=>{
  for(const punished of [false,true]){
    const w=new GameWorld({playerChampionId:'annalita',enemyChampionId:'arin'}), b=w.enemyBot;
    Object.assign(w.player,{x:b.x+100,y:b.y});
    decide(w);
    if(punished)dealDamage(w,w.player,b,250,'true');
    b.gold=500; decide(w);
    assert.deepEqual(b.inventory,['amore',punished?'cloak':'tome']);
  }
});
