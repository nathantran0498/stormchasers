import assert from 'node:assert/strict';
import test from 'node:test';
import { GameWorld } from '../src/engine/game-world.js';
import { createMinion } from '../src/engine/entities.js';
import { castAbility } from '../src/engine/ability-system.js';
import { dealDamage, tryBasicAttack } from '../src/engine/combat.js';
import { computeUnitStats } from '../src/engine/stats.js';
import { lanePoint } from '../src/data/map-config.js';
import { getChampionDrawHeight } from '../assets/sprites/unit-sizes.js';
import { playerStatuses } from '../src/ui/status-strip.js';
import { describeAbility } from '../src/ui/ability-description.js';
import { CHAMPION_ACTION_ROWS as rows } from '../src/render/champion-animation.js';
import { butchTile } from '../src/render/butch-motion.js';

function scene(enemyChampionId='reeva') {
  const w=new GameWorld({playerChampionId:'butch',enemyChampionId,opponents:['lesley']});
  w.structures=[];
  const [a,b,c]=w.champions;
  const p=lanePoint(.5);
  for (const [i,u] of w.champions.entries()) Object.assign(u,p,{x:p.x+i*150,isPlayer:true});
  a.ranks={Q:1,W:1,E:1,R:1};
  const tick=n=>{for(let i=0;i<n;i++) w.step(.01)};
  const cast=(slot,payload={})=>assert.deepEqual(castAbility(w,a,slot,payload),{ok:true});
  return {w,a,b,c,tick,cast};
}
const effect=(u,type)=>u.effects.find(e=>e.type===type);
const close=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' ≠ '+b);

test('Butch has a fixed reference height, stance and contact frames',()=>{
  const {w,a,cast,tick}=scene();
  assert.equal(getChampionDrawHeight('butch'),getChampionDrawHeight('slayther')-7);
  assert.equal(computeUnitStats(a).moveSpeed,285);
  assert.equal(computeUnitStats(a).attackRange,155);
  const tile=(row,t=0,stride=0)=>butchTile({},a,row,t,stride,w);
  assert.equal(tile(rows.idle),0);
  assert.equal(new Set(Array.from({length:20},(_,i)=>tile(rows.run,0,i/20))).size,20);
  assert.equal(tile(rows.run,0,1),10);
  cast('Q',{x:a.x+400,y:a.y});
  tick(29);
  assert.equal(tile(rows.Q,.29),60);
  tick(1);
  assert.equal(tile(rows.Q,.30),61);
  assert.equal(tile(rows.idle),170);
  for (const slot of 'PQWER') assert.doesNotMatch(describeAbility(a,slot),/undefined|NaN/);
});

test('Armorbreaker refreshes all stacks for 4.5s, capped at 15%',()=>{
  const {w,a,b,tick}=scene();
  const armor=computeUnitStats(b).armor;
  const hit=()=>dealDamage(w,a,b,1,'physical',{basic:true});
  hit(); tick(420); hit();
  close(effect(b,'armorShred').remaining,4.5);
  close(computeUnitStats(b).armor,armor*.94);
  for(let i=0;i<6;i++) hit();
  assert.equal(effect(b,'armorShred').stacks,5);
  close(computeUnitStats(b).armor,armor*.85);
  tick(449); assert.ok(effect(b,'armorShred'));
  tick(2); assert.equal(computeUnitStats(b).armor,armor);
});

test('Thrown Axe crosses minions, stops on first champion, retrieves exactly once on a basic attack',()=>{
  const {w,a,b,c,cast,tick}=scene();
  b.x=a.x+210;
  const m=Object.assign(createMinion('melee','red'),{x:a.x+92,y:a.y});
  w.minions.push(m);
  const hp=m.hp, behind=c.hp;
  cast('Q',{x:c.x,y:c.y});
  tick(29); assert.equal(w.projectiles.length,0);
  tick(1);
  const [axe]=w.projectiles;
  assert.deepEqual([axe.maxRange,axe.radius*2,axe.speed],[400,75,925]);
  tick(19);
  assert.ok(m.hp<hp);
  assert.deepEqual(w.vfx.filter(v=>v.style==='hit').map(v=>[v.targetKind,v.empowered]),
    [['minion',false],['champion',true]]);
  assert.ok(!effect(m,'impaled'));
  for(const u of [m,b]) close(effect(u,'slow').pct,.3);
  close(effect(b,'impaled').damage,55+.575*computeUnitStats(a).attackDamage);
  assert.equal(w.projectiles.length,0);
  assert.equal(c.hp,behind);
  b.x=a.x+144;
  cast('E',{targetId:b.id}); tick(26);
  assert.ok(effect(b,'impaled'));
  const cd=a.cooldowns.Q;
  assert.ok(tryBasicAttack(w,a,b)); tick(31);
  assert.ok(!effect(b,'impaled'));
  close(a.cooldowns.Q,cd-3-.31);
  assert.equal(effect(b,'armorShred').stacks,2);
  assert.deepEqual(w.vfx.filter(v=>v.type==='butch' && v.style!=='chop').map(v=>v.style),['slash','rip']);
  tick(60);
  assert.ok(!w.vfx.some(v=>v.type==='butch'));
});

