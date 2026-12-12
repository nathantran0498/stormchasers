import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { computeUnitStats } from '../src/engine/stats.js';
import { dealDamage } from '../src/engine/combat.js';
import { castAbility } from '../src/engine/ability-system.js';

const match=()=>new GameWorld({playerChampionId:'annalita',enemyChampionId:'reeva'});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);

test('Blackstone reduces critical attacks before flat reduction, never spells or true damage',()=>{
  const w=match(), p=w.player,b=w.enemyBot;
  p.inventory=['blackstone'];
  const hit=options=>dealDamage(w,b,p,100,'physical',options);
  const normal=hit({slot:'Q'});
  near(hit({basic:true}),normal-12);
  near(hit({basic:true,critical:true}),normal*.8-12);
  near(dealDamage(w,b,p,100,'true',{basic:true}),100);
});

test('Redfang grants speed and a real shield that cannot refresh before ten seconds',()=>{
  const w=match(),p=w.player,b=w.enemyBot;
  p.inventory=['redfang'];
  const base=computeUnitStats(p);
  const hit=()=>dealDamage(w,p,b,10,'physical',{basic:true});
  hit();
  near(computeUnitStats(p).moveSpeed,base.moveSpeed*1.15);
  near(dealDamage(w,b,p,100,'true'),100-base.maxHp*.05);
  w.elapsedTime=9.99;
  hit();
  assert.ok(!p.effects.some(e=>e.type==='redfangShield'));
  w.elapsedTime=10;
  hit();
  assert.ok(p.effects.some(e=>e.type==='redfangShield'));
});

test('Citrine Mantle scales with AP and armor, sharing one shield with Amber Ward',()=>{
  const w=match(),p=w.player;
  p.inventory=['citrine','amberward'];
  p.ranks.Q=1;
  const stats=computeUnitStats(p);
  assert.ok(castAbility(w,p,'Q',{x:p.x+150,y:p.y}).ok);
  for(let i=0;i<40;i++) w.step(.01);
  const shields=p.effects.filter(e=>e.type==='amberShield');
  assert.equal(shields.length,1);
  near(shields[0].amount,60+.15*stats.abilityPower+.25*stats.armor);
  near(p.amberReadyAt,16+p.def.abilities.Q.castTime);
});

test('Stand Guard compares Sentinel and Oathwall by damage type across allies',()=>{
  const w=new GameWorld({playerChampionId:'meiko',enemyChampionId:'reeva',allies:['barnard','verosa']});
  const [p,b,a,c]=w.champions;
  const hit=type=>dealDamage(w,b,p,20,type);
  const physical=hit('physical'),magic=hit('magic');
  Object.assign(a,{x:p.x+375,y:p.y,inventory:['sentinel']});
  Object.assign(c,{x:p.x,y:p.y,inventory:['oathwall']});
  near(hit('physical'),physical*.88);
  near(hit('magic'),magic*.91);
  near(hit('true'),20);
  c.alive=false;
  near(hit('magic'),magic*.95);
  a.x++;
  near(hit('physical'),physical);
});
