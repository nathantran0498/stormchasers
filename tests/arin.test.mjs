import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { castAbility, updateAbilityCasts, onAbilityProjectileHit } from '../src/engine/ability-system.js';
import { dealDamage, updateProjectiles } from '../src/engine/combat.js';
import { updateArinShadows } from '../src/engine/arin.js';
import { computeUnitStats } from '../src/engine/stats.js';
import { lanePoint } from '../src/data/map-config.js';
import { createSave, restoreWorld } from '../src/persistence/save-game.js';

function setup() {
  const w = new GameWorld({playerChampionId:'arin',enemyChampionId:'reeva'});
  Object.assign(w.player,lanePoint(.5),{ranks:{Q:1,W:1,E:1,R:1}});
  Object.assign(w.enemyBot,{x:w.player.x+150,y:w.player.y});
  return w;
}
function release(w,slot) {
  const a=w.player, e=w.enemyBot;
  const payload=slot==='R' ? {targetId:e.id} : {x:e.x,y:e.y};
  assert.equal(castAbility(w,a,slot,payload).ok,true);
  w.elapsedTime+=a.def.abilities[slot].castTime;
  updateAbilityCasts(w);
}

test('Dark Kunai stops at first contact, heals once and detonates only on a follow-up',()=>{
  let w=setup();
  w.player.hp-=100;
  release(w,'Q');
  w=restoreWorld(createSave({name:'Arin Test',avatar:'arin'},w).match);
  w.elapsedTime+=.4;
  updateProjectiles(w,.4,onAbilityProjectileHit);
  assert.equal(w.projectiles.length,0);
  assert.equal(w.player.hp,w.player.def.stats.maxHp-82);
  assert.ok(w.enemyBot.effects.some(e=>e.type==='kunaiMark'));
  const start=w.enemyBot.hp;
  dealDamage(w,w.player,w.enemyBot,10,'true',{basic:true});
  assert.ok(start-w.enemyBot.hp>10);
  assert.equal(w.player.hp,w.player.def.stats.maxHp-82);
  assert.equal(computeUnitStats(w.player).moveSpeed,330);
  assert.ok(!w.enemyBot.effects.some(e=>e.type==='kunaiMark'));
});
test('Kama Chain pulls the victim and slows for one second',()=>{
  const w=setup(), enemy=w.enemyBot, x=enemy.x;
  release(w,'W'); w.elapsedTime+=.3;
  updateProjectiles(w,.3,onAbilityProjectileHit);
  assert.equal(enemy.effects.find(e=>e.type==='slow').remaining,1);
  updateArinShadows(w,.16);
  assert.equal(enemy.x,x-100);
});
test('Phantasmal Strike traverses 400 units in .85 seconds and swaps once on cooldown',()=>{
  const w=setup(), a=w.player, x=a.x, hp=w.enemyBot.hp;
  release(w,'E');
  w.elapsedTime+=.425; updateArinShadows(w,.425);
  assert.equal(a.phantom.x,x+200);
  w.elapsedTime+=.425; updateArinShadows(w,.425);
  assert.equal(a.phantom.x,x+400);
  assert.ok(castAbility(w,a,'E').ok);
  assert.equal(a.x,x+400);
  assert.ok(w.enemyBot.hp<hp);
  assert.equal(castAbility(w,a,'E').ok,false);
});
test('Imminent Peril travels 315 and emits a finisher only on a lethal strike',()=>{
  for (const lethal of [true,false]) {
    const w=setup(), x=w.player.x;
    w.enemyBot.hp=lethal ? 100 : w.enemyBot.hp;
    release(w,'R');
    assert.equal(w.player.x,x+315);
    assert.equal(!w.enemyBot.alive,lethal);
    assert.equal(w.vfx.some(v=>v.style==='finish'),lethal);
  }
});
