import { applyTimedEffect } from '../src/engine/status-effects.js';
import { visibleTo } from '../src/engine/vision.js';
import { createMinion } from '../src/engine/entities.js';
import { updateProjectiles } from '../src/engine/combat.js';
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
test('attack, Q and Lock-In each use a mirrored barrel above the ground',()=>{
  for(const key of ['basic','lesley_Q','lesley_E']){
    const right=lesleyMuzzle(key,0),left=lesleyMuzzle(key,Math.PI);
    assert.ok(right.x>0 && right.y < -60);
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

test('Vigilant Sense grants fixed area vision and tracks only initially visible or scannable enemies',()=>{
  const {world,a,b}=duel();
  world.structures=[];
  b.x=a.x+800;
  const late=createMinion('melee',b.team);
  const hidden=createMinion('melee',b.team);
  Object.assign(late,{x:a.x+810,y:a.y});
  Object.assign(hidden,{x:a.x+700,y:a.y,effects:[{type:'invisible',remaining:10}]});
  world.minions.push(late,hidden);
  const seen=unit=>visibleTo(world,a.team,unit);
  assert.ok(!seen(b));
  assert.ok(castAbility(world,a,'W').ok);
  assert.ok(seen(b) && !seen(hidden) && !seen(late));
  assert.ok(!hidden.effects.some(e=>e.type==='revealed'));
  a.x-=200;
  b.x+=200;
  late.x-=11;
  assert.ok(seen(b) && seen(late));
  late.x+=11;
  assert.ok(!seen(late));
  late.x-=11;
  world.elapsedTime=5;
  assert.ok(!seen(late));
  assert.equal(b.effects.find(e=>e.type==='revealed').remaining,5);
});

test('Lock-In needs a champion, roots the caster and breaks on range loss',()=>{
  const {world,a,b}=duel();
  const m=createMinion('melee',b.team);
  Object.assign(m,{x:a.x+120,y:a.y});world.minions.push(m);
  const lock=t=>castAbility(world,a,'E',{targetId:t.id}).ok;
  b.isPlayer=true;
  castAbility(world,a,'W');
  assert.ok(!lock(m));
  b.x=a.x+576;
  assert.ok(!lock(b));
  b.x--;
  assert.ok(lock(b));
  const x=a.x;
  world.issuePlayerMove(x-200,a.y);
  for(let i=0;i<30;i++) world.step(.01);
  assert.equal(a.x,x);
  assert.equal(a.pendingAction.slot,'E');
  b.x=x+576;
  world.step(.01);
  assert.equal(a.pendingAction,null);
  b.x=x+500;
  world.elapsedTime=1.3;
  updateAbilityCasts(world);
  assert.equal(world.projectiles.length,0);
});

test('Lock-In homes beyond range after release and hits the nearest interceptor once',()=>{
  for(const blocked of [false,true]){
    const {world,a,b}=duel();
    b.x=a.x+560;
    castAbility(world,a,'W');
    assert.ok(castAbility(world,a,'E',{targetId:b.id}).ok);
    world.elapsedTime=1.24;updateAbilityCasts(world);
    assert.equal(world.projectiles.length,0);
    world.elapsedTime=1.25;updateAbilityCasts(world);
    const [shot]=world.projectiles;
    assert.equal(shot.speed,1250);
    assert.equal(shot.damage,75+.75*computeUnitStats(a).attackDamage);
    world.elapsedTime+=.08;
    updateProjectiles(world,.08,onAbilityProjectileHit);
    assert.equal(shot.x,a.x+100);
    b.x+=190;b.y+=130;
    const near=createMinion('melee',b.team),far=createMinion('melee',b.team);
    Object.assign(near,{x:shot.x+100,y:a.y+20});
    Object.assign(far,{x:shot.x+200,y:a.y+40});
    if(blocked)world.minions.push(far,near);
    const hp=b.hp;
    world.elapsedTime+=.6;
    updateProjectiles(world,.6,onAbilityProjectileHit);
    assert.deepEqual([...shot.hitIds],[blocked?near.id:b.id]);
    assert.equal(b.hp<hp,!blocked);
    assert.equal(world.projectiles.length,0);
  }
});

test('Lock-In scales at all ranks and stun clears the pose and pending shot',()=>{
  for(let rank=1;rank<=5;rank++){
    const {world,a,b}=duel();
    a.ranks.E=rank;
    assert.ok(castAbility(world,a,'E',{targetId:b.id}).ok);
    assert.equal(a.cooldowns.E,17-1.5*(rank-1));
    assert.equal(a.mana,1000-65-5*(rank-1));
    world.elapsedTime=1.25;
    updateAbilityCasts(world);
    assert.equal(world.projectiles[0].damage,75+40*(rank-1)+.75*computeUnitStats(a).attackDamage);
  }
  const {world,a,b}=duel();
  castAbility(world,a,'E',{targetId:b.id});
  applyTimedEffect(a,{type:'stun',remaining:.1},b);
  assert.equal(a.pendingAction,null);
  assert.equal(a.visualEvent,null);
  world.elapsedTime=1.25;
  updateAbilityCasts(world);
  assert.equal(world.projectiles.length,0);
});

test('Vigilant Sense expires with its tags after five seconds in the simulation',()=>{
  const {world,a,b}=duel();
  world.structures=[];
  b.isPlayer=true;
  b.x=a.x+700;
  castAbility(world,a,'W');
  b.x+=150;
  for(let i=0;i<99;i++)world.step(.05);
  assert.ok(visibleTo(world,a.team,b));
  assert.equal(world.zones.length,1);
  world.step(.05);
  assert.equal(world.zones.length,0);
  assert.ok(!visibleTo(world,a.team,b));
});
