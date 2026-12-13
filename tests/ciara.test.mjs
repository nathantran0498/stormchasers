import test from 'node:test';
import assert from 'node:assert/strict';
import {GameWorld} from '../src/engine/game-world.js';
import {castAbility,updateAbilityCasts} from '../src/engine/ability-system.js';
import {ciaraBasicHit,updateFencing,updateDuetBoundaries} from '../src/engine/ciara.js';
import {dealDamage,tryBasicAttack,updateBasicAttackWindups} from '../src/engine/combat.js';
import {applyTimedEffect,updateUnitEffects} from '../src/engine/status-effects.js';
import {computeUnitStats} from '../src/engine/stats.js';
import {lanePoint} from '../src/data/map-config.js';

function duel() {
  const world=new GameWorld({playerChampionId:'ciara',enemyChampionId:'verosa'});
  const c=world.player, enemy=world.enemyBot;
  Object.assign(c,lanePoint(.5),{mana:1000,ranks:{Q:1,W:1,E:1,R:3},facing:0});
  Object.assign(enemy,{x:c.x+100,y:c.y});
  return {world,c,enemy};
}
function cast(world,c,slot,payload={}){
  assert.ok(castAbility(world,c,slot,payload).ok);
  if(c.pendingAction){
    world.elapsedTime=c.pendingAction.releaseAt;
    updateAbilityCasts(world);
  }
}
test('Fencing Dash travels to the cursor, refunds a champion hit and builds Flourish before the next attack',()=>{
  const {world,c,enemy}=duel();const x=c.x;
  cast(world,c,'Q',{x:x+60,y:c.y});
  world.elapsedTime+=.09;updateFencing(world);assert.ok(c.x>x && c.x<x+60);
  world.elapsedTime+=.091;updateFencing(world);
  assert.equal(c.cooldowns.Q,4);
  const hp=enemy.hp;ciaraBasicHit(world,c,enemy);
  assert.equal(hp-enemy.hp,4);assert.equal(c.effects.find(e=>e.type==='flourish').stacks,2);
  updateUnitEffects(world,c,3.01,dealDamage);
  assert.ok(c.effects.some(e=>e.type==='flourish'));
  updateUnitEffects(world,c,1,dealDamage);
  assert.ok(!c.effects.some(e=>e.type==='flourish'));
});
test('instant directional parry distinguishes frontal and rear hits, riposting hard control once',()=>{
  const {world,c,enemy}=duel();
  cast(world,c,'W',{x:enemy.x,y:enemy.y});
  assert.equal(dealDamage(world,enemy,c,50,'true'),0);
  applyTimedEffect(c,{type:'stun',remaining:1},enemy);
  const before=enemy.hp;updateFencing(world);assert.ok(enemy.hp<before);
  assert.ok(!c.effects.some(e=>e.type==='stun'));
  enemy.x=c.x-100;assert.equal(dealDamage(world,enemy,c,50,'true'),50);
});
test('Frenzied Strike ends on hit three and slows, Final Duet follows Ciara',()=>{
  const {world,c,enemy}=duel();
  const speed=computeUnitStats(c).attackSpeed;
  cast(world,c,'E');assert.ok(computeUnitStats(c).attackSpeed>speed);
  for(let i=0;i<3;i++)ciaraBasicHit(world,c,enemy);
  assert.equal(computeUnitStats(c).attackSpeed,speed);
  assert.ok(enemy.effects.some(e=>e.type==='slow'));
  cast(world,c,'R');assert.equal(dealDamage(world,enemy,c,100,'true'),25);
  enemy.x+=450;assert.equal(dealDamage(world,enemy,c,100,'true'),0);
  c.x+=450;assert.equal(dealDamage(world,enemy,c,100,'true'),25);
  enemy.x=c.x+c.def.abilities.R.radius;
  assert.equal(dealDamage(world,enemy,c,100,'true'),25);
  enemy.x+=.01;
  assert.equal(dealDamage(world,enemy,c,100,'true'),0);
  updateUnitEffects(world,c,8,dealDamage);
  assert.equal(dealDamage(world,enemy,c,100,'true'),100);
});

