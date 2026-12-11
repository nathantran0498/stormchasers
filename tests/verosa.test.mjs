import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { castAbility, updateAbilityCasts } from '../src/engine/ability-system.js';
import { computeUnitStats } from '../src/engine/stats.js';
import { dealDamage } from '../src/engine/combat.js';

function duel(){
  const world=new GameWorld({playerChampionId:'verosa',enemyChampionId:'verosa'});
  const c=world.player, enemy=world.enemyBot;
  Object.assign(c,{mana:2000,level:16,ranks:{Q:1,W:1,E:1,R:1}});
  Object.assign(enemy,{x:c.x+100,y:c.y});
  return {world,c,enemy};
}
function release(world,c,slot,payload={}){
  assert.ok(castAbility(world,c,slot,payload).ok);
  world.elapsedTime=c.pendingAction.releaseAt;
  updateAbilityCasts(world);
}
test('Glory grants armor and an all-damage shield; two fervor auras never reflect recursively',()=>{
  const {world,c,enemy}=duel();
  const armor=computeUnitStats(c).armor;
  c.ranks.W=0;assert.ok(Math.abs(computeUnitStats(c).armor*1.1-armor)<1e-7);c.ranks.W=1;
  release(world,c,'W');
  assert.equal(c.fervorReadyAt,world.elapsedTime+25);
  enemy.effects.push({type:'fervor',remaining:3,pct:.35});
  const hp=enemy.hp, before=c.hp, shield=c.effects.find(e=>e.type==='gloryShield');
  const capacity=shield.amount;
  dealDamage(world,enemy,c,100,'true');
  assert.equal(c.hp,before);assert.ok(enemy.hp<hp);
  assert.equal(shield.amount,capacity-65);
});
test('shield bash stuns, sweep heals only on a champion in front, and the blast waits its full channel',()=>{
  const {world,c,enemy}=duel();
  release(world,c,'Q',{targetId:enemy.id});
  assert.ok(enemy.effects.some(e=>e.type==='stun'));
  c.hp-=150;
  const hp=c.hp;
  release(world,c,'E',{x:c.x-100,y:c.y});assert.equal(c.hp,hp);
  c.cooldowns.E=0;
  release(world,c,'E',enemy);assert.ok(c.hp>hp);
  assert.ok(castAbility(world,c,'R').ok);
  world.elapsedTime+=1.49;updateAbilityCasts(world);
  assert.ok(!enemy.effects.some(e=>e.type==='taunt'));
  world.elapsedTime+=.02;updateAbilityCasts(world);
  assert.ok(enemy.effects.some(e=>e.type==='taunt' && e.sourceId===c.id));
  assert.ok(c.effects.some(e=>e.type==='vanguardGuard'));
});

test('radiant events follow actual shield hits, breaks and champion sweep contacts',()=>{
  const {world,c,enemy}=duel();
  release(world,c,'W');
  const styles=()=>world.vfx.filter(v=>v.type==='radiant').map(v=>v.style);
  assert.ok(!styles().includes('crack'));
  dealDamage(world,enemy,c,10,'true');
  assert.deepEqual(styles(),['deflect','crack']);
  dealDamage(world,enemy,c,350,'true');
  assert.deepEqual(styles().slice(-2),['deflect','break']);
  release(world,c,'E',{x:enemy.x,y:enemy.y});
  const flow=world.vfx.find(v=>v.style==='return');
  assert.equal(flow.sourceId,enemy.id);
  assert.equal(flow.targetId,c.id);
});