test('Cutdown triggers on-hit once and checks full stacks before its own hit',()=>{
  for (const count of [4,5]) {
    const {w,a,b,cast,tick}=scene();
    for(let i=0;i<count;i++)dealDamage(w,a,b,1,'physical',{basic:true});
    b.hp=computeUnitStats(b).maxHp;
    const start=b.hp;
    const raw=65+.70*computeUnitStats(a).attackDamage;
    cast('E',{targetId:b.id}); b.x+=160;
    tick(24); assert.equal(b.hp,start);
    tick(1);
    const chop=w.vfx.find(v=>v.type==='butch' && v.style==='chop');
    assert.deepEqual([chop.x,chop.y,chop.empowered],[b.x,b.y,count===5]);
    const taken=start-b.hp+computeUnitStats(b).hpRegen*.01;
    if(count===5) close(taken,raw);
    else assert.ok(taken>0 && taken<raw);
    assert.equal(effect(b,'armorShred').stacks,5);
  }
});

test('Go Berserk applies its ranked attack speed only after windup for five seconds',()=>{
  const {a,cast,tick}=scene();
  a.ranks.W=5;
  const speed=computeUnitStats(a).attackSpeed;
  cast('W'); tick(19); close(computeUnitStats(a).attackSpeed,speed);
  tick(1); close(computeUnitStats(a).attackSpeed,speed*1.4);
  tick(501); close(computeUnitStats(a).attackSpeed,speed);
});

test('Devastating Rage drains actual damage and delays lethal damage once, even after healing',()=>{
  const {w,a,b,c,cast,tick}=scene();
  cast('R'); tick(24); assert.ok(!effect(a,'rage'));
  tick(1); close(computeUnitStats(a).moveSpeed,285*1.3);
  a.hp=100;
  dealDamage(w,a,b,100,'true'); close(a.hp,120);
  tick(540);
  dealDamage(w,b,a,5000,'true');
  assert.equal(a.alive,true);
  assert.ok(playerStatuses(w).some(e=>e.type==='lastStand' && e.negative));
  tick(80);
  assert.equal(computeUnitStats(a).moveSpeed,285);
  dealDamage(w,c,a,5000,'true');
  a.hp=400; tick(419); assert.ok(a.alive);
  tick(1);
  assert.equal(a.alive,false);
  assert.equal(a.lastStand,undefined);
  assert.deepEqual([a.deaths,b.kills,c.kills],[1,1,0]);
});

test('Rage expiring naturally does not kill Butch or defer later damage',()=>{
  const {w,a,b,cast,tick}=scene();
  cast('R'); tick(626); assert.ok(a.alive);
  dealDamage(w,b,a,5000,'true');
  assert.equal(a.alive,false);
});

test('An axe parried from the front cannot lodge in Ciara or slow her',()=>{
  const {w,a,b,cast,tick}=scene('ciara');
  b.effects.push({type:'retorquere',angle:Math.PI,remaining:1});
  const hp=b.hp;
  cast('Q',{x:b.x,y:b.y});
  tick(50);
  assert.equal(b.hp,hp);
  assert.ok(!w.vfx.some(v=>v.type==='butch'));
  assert.ok(!effect(b,'impaled') && !effect(b,'slow'));
  assert.equal(a.cooldowns.Q>10,true);
});

test('A despawned minion still passes delayed kill credit to the recent champion attacker',()=>{
  const {w,a,b,cast,tick}=scene();
  cast('R'); tick(26);
  const minion=createMinion('melee','red');
  w.minions.push(minion);
  dealDamage(w,b,a,100,'true');
  dealDamage(w,minion,a,9999,'true');
  w.minions=[];
  tick(501);
  assert.equal(a.alive,false);
  assert.equal(b.kills,1);
});
