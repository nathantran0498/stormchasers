import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { castAbility, updateAbilityCasts } from '../src/engine/ability-system.js';
import { dealDamage, tryBasicAttack } from '../src/engine/combat.js';
import { computeUnitStats } from '../src/engine/stats.js';
import { createMinion, createChampion } from '../src/engine/entities.js';
import { hasStatus, applyTimedEffect } from '../src/engine/status-effects.js';
import { getChampionDef } from '../src/data/champions/index.js';
import { lanePoint } from '../src/data/map-config.js';
import { contractDamage, updateAscension } from '../src/engine/lucius.js';

function duel(){
  const w=new GameWorld({playerChampionId:'lucius',enemyChampionId:'barnard'});
  const a=w.player,b=w.enemyBot;
  Object.assign(a,lanePoint(.5),{ranks:{Q:1,W:1,E:1,R:1},facing:0});
  Object.assign(b,{x:a.x+135,y:a.y,isPlayer:true,facing:Math.PI});
  w.structures=[];
  const cast=(slot,aim=b)=>{
    assert.ok(castAbility(w,a,slot,slot==='W'?{targetId:b.id}:{x:aim.x,y:aim.y}).ok);
    w.elapsedTime=a.pendingAction.releaseAt;
    updateAbilityCasts(w);
  };
  return {a,b,w,cast};
}

test('Lucius basic timing, manaless stats and one empowered attack after release',()=>{
  const {w,a,b,cast}=duel();
  const stats=computeUnitStats(a);
  assert.equal(stats.attackRange,computeUnitStats(b).attackRange);
  assert.equal(stats.moveSpeed,285);
  assert.equal(stats.maxMana,0);
  cast('W');
  assert.equal(a.mana,0);
  assert.ok(tryBasicAttack(w,a,b));
  assert.ok(Math.abs(a.pendingAction.releaseAt-w.elapsedTime-.267)<1e-8);
  const hp=b.hp;
  for(let i=0;i<26;i++)w.step(.01);
  assert.equal(b.hp,hp);
  w.step(.01);
  assert.ok(b.hp<hp-stats.attackDamage*.8);
  assert.equal(a.contractReady,false);
  b.hp=100;
  a.contractReady=true;
  assert.equal(contractDamage(a,b),16*1.35);
  assert.equal(contractDamage(a,b),0);
  a.hp=50;a.contractReady=true;
  assert.equal(contractDamage(a,b),16);
});

test('Gaze fears facing enemies, slows retreating ones and excludes enemies behind Lucius',()=>{
  for(const mode of ['fear','slow','outside']){
    const {w,a,b,cast}=duel();
    if(mode==='slow')b.facing=0;
    const x=b.x;
    if(mode==='outside')b.y+=220;
    const hp=b.hp;
    cast('Q',{x:a.x+200,y:a.y});
    assert.equal(b.hp<hp,mode!=='outside');
    if(mode==='outside') continue;
    assert.ok(hasStatus(b,mode));
    w.step(.05);
    if(mode==='fear'){
      assert.ok(b.x>x);
      assert.ok(!tryBasicAttack(w,b,a));
    }
  }
});

test('Polymorph interrupts, disables attacks and spells, reduces current MR and expires',()=>{
  const {w,a,b,cast}=duel();
  const mr=computeUnitStats(b).magicResist;
  b.ranks.Q=1;
  assert.ok(tryBasicAttack(w,b,a));
  cast('W');
  assert.equal(b.pendingAction,null);
  assert.equal(computeUnitStats(b).magicResist,.75*mr);
  b.attackCooldown=0;
  assert.ok(!tryBasicAttack(w,b,a));
  assert.ok(!castAbility(w,b,'Q',a).ok);
  for(let i=0;i<40;i++)w.step(.05);
  assert.equal(computeUnitStats(b).magicResist,mr);
  assert.ok(tryBasicAttack(w,b,a));
});

test('Fiendish Grab passes minions and roots only the first champion',()=>{
  const {w,a,b,cast}=duel();
  const m=createMinion('melee',b.team),far=createChampion(b.def,b.team,true);
  Object.assign(m,{x:a.x+65,y:a.y});
  Object.assign(far,{x:a.x+275,y:a.y});
  w.minions.push(m);w.champions.push(far);
  cast('E');
  assert.equal(w.projectiles[0].radius,45);
  for(let i=0;i<6;i++)w.step(.05);
  assert.ok(hasStatus(b,'root'));
  assert.ok(!hasStatus(far,'root')&&!hasStatus(m,'root'));
  assert.equal(w.projectiles.length,0);
});

