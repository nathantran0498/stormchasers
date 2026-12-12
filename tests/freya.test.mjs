import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { lanePoint } from '../src/data/map-config.js';
import { ANNALITA } from '../src/data/champions/annalita.js';
import { createChampion } from '../src/engine/entities.js';
import { castAbility } from '../src/engine/ability-system.js';
import { getAbilityValues } from '../src/engine/ability-values.js';
import { dealDamage, tryBasicAttack } from '../src/engine/combat.js';
import { applyTimedEffect, hasStatus } from '../src/engine/status-effects.js';

function setup(distance = 300) {
  const w = new GameWorld({playerChampionId:'freya',enemyChampionId:'slayther'});
  w.structures = [];
  const a=w.player, b=w.enemyBot, c=createChampion(b.def,b.team);
  Object.assign(a,lanePoint(.5),{ranks:{Q:1,W:1,E:1,R:1}});
  Object.assign(b,{x:a.x+distance,y:a.y,isPlayer:true});
  Object.assign(c,{x:b.x,y:b.y+150,isPlayer:true});
  w.champions.push(c);
  const cast = slot => assert.ok(castAbility(w,a,slot,{x:a.x+600,y:a.y}).ok);
  const step = n => { for(let i=0;i<Math.round(n*100);i++) w.step(.01); };
  return {w,a,b,c,cast,step};
}

test('Freya matches Annalita movement and reach; basic attacks do not ignite',()=>{
  const {a,b,w,step}=setup();
  for (const key of ['attackRange','moveSpeed']) assert.equal(a.def.stats[key],ANNALITA.stats[key]);
  const hp=b.hp;
  assert.ok(tryBasicAttack(w,a,b));
  step(1);
  assert.ok(b.hp<hp);
  assert.ok(!hasStatus(b,'infernalBlaze'));
  a.level=18;
  assert.equal(getAbilityValues(a,'P').damage,57);
});

test('Firebolt stops at first target, then burn ticks four times and expires',()=>{
  const {a,b,c,w,cast,step}=setup();
  cast('Q'); step(.3);
  assert.equal(w.projectiles[0].maxRange,300);
  assert.equal(w.projectiles[0].speed,975);
  step(.32);
  assert.ok(hasStatus(b,'infernalBlaze'));
  assert.ok(!hasStatus(c,'infernalBlaze'));
  for(let i=0;i<4;i++){
    const hp=b.hp;
    step(1);
    assert.ok(b.hp<hp);
  }
  assert.ok(!hasStatus(b,'infernalBlaze'));
  assert.equal(a.mana<420,true);
});

test('Firebolt on a burning enemy splashes only within 155 and cannot chain',()=>{
  const {b,c,w,cast,step}=setup();
  c.y=b.y+155;
  cast('W'); step(.75);
  assert.ok(!hasStatus(b,'slow'));
  const d=createChampion(b.def,b.team);
  Object.assign(d,{x:b.x,y:b.y-156,isPlayer:true});
  w.champions.push(d);
  const hp=c.hp;
  cast('Q'); step(.65);
  assert.ok(c.hp<hp);
  assert.ok(!hasStatus(d,'infernalBlaze'));
  assert.equal(b.effects.filter(e=>e.type==='infernalBlaze').length,1);
});

test('Rupture checks prior burns independently, only on release',()=>{
  const {a,b,c,cast,step}=setup();
  cast('Q');step(.7);
  cast('W');
  assert.equal(a.pendingAction.payload.x,a.x+315);
  step(.74);
  assert.ok(!hasStatus(b,'slow'));
  step(.01);
  assert.ok(hasStatus(b,'slow'));
  assert.ok(hasStatus(c,'infernalBlaze'));
  assert.ok(!hasStatus(c,'slow'));
  step(1.5);
  assert.ok(!hasStatus(b,'slow'));
});

