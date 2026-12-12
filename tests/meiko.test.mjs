import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { castAbility } from '../src/engine/ability-system.js';
import { dealDamage, tryBasicAttack } from '../src/engine/combat.js';
import { computeUnitStats } from '../src/engine/stats.js';
import { lanePoint } from '../src/data/map-config.js';
import { directoryMarkup } from '../src/ui/champion-directory.js';
import { CHAMPION_ATTACK_RANGES } from '../src/data/constants.js';
import { getChampionDrawHeight } from '../assets/sprites/unit-sizes.js';

function scene() {
  const w=new GameWorld({playerChampionId:'meiko',enemyChampionId:'reeva',opponents:['lesley']});
  const [a,b,c]=w.champions;
  const p=lanePoint(.5);
  w.structures=[];
  for(const [i,u] of w.champions.entries()) Object.assign(u,p,{x:p.x+i*100,isPlayer:true,facing:0});
  a.ranks={Q:1,W:1,E:1,R:1};
  const tick=n=>{for(let i=0;i<n;i++) w.step(.01)};
  return {w,a,b,c,tick};
}

test('Meiko appears in both roles, with fixed height and correct base stats',()=>{
  const {a}=scene();
  for(const role of ['All','Fighter','Assassin'])assert.equal(directoryMarkup(role).split('href="#champions/meiko"').length,2);
  assert.equal(getChampionDrawHeight('meiko'),getChampionDrawHeight('lesley'));
  assert.equal(computeUnitStats(a).attackRange,CHAMPION_ATTACK_RANGES.slayther+3);
  assert.equal(computeUnitStats(a).moveSpeed,295);
});

test('Meiko thrust pierces, refunds once and builds Conviction before armor',()=>{
  const {w,a,b,c,tick}=scene();
  c.x-=10;
  assert.ok(castAbility(w,a,'Q',{x:c.x,y:c.y}).ok);
  tick(19);assert.equal(b.conviction,undefined);tick(1);
  const raw=30+computeUnitStats(a).attackDamage*1.05;
  for(const u of [b,c])assert.equal(u.conviction[a.id],raw*.05);
  assert.ok(Math.abs(a.cooldowns.Q-2.8)<.001);
});

test('Spirit Guard locks actions, allows true damage and can end early after 1.5s',()=>{
  const {w,a,b,tick}=scene();
  assert.ok(castAbility(w,a,'W').ok);
  assert.ok(!castAbility(w,a,'Q',b).ok);
  assert.ok(!tryBasicAttack(w,a,b));
  w.issuePlayerMove(b.x,b.y);assert.ok(!a.moveTarget);
  assert.equal(dealDamage(w,b,a,10,'true'),10);
  const guarded=dealDamage(w,b,a,50,'physical');
  tick(149);assert.ok(!castAbility(w,a,'W').ok);tick(1);
  assert.ok(castAbility(w,a,'W').ok);
  assert.equal(guarded,dealDamage(w,b,a,50,'physical')*.6);
  assert.ok(a.cooldowns.W>21);
});

test('Reeling Will pierces once, anchors, dashes for free and turns Q into a sweep',()=>{
  const {w,a,b,c,tick}=scene();
  for (const unit of w.champions) unit.x-=140;
  const x=a.x;const mana=a.mana;
  assert.ok(castAbility(w,a,'E',{x:x+500,y:a.y}).ok);
  assert.equal(a.mana,mana-70);
  tick(29);assert.ok(!a.thrownBlade);tick(11);
  assert.ok(Math.abs(a.thrownBlade.x-x-90)<.001);
  tick(36);
  assert.ok(a.thrownBlade.anchored);
  assert.ok(b.effects.some(e=>e.type==='slow'));
  assert.equal(b.conviction[a.id],c.conviction[a.id]);
  const before=a.mana;
  assert.ok(castAbility(w,a,'E').ok);assert.equal(a.mana,before);
  tick(25);assert.ok(a.reeling);assert.equal(Math.round(a.x-x),50);
  c.y+=120;
  const hp=c.hp;
  assert.ok(castAbility(w,a,'Q',{x:c.x,y:c.y}).ok);
  tick(20);assert.ok(c.hp<hp);assert.ok(a.visualEvent.sweep);
  tick(16);assert.ok(!a.reeling);assert.equal(Math.round(a.x-x),400);
  assert.ok(a.cooldowns.E>12);
});

