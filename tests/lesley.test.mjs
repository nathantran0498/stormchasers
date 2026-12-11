import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { computeUnitStats } from '../src/engine/stats.js';
import { castAbility, onAbilityProjectileHit, updateAbilityCasts } from '../src/engine/ability-system.js';
import { consumeBolster, shotRange } from '../src/engine/lesley.js';
import { lesleyMuzzle } from '../src/render/lesley-rifle.js';
import { lanePoint } from '../src/data/map-config.js';

function duel(){
  const world=new GameWorld({playerChampionId:'lesley',enemyChampionId:'reeva'});
  const a=world.player,b=world.enemyBot;
  Object.assign(a,lanePoint(.5),{mana:1000,ranks:{Q:1,W:1,E:1,R:1}});
  Object.assign(b,{x:a.x+175,y:a.y});
  return {world,a,b};
}
test('Bolster, mark and dash shots have independent availability',()=>{
  const {world,a,b}=duel(),stats=computeUnitStats(a);
  assert.equal(stats.attackRange,320); assert.equal(stats.moveSpeed,285);
  assert.equal(shotRange(world,a,b,stats),480);
  consumeBolster(world,a,b);
  assert.equal(shotRange(world,a,b,stats),320);
  assert.ok(castAbility(world,a,'Q',b).ok);
  world.elapsedTime=.64;updateAbilityCasts(world);assert.equal(world.projectiles.length,0);
  world.elapsedTime=.65;updateAbilityCasts(world);
  onAbilityProjectileHit(world,world.projectiles[0],b,a);
  assert.equal(shotRange(world,a,b,stats),480);
  consumeBolster(world,a,b);assert.equal(a.bolsterReadyAt,21);
  const mana=a.mana;
  assert.ok(castAbility(world,a,'R',b).ok);
  assert.equal(consumeBolster(world,a,b),1);
  assert.equal(castAbility(world,a,'R',b).ok,false);
  world.elapsedTime+=1.51;
  assert.ok(castAbility(world,a,'R',b).ok);assert.equal(a.mana,mana-100);
  assert.equal(a.cooldowns.R,100);assert.equal(a.bolsterReadyAt,21);
});
test('barrage keeps its aim while moving and reveal skips invisible enemies',()=>{
  const {world,a,b}=duel();
  b.effects.push({type:'invisible',remaining:10});
  castAbility(world,a,'W');assert.ok(!b.effects.some(e=>e.type==='revealed'));
  a.cooldowns.W=0;b.effects=[];castAbility(world,a,'W');
  assert.equal(b.effects.find(e=>e.type==='revealed').remaining,5);
  castAbility(world,a,'E',b);a.y+=50;a.facing=Math.PI;
  world.elapsedTime=.5;updateAbilityCasts(world);assert.equal(world.projectiles[0].y,a.y);
  assert.equal(world.projectiles[0].launchFacing,0);
  assert.equal(castAbility(world,a,'E').ok,false);
  world.elapsedTime=3;updateAbilityCasts(world);assert.equal(world.projectiles.length,6);
  assert.equal(a.barrage,null);
});
test('attack, Q and barrage each use a mirrored barrel above the ground',()=>{
  for(const key of ['basic','lesley_Q','lesley_E']){
    const right=lesleyMuzzle(key,0),left=lesleyMuzzle(key,Math.PI);
    assert.ok(right.x>0 && right.y < -70);
    assert.equal(right.x,-left.x);assert.equal(right.y,left.y);
  }
});

test('marked shot collapses the sight on impact and preserves the natural charge',async()=>{
  const {tryBasicAttack,updateBasicAttackWindups,resolveBasicAttackProjectileHit}=await import('../src/engine/combat.js');
  const {world,a,b}=duel();
  onAbilityProjectileHit(world,{abilityKey:'lesley_Q',damage:1},b,a);
  assert.ok(tryBasicAttack(world,a,b));
  world.elapsedTime=a.pendingAction.releaseAt;
  updateBasicAttackWindups(world);
  const round=world.projectiles[0];
  assert.ok(round.markedShot && round.bolsterLevel);
  assert.equal(a.markedTarget,null);
  assert.equal(shotRange(world,a,b,computeUnitStats(a)),480);
  assert.ok(!world.vfx.some(v=>v.style==='impact' && v.marked));
  resolveBasicAttackProjectileHit(world,round,b);
  assert.ok(world.vfx.some(v=>v.type==='frontier' && v.style==='impact' && v.marked));
});

test('each barrage beat creates one damaging round and one cosmetic firing event',()=>{
  const {world,a,b}=duel();
  castAbility(world,a,'E',b);
  for(let tick=1;tick<=75;tick++){
    world.elapsedTime=tick*.04;
    updateAbilityCasts(world);
    const count=Math.floor((world.elapsedTime+1e-9)*2);
    assert.equal(world.projectiles.length,count);
    assert.equal(world.vfx.filter(v=>v.style==='fire').length,count);
    assert.equal(world.vfx.filter(v=>v.style==='tracer').length,Math.floor((world.elapsedTime+1e-9)*10)-count);
  }
});
