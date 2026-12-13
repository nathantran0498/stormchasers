import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { castAbility, updateAbilityCasts } from '../src/engine/ability-system.js';
import { computeUnitStats, calculateMitigatedDamage } from '../src/engine/stats.js';
import { dealDamage } from '../src/engine/combat.js';
import { lanePoint } from '../src/data/map-config.js';
import { getChampionDrawHeight } from '../assets/sprites/unit-sizes.js';
import { createSave, restoreWorld } from '../src/persistence/save-game.js';
import { getAbilityValues } from '../src/engine/ability-values.js';
import { hasStatus } from '../src/engine/status-effects.js';

function setup(distance=220,id='annalita') {
  const w=new GameWorld({playerChampionId:'antares',enemyChampionId:id});
  Object.assign(w.player,lanePoint(.5),{ranks:{Q:1,W:1,E:1,R:1}});
  Object.assign(w.enemyBot,{x:w.player.x+distance,y:w.player.y,isPlayer:true});
  w.structures=[];return w;
}
function advance(w,secs) { for(let i=0;i<Math.round(secs*100);i++) w.step(.01); }

test('neutral heights and melee range match the approved champion references',()=>{
  const w=setup(100,'slayther');
  assert.equal(getChampionDrawHeight('antares')-getChampionDrawHeight('slayther'),5);
  assert.equal(getChampionDrawHeight('arin'),getChampionDrawHeight('reeva'));
  assert.equal(w.player.def.stats.attackRange,w.enemyBot.def.stats.attackRange);
  assert.equal(w.player.def.stats.moveSpeed,275);
});
test('Spellproof Plate grants total MR for six seconds and starts its tier cooldown on expiration',()=>{
  for(const [level,cd] of [[1,30],[6,25],[11,20],[16,15]]) {
    const w=setup(),p=w.player;p.level=level;
    const mr=computeUnitStats(p).magicResist;
    castAbility(w,p,'E');updateAbilityCasts(w);
    assert.equal(computeUnitStats(p).magicResist,mr*1.3);
    assert.equal(p.plateReadyAt,undefined);
    advance(w,6);assert.ok(Math.abs(p.plateReadyAt-(6+cd))<1e-8);assert.equal(computeUnitStats(p).magicResist,mr);
    p.cooldowns.E=0;castAbility(w,p,'E');updateAbilityCasts(w);
    assert.equal(computeUnitStats(p).magicResist,mr);
  }
});
test('Demonic Armor absorbs post-mitigation magic, preserves physical damage and blocks CC on the breaking hit',()=>{
  const w=setup(),p=w.player,e=w.enemyBot;
  castAbility(w,p,'E');updateAbilityCasts(w);
  const shield=p.effects.find(e=>e.type==='magicShield');
  assert.equal(shield.amount,65+computeUnitStats(p).maxHp*.1);
  const hp=p.hp;
  dealDamage(w,e,p,20,'magic');assert.equal(p.hp,hp);
  const left=shield.amount;dealDamage(w,e,p,20,'physical');assert.equal(shield.amount,left);assert.ok(p.hp<hp);
  shield.amount=1;e.ranks.R=1;castAbility(w,e,'R',{targetId:p.id});advance(w,.3);
  assert.ok(!hasStatus(p,'magicShield'));assert.ok(!hasStatus(p,'stasis'));
});
test('Spearhook releases after windup and pulls both actors to collision before the stun',()=>{
  const w=setup(),p=w.player,e=w.enemyBot,x=p.x,ex=e.x;
  castAbility(w,p,'Q',{x:e.x,y:e.y});advance(w,.54);assert.equal(w.projectiles.length,0);
  advance(w,.01);assert.equal(w.projectiles[0].maxRange,500);
  advance(w,.45);assert.ok(p.x>x+35 && e.x<ex-35);
  assert.ok(hasStatus(e,'stun'));assert.ok(e.hp<e.def.stats.maxHp);
});
test('Tremor reaches the clamped point and only deals damage on landing',()=>{
  const w=setup(530),p=w.player,e=w.enemyBot,x=p.x,hp=e.hp;
  castAbility(w,p,'W',{x:x+600,y:p.y});advance(w,.4);
  assert.equal(e.hp,hp);assert.ok(p.templeLeap);
  advance(w,.29);assert.ok(Math.abs(p.x-x-400)<.01);assert.ok(e.hp<hp);
  assert.ok(hasStatus(e,'slow'));
});
test('Sweeping Storm deals MR-scaled magic damage and slows on landing',()=>{
  const w=setup(),p=w.player,e=w.enemyBot,hp=e.hp;
  castAbility(w,p,'R');advance(w,.55);
  const raw=getAbilityValues(p,'R').damage;
  assert.ok(Math.abs(hp-e.hp-calculateMitigatedDamage(raw,'magic',computeUnitStats(e),computeUnitStats(p)))<.05);
  assert.ok(hasStatus(e,'airborne'));assert.ok(!hasStatus(e,'slow'));
  advance(w,1.24);assert.ok(hasStatus(e,'airborne'));
  advance(w,.01);assert.ok(!hasStatus(e,'airborne'));assert.ok(hasStatus(e,'slow'));
});
test('reloading during Tremor preserves the flight and resolves the landing once',()=>{
  const w=setup(),p=w.player,e=w.enemyBot;
  w.structures=new GameWorld({playerChampionId:'antares',enemyChampionId:'annalita'}).structures;
  e.isPlayer=false;castAbility(w,p,'W',{x:e.x,y:e.y});advance(w,.42);
  assert.ok(p.templeLeap);
  const resumed=restoreWorld(createSave({name:'Temple Test',avatar:'antares'},w).match);
  advance(resumed,.3);
  assert.ok(!resumed.player.templeLeap);
  assert.equal(resumed.vfx.filter(v=>v.type==='templeImpact' && v.slot==='W').length,1);
});

test('Spearhook sparks once on contact, with a second burst only on actual collision',()=>{
  for (const immune of [false,true]) {
    const w=setup(375),p=w.player,e=w.enemyBot,events=[];
    if (immune) e.effects.push({type:'ccImmune',remaining:4});
    const push=w.pushVfx.bind(w);
    w.pushVfx=v=>{ events.push({...v,at:w.elapsedTime});push(v); };
    castAbility(w,p,'Q',{x:e.x,y:e.y});
    advance(w,1.4);
    const hits=events.filter(v=>v.type==='hookContact');
    const collisions=events.filter(v=>v.type==='templeImpact' && v.slot==='Q');
    assert.equal(hits.length,1);
    assert.equal(hits[0].targetId,e.id);
    assert.equal(collisions.length,immune?0:1);
    if (!immune) {
      assert.ok(collisions[0].at>hits[0].at);
      assert.equal(collisions[0].centerX,(p.x+e.x)/2);
    }
  }
});