test('Molten Shield reduces only magic damage and expires after three seconds',()=>{
  const {a,b,w,cast,step}=setup();
  const hit=type=>dealDamage(w,b,a,50,type);
  const magic=hit('magic'), physical=hit('physical');
  cast('E');step(.2);
  assert.ok(Math.abs(hit('magic')-.85*magic)<.001);
  assert.equal(hit('physical'),physical);
  step(3.01);
  assert.equal(hit('magic'),magic);
});

test('Field pulses five times, stacks shields only inside and refreshes one burn',()=>{
  const {w,a,b,cast,step}=setup(325);
  cast('R');step(.69);
  assert.equal(w.zones.length,0);
  step(.01);
  assert.equal(w.zones[0].x,a.x+325);
  step(1);
  assert.ok(hasStatus(b,'infernalBlaze'));
  assert.ok(!hasStatus(a,'fieldShield'));
  a.x+=100;
  step(4);
  assert.equal(w.zones.length,0);
  assert.equal(a.effects.find(e=>e.type==='fieldShield').amount,100);
  assert.equal(b.effects.filter(e=>e.type==='infernalBlaze').length,1);
  assert.equal(dealDamage(w,b,a,10,'true'),0);
  step(3.01);
  assert.ok(!hasStatus(a,'fieldShield'));
});

test('stun interrupts field windup',()=>{
  const {w,a,b,cast,step}=setup();
  cast('R');step(.5);
  applyTimedEffect(a,{type:'stun',remaining:.3},b);
  step(1);
  assert.equal(w.zones.length,0);
});

test('Volcanic Rupture hits at 155 units but not 156 from the selected center',()=>{
  const {a,b,c,cast,step}=setup(315);
  b.y=a.y+155;
  c.y=a.y-156;
  cast('W');
  step(.75);
  assert.ok(hasStatus(b,'infernalBlaze'));
  assert.ok(!hasStatus(c,'infernalBlaze'));
});

const inferno = (world,style) => world.vfx.filter(v=>v.type==='inferno' && v.style===style);

test('Firebolt and Rupture use the actual blast radius and only detonate on a prior burn',()=>{
  for (const primed of [false,true]) {
    const {w,b,cast,step}=setup();
    if (primed) {
      cast('W');step(.75);
      assert.equal(inferno(w,'rupture')[0].radius,155);
      assert.ok(inferno(w,'ignite').some(e=>e.targetId===b.id));
    }
    cast('Q');step(.62);
    assert.equal(inferno(w,'blast').length,Number(primed));
    if (primed) assert.equal(inferno(w,'blast')[0].radius,155);
    else assert.equal(inferno(w,'bolt').length,1);
    step(4);
    assert.ok(inferno(w,'smoke').some(e=>e.targetId===b.id));
  }
});

test('Molten Shield reacts to magic hits only and opens on expiry',()=>{
  const {w,a,b,cast,step}=setup();
  a.ranks.E=5;
  const base=dealDamage(w,b,a,50,'magic');
  cast('E');step(.2);
  dealDamage(w,b,a,50,'physical');
  assert.equal(inferno(w,'scatter').length,0);
  assert.ok(Math.abs(dealDamage(w,b,a,50,'magic')-.65*base)<.001);
  assert.equal(inferno(w,'scatter')[0].targetId,a.id);
  step(3);
  assert.equal(inferno(w,'unravel').length,1);
});

test('each bombardment triggers a single salvo and grants a pulse only inside the field',()=>{
  const {w,a,b,cast,step}=setup(325);
  a.ranks.R=3;
  b.level=18;
  b.hp=1600;
  cast('R');step(.7);
  assert.equal(w.zones[0].damage,135);
  assert.equal(inferno(w,'salvo').length,0);
  for(let pulse=1;pulse<=5;pulse++){
    if(pulse===2)a.x+=100;
    step(1);
    assert.deepEqual(inferno(w,'salvo').map(e=>e.pulse),[pulse]);
    assert.equal(inferno(w,'absorb').length,pulse===1?0:1);
  }
  assert.equal(a.effects.find(e=>e.type==='fieldShield').amount,300);
  step(1);
  assert.equal(inferno(w,'salvo').length,0);
});