test('Flourish flashes once at four stacks and rearms after expiry', () => {
  const {world,c,enemy} = duel();
  const mark = () => c.effects.find(e => e.type === 'flourish');
  const hit = () => ciaraBasicHit(world,c,enemy);
  hit(); hit(); hit();
  assert.equal(mark().fullSince, undefined);
  world.elapsedTime = 2;
  hit();
  assert.equal(mark().fullSince, 2);
  world.elapsedTime = 3;
  hit();
  assert.equal(mark().fullSince, 2);
  updateUnitEffects(world,c,4.01,dealDamage);
  world.elapsedTime = 7;
  hit(); hit(); hit(); hit();
  assert.equal(mark().fullSince, 7);
});

test('fencing feedback distinguishes a block, hard control, retort and the two Duet defenses', () => {
  const {world,c,enemy}=duel();
  const styles=()=>world.vfx.filter(v=>v.type==='fencing').map(v=>v.style);
  cast(world,c,'W',{x:enemy.x,y:enemy.y});
  dealDamage(world,enemy,c,40,'physical');
  assert.deepEqual(styles(),['block']);
  applyTimedEffect(c,{type:'root',remaining:1},enemy);
  updateFencing(world);
  assert.deepEqual(styles(),['block','guardRing','riposte']);
  updateUnitEffects(world,c,1,dealDamage);
  cast(world,c,'R');
  updateDuetBoundaries(world);
  dealDamage(world,enemy,c,40,'physical');
  enemy.x=c.x+350;
  updateDuetBoundaries(world);
  dealDamage(world,enemy,c,40,'physical');
  enemy.x=c.x+100;
  updateDuetBoundaries(world);
  updateDuetBoundaries(world);
  assert.deepEqual(styles().slice(-2),['inside','outside']);
  assert.equal(world.vfx.filter(v=>v.type==='duetCrossing').length,1);
});

test('normal attacks cue four alternating cuts only at release; frenzy keeps its three beats',()=>{
  const {world,c,enemy}=duel();
  const attack=()=>{
    c.attackCooldown=0;
    assert.ok(tryBasicAttack(world,c,enemy));
    const before=world.vfx.length;
    world.elapsedTime=c.pendingAction.releaseAt-.01;
    updateBasicAttackWindups(world);
    assert.equal(world.vfx.length,before);
    world.elapsedTime+=.01;
    updateBasicAttackWindups(world);
    const cut=world.vfx.slice(before).find(v=>v.style==='thrust');
    assert.equal(cut.targetId,enemy.id);
    return cut;
  };
  assert.deepEqual(Array.from({length:4},()=>attack().variant),[0,1,2,3]);
  cast(world,c,'E');
  assert.deepEqual(Array.from({length:3},()=>attack().beat),[1,2,3]);
});

test('dash leaves a silver hit cue only for the selected enemy',()=>{
  for(const hit of [false,true]){
    const {world,c,enemy}=duel();
    enemy.x=c.x+(hit?300:500);
    cast(world,c,'Q',{x:c.x+240,y:c.y});
    world.elapsedTime+=.19;
    updateFencing(world);
    assert.deepEqual(world.vfx.filter(v=>v.style==='pierce').map(v=>v.targetId),hit?[enemy.id]:[]);
  }
});

test('guard feedback distinguishes a miss, a block, ranged control and a melee counter',()=>{
  const {world,c,enemy}=duel();
  const active=()=>world.vfx.filter(v=>v.type==='parryResult'&&v.elapsed<v.duration).map(v=>v.style);
  cast(world,c,'W',{x:enemy.x,y:enemy.y});
  enemy.x=c.x-90;
  dealDamage(world,enemy,c,30,'physical');
  assert.deepEqual(active(),[]);
  enemy.x=c.x+225;
  dealDamage(world,enemy,c,30,'physical');
  assert.deepEqual(active(),['block']);
  applyTimedEffect(c,{type:'stun',remaining:1},enemy);
  updateFencing(world);
  assert.deepEqual(active(),['guardRing']);
  enemy.x=c.x+110;
  applyTimedEffect(c,{type:'stun',remaining:1},enemy);
  updateFencing(world);
  assert.deepEqual(active(),['riposte']);
});