test('Ascension drains every half second, heals on actual damage and expires after tick sixteen',()=>{
  const {w,a,b,cast}=duel();
  a.hp=100;
  cast('R');
  const start=w.elapsedTime,hp=b.hp;
  w.elapsedTime=start+.49;updateAscension(w,a);
  assert.equal(b.hp,hp);
  w.elapsedTime=start+.5;updateAscension(w,a);
  const delta=hp-b.hp;
  assert.ok(delta>0 && delta<.02*hp);
  assert.ok(Math.abs(a.hp-100-delta*.5)<1e-7);
  w.elapsedTime=start+8;updateAscension(w,a);
  assert.ok(Math.abs(b.hp-hp+16*delta)<1e-7);
  assert.ok(!a.ascension);
});

test('Kills and assists extend the active form, death preserves the portrait in the queue only',()=>{
  for(const assist of [false,true]){
    const {a,b,w,cast}=duel();
    const ally=createChampion(getChampionDef('arin'),a.team,true);
    w.champions.push(ally);
    cast('R');
    dealDamage(w,a,b,10,'magic',{slot:'R'});
    dealDamage(w,assist?ally:a,b,9999,'physical');
    assert.equal(a.ascension.end,w.elapsedTime+12);
    assert.deepEqual(visuals(w,"extend").map(v=>v.seconds),[4]);
    const events=()=>[w.announcer.current,...w.announcer.queue].filter(Boolean);
    if(!assist)assert.ok(events().some(e=>e.killer?.ascended));
    dealDamage(w,b,a,9999,'physical');
    assert.ok(!a.ascension);
    assert.ok(events().some(e=>e.victim?.ascended));
  }
});

test('Interrupted transformation grants neither form nor passive',()=>{
  const {a,b,w}=duel();
  assert.ok(castAbility(w,a,'R').ok);
  applyTimedEffect(a,{type:'stun',remaining:1},b);
  w.elapsedTime=.5;updateAbilityCasts(w);
  assert.ok(!a.ascension&&!a.contractReady);
});

const visuals=(w,style)=>w.vfx.filter(v=>v.type==='lucius' && v.style===style);

test('Lucius cut, wave and grip follow released attacks, not windup',()=>{
  const {a,b,w,cast}=duel();
  assert.ok(tryBasicAttack(w,a,b));
  assert.equal(visuals(w,'cut').length,0);
  for(let i=0;i<6;i++)w.step(.05);
  assert.equal(visuals(w,'cut')[0].anchor,b.id);
  cast('E');
  assert.equal(visuals(w,'grip').length,0);
  for(let i=0;i<3;i++)w.step(.05);
  assert.equal(visuals(w,'grip')[0].anchor,b.id);
  cast('Q');
  assert.equal(visuals(w,'gaze')[0].range,a.def.abilities.Q.range);
});

test('Transformation smoke respects immunity and triggers again on natural expiry',()=>{
  for(const immune of [false,true]){
    const {w,a,b,cast}=duel();
    if(immune)applyTimedEffect(b,{type:'ccImmune',remaining:3},a);
    cast('W');
    assert.equal(visuals(w,'transform').length,immune?0:1);
    for(let i=0;i<40;i++)w.step(.05);
    assert.equal(visuals(w,'restore').length,immune?0:1);
  }
});

test('Each drain burst records actual healing per victim and respects the field boundary',()=>{
  const {w,a,b,cast}=duel();
  const other=createChampion(getChampionDef('ciara'),b.team,true);
  Object.assign(other,{x:a.x-349,y:a.y});
  w.champions.push(other);
  cast('R');
  assert.equal(visuals(w,'ascend').length,1);
  w.elapsedTime+=.5;updateAscension(w,a);
  const events=visuals(w,'drain');
  assert.deepEqual(events.map(v=>v.anchor),[b.id,other.id]);
  assert.ok(events.every(v=>v.healed===0));
  other.x-=2;
  a.hp-=120;
  const before=a.hp;
  w.elapsedTime+=.5;updateAscension(w,a);
  const next=visuals(w,'drain');
  assert.equal(next.length,3);
  assert.equal(next[2].recipient,a.id);
  assert.ok(Math.abs(next[2].healed-(a.hp-before))<1e-8);
});
