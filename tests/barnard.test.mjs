import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { castAbility,updateAbilityCasts } from '../src/engine/ability-system.js';
import { dealDamage } from '../src/engine/combat.js';
import { applyTimedEffect } from '../src/engine/status-effects.js';
import { createChampion,createMinion } from '../src/engine/entities.js';
import { computeUnitStats } from '../src/engine/stats.js';
import { lanePoint } from '../src/data/map-config.js';

function setup() {
  const world=new GameWorld({playerChampionId:'barnard',enemyChampionId:'reeva'});
  const c=world.player,target=world.enemyBot, ally=createChampion(target.def,c.team);
  const pos=lanePoint(.5);
  Object.assign(c,pos,{ranks:{Q:1,W:1,E:1,R:1},mana:500});
  Object.assign(target,{x:c.x+160,y:c.y,isPlayer:true});
  Object.assign(ally,{x:c.x+90,y:c.y,isPlayer:true});
  world.champions.push(ally);
  return {world,c,target,ally};
}

test('Fortified Strike counts basic hits and Reciprocate empowers just one hit',()=>{
  const {world,c,target}=setup();
  for(let i=0;i<3;i++) dealDamage(world,c,target,1,'true',{basic:true});
  dealDamage(world,c,target,1,'magic');
  const hp=target.hp;
  assert.equal(c.fortifiedHits,3);
  assert.ok(castAbility(world,c,'E',target).ok);
  world.elapsedTime+=.11;updateAbilityCasts(world);
  dealDamage(world,c,target,1,'true',{basic:true});
  assert.equal(c.fortifiedHits,0);
  assert.ok(target.hp<hp-20);
  assert.equal(target.effects.find(e=>e.type==='stun').remaining,1.5);
  assert.ok(!c.effects.some(e=>e.type==='reciprocate'));
});

test('Amulet passes minions and only an allied champion basic attack consumes the mark',()=>{
  const {world,c,target,ally}=setup();
  const m=createMinion('melee',target.team);
  Object.assign(m,{x:c.x+60,y:c.y});world.minions.push(m);
  assert.ok(castAbility(world,c,'Q',target).ok);
  for(let i=0;i<15;i++)world.step(.05);
  assert.ok(target.effects.some(e=>e.type==='blight'));
  dealDamage(world,ally,target,1,'magic');
  assert.ok(target.effects.some(e=>e.type==='blight'));
  const hp=target.hp;
  dealDamage(world,ally,target,1,'true',{basic:true});
  assert.ok(target.hp<hp-10);
  assert.ok(!target.effects.some(e=>e.type==='blight'));
});

test('Innate Strength requires a teammate and Cleanse releases both champions immediately',()=>{
  const {world,c,target,ally}=setup();
  for(const u of [c,target]) assert.ok(!castAbility(world,c,'W',{targetId:u.id}).ok);
  const ar=computeUnitStats(ally).armor;
  assert.ok(castAbility(world,c,'W',{targetId:ally.id}).ok);
  for(let i=0;i<10;i++)world.step(.05);
  assert.ok(computeUnitStats(ally).armor>ar+20);
  for(const u of [ally,c]) applyTimedEffect(u,{type:'stun',tag:'test',remaining:4});
  assert.ok(castAbility(world,c,'R').ok);
  for(const u of [c,ally]) {
    assert.ok(u.effects.some(e=>e.type==='ccImmune' && e.remaining===2.5));
    applyTimedEffect(u,{type:'root',remaining:2});
    assert.ok(!u.effects.some(e=>['root','stun'].includes(e.type)));
  }
  assert.equal(target.effects.some(e=>e.type==='ccImmune'),false);
});

test('Innate Strength locks an ally in range even if they move away before release',()=>{
  const {world,c,ally}=setup();
  const cast=()=>castAbility(world,c,'W',{targetId:ally.id}).ok;
  ally.x=c.x+c.def.abilities.W.range+80;
  assert.equal(cast(),false);
  ally.x=c.x+100;
  assert.ok(cast());
  ally.x=c.x+c.def.abilities.W.range+80;
  world.elapsedTime=c.pendingAction.releaseAt;
  updateAbilityCasts(world);
  assert.ok(ally.effects.some(e=>e.type==='wardArmor'));
});

test('Barnard shows one contact with distinct basic, fourth, dash and combined visuals',()=>{
  for(const [hits,dash,slot] of [[0,false,'AA'],[3,false,'P'],[0,true,'E'],[3,true,'E']]){
    const {world,c,target}=setup();
    c.fortifiedHits=hits;
    if(dash){
      assert.ok(castAbility(world,c,'E',target).ok);
      world.elapsedTime+=.11;
      updateAbilityCasts(world);
      assert.ok(c.effects.some(e=>e.type==='reciprocate'));
    }
    dealDamage(world,c,target,1,'true',{basic:true});
    const contacts=world.vfx.filter(v=>v.type==='exorcism');
    assert.equal(contacts.length,1);
    const [hit]=contacts;
    assert.equal(hit.slot,slot);
    assert.equal(hit.fortified,hits===3);
    assert.deepEqual([hit.x,hit.y],[target.x,target.y]);
    assert.equal(c.effects.some(e=>e.type==='reciprocate'),false);
  }
});