test('blocked Crystallize never displays a false stasis message',()=>{
  const world=new GameWorld({playerChampionId:'ciara',enemyChampionId:'annalita'});
  const c=world.player,enemy=world.enemyBot;
  Object.assign(c,lanePoint(.5),{ranks:{W:1}});
  Object.assign(enemy,{x:c.x+240,y:c.y,ranks:{R:1},mana:500});
  cast(world,c,'W',{x:enemy.x,y:enemy.y});
  cast(world,enemy,'R',{targetId:c.id});
  updateFencing(world);
  assert.ok(!c.effects.some(e=>e.type==='stasis'));
  assert.ok(!world.vfx.some(e=>e.text==='STASIS'));
  assert.ok(world.vfx.some(e=>e.type==='parryResult'&&e.style==='guardRing'));
});

test('Fencing Dash procs a single attack hit, keeps Q credit and consumes one Frenzy charge',()=>{
  const {world,c,enemy}=duel();
  c.inventory=['bow','garnetedge','wellhilt'];
  c.mana=220;
  c.hp-=200;
  ciaraBasicHit(world,c,enemy);
  cast(world,c,'E');
  c.attackCooldown=.7;
  const mana=c.mana, hp=c.hp;
  cast(world,c,'Q',{x:enemy.x,y:enemy.y});
  world.elapsedTime+=.19;
  updateFencing(world);
  const hits=enemy.championDamage;
  assert.deepEqual(hits.map(h=>h.slot),['Q','P','E']);
  assert.equal(hits[1].amount,4);
  assert.equal(c.effects.find(e=>e.type==='flourish').stacks,2);
  assert.equal(c.effects.find(e=>e.type==='frenzy').charges,2);
  assert.ok(Math.abs(c.hp-hp-3-.06*hits[0].amount)<1e-6);
  assert.equal(c.mana,mana-35+20);
  assert.equal(c.attackCooldown,.7);
  assert.equal(c.missionStats.abilityDamage,c.missionStats.damage);
});

test('Missing or parried Fencing Dash cannot spend Frenzy or trigger item hits',()=>{
  for (const miss of [false,true]) {
    const {world,c,enemy}=duel();
    c.inventory=['redfang'];
    cast(world,c,'E');
    if (miss) enemy.x+=500;
    else enemy.effects.push({type:'retorquere',remaining:.75,angle:Math.PI});
    cast(world,c,'Q',{x:c.x+60,y:c.y});
    world.elapsedTime+=.19;
    updateFencing(world);
    assert.equal(c.effects.find(e=>e.type==='frenzy').charges,3);
    assert.ok(!c.effects.some(e=>e.type==='redfangShield'));
  }
});

test('Final Duet tracks a dash and walking, triggers a crossing, and disappears on death',()=>{
  const {world,c,enemy}=duel();
  enemy.isPlayer=true;
  enemy.x=c.x+325;
  cast(world,c,'R');
  const ring=world.vfx.find(v=>v.type==='ballroom');
  updateDuetBoundaries(world);
  assert.equal(dealDamage(world,enemy,c,100,'true'),0);
  const start=c.x;
  cast(world,c,'Q',{x:c.x+150,y:c.y});
  const advance=n=>{
    for(let i=0;i<n;i++){
      world.step(.01);
      assert.deepEqual([ring.x,ring.y],[c.x,c.y]);
    }
  };
  advance(22);
  assert.ok(c.x>start+100);
  assert.equal(world.vfx.filter(v=>v.type==='duetCrossing').length,1);
  assert.equal(dealDamage(world,enemy,c,100,'true'),25);
  world.issuePlayerMove(start-150,c.y);
  advance(60);
  assert.ok(enemy.x-c.x>ring.radius);
  assert.equal(dealDamage(world,enemy,c,100,'true'),0);
  enemy.x=c.x+100;
  dealDamage(world,enemy,c,99999,'true');
  world.step(.01);
  assert.ok(!world.vfx.includes(ring));
});
