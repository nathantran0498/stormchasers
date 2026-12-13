import test from 'node:test';
import assert from 'node:assert/strict';
import { createMinion } from '../src/engine/entities.js';
import { InputController } from '../src/input/input-controller.js';
import { GameWorld } from '../src/engine/game-world.js';
import { castAbility, updateAbilityCasts, onAbilityProjectileHit } from '../src/engine/ability-system.js';
import { dealDamage, updateProjectiles, tryBasicAttack } from '../src/engine/combat.js';
import { updateArinShadows } from '../src/engine/arin.js';
import { computeUnitStats, calculateMitigatedDamage } from '../src/engine/stats.js';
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
  const payload=slot==='Q' || slot==='R' ? {targetId:e.id} : {x:e.x,y:e.y};
  assert.equal(castAbility(w,a,slot,payload).ok,true);
  w.elapsedTime+=a.def.abilities[slot].castTime;
  updateAbilityCasts(w);
}

test('Dark Kunai requires a visible enemy and accepts a selected minion instead of a ground point',()=>{
  const w=setup(), a=w.player, mana=a.mana;
  const input=Object.create(InputController.prototype);
  input.onHudDirty=()=>{};
  const ground={x:a.x,y:a.y+120};
  input.executeCastAtWorldPoint(w,'Q',ground);
  assert.equal(castAbility(w,a,'Q',ground).ok,false);
  assert.equal(castAbility(w,a,'Q',{targetId:a.id}).ok,false);
  w.enemyBot.effects.push({type:'invisible',remaining:1});
  assert.equal(castAbility(w,a,'Q',{targetId:w.enemyBot.id}).ok,false);
  assert.equal(a.mana,mana);
  assert.equal(a.cooldowns.Q,0);
  const m=createMinion('melee','red');
  Object.assign(m,{x:a.x+300,y:a.y});
  w.minions.push(m);
  w.selectedTargetId=m.id;
  input.executeCastAtWorldPoint(w,'Q',ground);
  assert.equal(a.pendingAction.payload.targetId,m.id);
  w.elapsedTime=.25;
  updateAbilityCasts(w);
  w.elapsedTime+=.4;
  updateProjectiles(w,.4,onAbilityProjectileHit);
  assert.ok(m.effects.some(e=>e.type==='kunaiMark'));
});

test('Dark Kunai follows the enemy under the cursor past blockers and changes direction in flight',()=>{
  const w=setup(), a=w.player, enemy=w.enemyBot;
  const m=createMinion('melee','red');
  Object.assign(m,{x:a.x+95,y:a.y});
  w.minions.push(m);
  w.selectedTargetId=m.id;
  enemy.x=a.x+280;
  const input=Object.create(InputController.prototype);
  input.onHudDirty=()=>{};
  input.executeCastAtWorldPoint(w,'Q',enemy);
  assert.equal(a.pendingAction.payload.targetId,enemy.id);
  w.elapsedTime=.25;
  updateAbilityCasts(w);
  w.elapsedTime+=.15;
  updateProjectiles(w,.15,onAbilityProjectileHit);
  assert.equal(w.projectiles[0].targetId,enemy.id);
  assert.ok(w.projectiles[0].x>m.x);
  enemy.y+=180;
  w.elapsedTime+=.4;
  updateProjectiles(w,.4,onAbilityProjectileHit);
  assert.equal(w.projectiles.length,0);
  assert.ok(enemy.effects.some(e=>e.type==='kunaiMark'));
  assert.ok(!m.effects.some(e=>e.type==='kunaiMark'));
});

test('Dark Kunai retains its target across a save, heals once and detonates only on a follow-up',()=>{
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
    assert.ok(w.vfx.some(v=>v.style==='strike' && v.x===w.enemyBot.x && v.y===w.enemyBot.y));
    assert.equal(w.vfx.some(v=>v.style==='finish'),lethal);
  }
});

test('Darkness’s Embrace only flashes when health is restored',()=>{
  for(const missing of [0,100]){
    const w=setup();
    w.player.hp-=missing;
    for(let i=0;i<2;i++) dealDamage(w,w.player,w.enemyBot,10,'true',{basic:true});
    const flashes=w.vfx.filter(v=>v.style==='embrace');
    assert.equal(flashes.length,missing?1:0);
    if(missing) assert.equal(flashes[0].unitId,w.player.id);
  }
});

test('Kama Chain attaches the hook to the pulled unit only when control succeeds',()=>{
  for(const immune of [false,true]){
    const w=setup(), target=w.enemyBot;
    if(immune) target.effects.push({type:'ccImmune',remaining:2});
    release(w,'W');
    w.elapsedTime+=.3;
    updateProjectiles(w,.3,onAbilityProjectileHit);
    assert.equal(target.chainPull?.sourceId,immune?undefined:w.player.id);
    assert.equal(w.vfx.find(v=>v.style==='hook')?.unitId,immune?undefined:target.id);
    updateArinShadows(w,.17);
    assert.equal(target.chainPull,undefined);
  }
});

test('Arin basic slash appears on the victim after windup',()=>{
  const w=setup(), enemy=w.enemyBot;
  enemy.x=w.player.x+105;
  enemy.isPlayer=true;
  assert.ok(tryBasicAttack(w,w.player,enemy));
  assert.ok(!w.vfx.some(v=>v.style==='claw'));
  for(let i=0;i<30;i++) w.step(.01);
  const cut=w.vfx.find(v=>v.type==='shadowSlash' && v.style==='claw');
  assert.equal(cut.x,enemy.x);
  assert.equal(cut.y,enemy.y);
});

test('Arin pays once for the phantom and scales W, swap and R by rank in combat',()=>{
  for (const [slot,costs,base,ratio] of [
    ['W',[65,70,75,80,85],[60,90,120,150,180],.575],
    ['E',[60,60,65,65,70],[55,80,105,130,155],.55],
    ['R',[120,120,120],[150,300,450],0]
  ]) {
    for (const [i,cost] of costs.entries()) {
      const w=setup(), a=w.player, target=w.enemyBot;
      a.ranks[slot]=i+1;
      a.inventory[0]='tome';
      a.mana=cost;
      const stats=computeUnitStats(a);
      assert.equal(stats.abilityPower,20);
      const before=target.hp=computeUnitStats(target).maxHp-100;
      const raw=base[i]+ratio*stats.abilityPower+(slot==='R' ? [15,17.5,20][i] : 0);
      const expected=calculateMitigatedDamage(raw,'magic',computeUnitStats(target),stats);
      release(w,slot);
      assert.equal(a.mana,0);
      if (slot==='W') {
        w.elapsedTime+=.3;
        updateProjectiles(w,.3,onAbilityProjectileHit);
      } else if (slot==='E') {
        w.elapsedTime+=.85;
        updateArinShadows(w,.85);
        assert.ok(castAbility(w,a,'E').ok);
        assert.equal(a.mana,0);
      }
      assert.ok(Math.abs(before-target.hp-expected)<1e-6,slot+' rank '+(i+1));
    }
  }
});