test('Verdict doubles Conviction, extends Soulflame and drops the mark on death',()=>{
  for(const marked of [false,true]){
    const {w,a,b,tick}=scene();
    if(marked){assert.ok(castAbility(w,a,'R',{targetId:b.id}).ok);tick(30)}
    dealDamage(w,a,b,100,'physical',{basic:true});
    assert.equal(b.conviction[a.id],marked?10:5);
    b.hp=marked?11:6;
    dealDamage(w,a,b,1,'true');
    assert.ok(b.alive);
    dealDamage(w,a,b,1,'true');
    assert.ok(!b.alive);
    assert.equal(a.effects.find(e=>e.type==='soulflame').remaining,marked?10:6);
    assert.equal(computeUnitStats(a).attackRange,188);
    assert.ok(!b.conviction && !b.verdict);
  }
});

test('An unused anchor expires six seconds after landing and cannot be recalled',()=>{
  const {w,a,tick}=scene();
  assert.ok(castAbility(w,a,'E',{x:a.x+180,y:a.y}).ok);
  tick(52);
  assert.ok(a.thrownBlade.anchored);
  tick(594);
  assert.ok(a.thrownBlade.anchored);
  tick(6);
  assert.ok(!a.thrownBlade);
  assert.ok(!castAbility(w,a,'E').ok);
});

test('Verdict rewards a marked death, but expires without granting a buff',()=>{
  for (const expired of [true,false]) {
    const {w,a,b,tick}=scene();
    assert.ok(castAbility(w,a,'R',{targetId:b.id}).ok);
    tick(expired?832:32);
    dealDamage(w,a,b,9999,'true');
    assert.equal(a.effects.find(e=>e.type==='soulflame')?.remaining,expired?undefined:10);
  }
});

test('The triggering slash stays silver-blue, only subsequent Soulflame attacks are orange',()=>{
  const {w,a,b,c,tick}=scene();
  b.conviction={[a.id]:55};
  b.hp=88;
  const {x,y}=b;
  assert.ok(tryBasicAttack(w,a,b));
  tick(23);
  assert.ok(!w.vfx.some(v=>v.type==='meiko'));
  tick(1);
  const emitted=w.vfx.filter(v=>v.type==='meiko');
  assert.deepEqual(emitted.map(v=>v.style),['cut','hit','execute']);
  assert.equal(emitted[0].empowered,false);
  assert.deepEqual([emitted[2].x,emitted[2].y],[x,y]);
  c.x=a.x+115;
  tick(160);
  assert.ok(!w.vfx.some(v=>v.type==='meiko'));
  assert.ok(tryBasicAttack(w,a,c));
  tick(24);
  assert.equal(w.vfx.find(v=>v.style==='cut').empowered,true);
});

test('The anchor fires once, the dash combo emits a sweep instead of a second thrust',()=>{
  const {w,a,tick}=scene();
  assert.ok(castAbility(w,a,'E',{x:a.x+280,y:a.y}).ok);
  tick(61);
  assert.ok(!w.vfx.some(v=>v.style==='anchor'));
  tick(8);
  assert.equal(w.vfx.filter(v=>v.style==='anchor').length,1);
  assert.ok(castAbility(w,a,'E').ok);
  tick(24);
  assert.ok(castAbility(w,a,'Q').ok);
  tick(20);
  const [sweep]=w.vfx.filter(v=>v.type==='meiko');
  assert.equal(sweep.style,'sweep');
  assert.equal(sweep.range,a.def.abilities.E.sweepRadius);
});
