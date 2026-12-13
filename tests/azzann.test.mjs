import { getChampionDef } from '../src/data/champions/index.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { castAbility,updateAbilityCasts } from '../src/engine/ability-system.js';
import { dealDamage,tryBasicAttack,updateBasicAttackWindups } from '../src/engine/combat.js';
import { computeUnitStats,calculateMitigatedDamage } from '../src/engine/stats.js';
import { updateVoid } from '../src/engine/azzann.js';
import { createChampion } from '../src/engine/entities.js';
import { lanePoint } from '../src/data/map-config.js';

function duel(){
 const w=new GameWorld({playerChampionId:'azzann',enemyChampionId:'slayther'}),c=w.player,h=w.enemyBot;
 Object.assign(c,lanePoint(.5),{ranks:{Q:1,W:1,E:1,R:1},facing:0});
 Object.assign(h,{x:c.x+100,y:c.y}); return {w,c,h};
}
function release(w,c,slot,aim={}){
 assert.ok(castAbility(w,c,slot,aim).ok);
 if(c.pendingAction){w.elapsedTime=c.pendingAction.releaseAt;updateAbilityCasts(w);}
}
test('void stone hatches at six seconds, can be destroyed, and respects its cooldown',()=>{
 for(const destroy of [true,false]){
  const {w,c,h}=duel(),max=computeUnitStats(c).maxHp;
  dealDamage(w,h,c,9999,'true');const [s]=w.voidStones;
  assert.equal(s.hp,max*.67);assert.equal(w.findUnitById(s.id),s);
  if(destroy)dealDamage(w,h,s,9999,'true');
  w.elapsedTime=5.99;updateVoid(w);assert.ok(!c.alive);
  w.elapsedTime=6;updateVoid(w);assert.equal(c.alive,!destroy);
  if(!destroy){assert.equal(c.x,s.x);assert.equal(c.hp,max*.67);dealDamage(w,h,c,9999,'true');}
  assert.equal(w.voidStones.length,0);
 }
});
test('blink, frontal sweep and health toggle use the active kit without mana',()=>{
 const {w,c,h}=duel();
 assert.equal(computeUnitStats(c).attackRange,158);assert.equal(computeUnitStats(c).maxMana,0);
 const x=c.x;release(w,c,'Q',{x:x+500,y:c.y});assert.ok(Math.abs(c.x-x-275)<.01);
 const afterQ=h.hp;assert.ok(afterQ<h.def.stats.maxHp);
 release(w,c,'E',{x:c.x+300,y:c.y});assert.equal(h.hp,afterQ);
 c.cooldowns.E=0;release(w,c,'E',h);assert.ok(h.hp<afterQ);assert.ok(h.effects.some(e=>e.type==='slow'));
 release(w,c,'W');const hp=c.hp,before=h.hp;w.elapsedTime+=1;updateVoid(w);
 const tick=calculateMitigatedDamage(15+.02*computeUnitStats(h).maxHp,'magic',computeUnitStats(h),computeUnitStats(c));
 for(let seconds=1;seconds<=4;seconds++){
  if(seconds>1){w.elapsedTime+=1;updateVoid(w);}
  assert.ok(Math.abs(c.hp-hp*(1-.005*Math.floor(seconds/2)))<1e-6);
  assert.ok(Math.abs(h.hp-(before-seconds*tick))<1e-6);
 }
 c.hp=hp*.149;updateVoid(w);assert.equal(c.auraNext,null);assert.equal(c.auraDrainAt,null);assert.equal(c.mana,0);
});
test('host obeys commands, attacks an ally at 75% and releases at the last cursor position',()=>{
 const {w,c,h}=duel();const ally=createChampion(h.def,h.team);
 Object.assign(ally,{x:h.x+70,y:h.y});w.champions.push(ally);
 release(w,c,'R',{targetId:h.id});
 assert.equal(h.controllerId,c.id);assert.ok(!castAbility(w,h,'Q').ok);
 w.issuePlayerMove(h.x+40,h.y);assert.ok(h.moveTarget);
 w.issuePlayerSelectAndAttack(ally);assert.equal(h.attackTargetId,ally.id);
 assert.ok(tryBasicAttack(w,h,ally));w.elapsedTime=h.pendingAction.releaseAt;
 const hp=ally.hp;updateBasicAttackWindups(w);
 const expected=calculateMitigatedDamage(computeUnitStats(h).attackDamage*.75,'physical',computeUnitStats(ally),computeUnitStats(c));
 assert.ok(Math.abs(hp-ally.hp-expected)<.001);
 const exit={x:h.x-55,y:h.y+20};c.possession.exit=exit;w.elapsedTime=c.possession.until;
 const before=h.hp;updateVoid(w);
 assert.equal(c.possession,null);assert.equal(h.controllerId,null);assert.ok(h.hp<before);assert.equal(c.x,exit.x);
});

test('void impact visuals follow the actual target and release, including canceled hatches',()=>{
 const {w,c,h}=duel();
 const effects=style=>w.vfx.filter(v=>v.type==='void' && v.style===style);
 assert.ok(tryBasicAttack(w,c,h));
 assert.equal(effects('claw').length,0);
 w.elapsedTime=c.pendingAction.releaseAt;updateBasicAttackWindups(w);
 assert.equal(effects('claw')[0].targetId,h.id);
 release(w,c,'W');w.elapsedTime+=.99;updateVoid(w);assert.equal(effects('fracture').length,0);
 w.elapsedTime+=.02;updateVoid(w);assert.equal(effects('fracture')[0].targetId,h.id);
 release(w,c,'E',{x:c.x-100,y:c.y});
 assert.equal(effects('cone').length,1);assert.equal(effects('fracture').length,1);
 assert.equal(effects('cone')[0].radius,c.def.abilities.E.range);
 dealDamage(w,h,c,9999,'true');dealDamage(w,h,w.voidStones[0],9999,'true');
 w.elapsedTime+=6;updateVoid(w);assert.equal(effects('hatch').length,0);
});

test('Voidwalker heals missing health on kills and assists independently of revival', () => {
  for (const [level, percent] of [[1,7],[5,7],[6,8],[11,9],[16,10],[18,10]]) {
    for (const assist of [false,true]) {
      const {w,c,h} = duel();
      c.level = level;
      c.voidReadyAt = 120;
      c.hp = computeUnitStats(c).maxHp - 200;
      const before = c.hp;
      const ally = createChampion(getChampionDef('reeva'),c.team,false);
      w.champions.push(ally);
      dealDamage(w,c,h,1,'true');
      assert.equal(c.hp,before);
      dealDamage(w,assist ? ally : c,h,99999,'true');
      assert.equal(c.hp,before + 200 * percent / 100);
      assert.equal(c.voidReadyAt,120);
    }
  }
});
