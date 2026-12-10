import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { createMinion } from '../src/engine/entities.js';
import { buyItem, minionGold } from '../src/engine/equipment.js';
import { calculateMitigatedDamage, computeUnitStats } from '../src/engine/stats.js';
import { dealDamage, handleUnitDeath, tryBasicAttack, updateBasicAttackWindups, updateEquipmentRecovery, usePotion } from '../src/engine/combat.js';
import { createSave, restoreWorld } from '../src/persistence/save-game.js';

function match(hero='slayther') {
  return new GameWorld({playerChampionId:hero, enemyChampionId:'reeva'});
}
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-7, a+' != '+b);

test('fountain purchases, fractional last-hit income and potion survive resume', () => {
  const w = match(), p = w.player;
  assert.equal(p.gold,500);
  assert.ok(buyItem(w,'amore')); assert.ok(buyItem(w,'potion'));
  assert.equal(buyItem(w,'potion'),false); assert.equal(p.gold,0);
  assert.equal(computeUnitStats(p).abilityPower,12);
  p.hp = 100;
  assert.ok(usePotion(w)); assert.equal(p.hp,250); assert.equal(usePotion(w),false);
  w.elapsedTime=5; updateEquipmentRecovery(w,p,computeUnitStats(p),5); assert.equal(p.hp,325);
  const resume=restoreWorld(createSave({name:'Scout',avatar:'reeva'},w).match);
  resume.elapsedTime=11; updateEquipmentRecovery(resume,resume.player,computeUnitStats(resume.player),6);
  assert.equal(resume.player.hp,400);
  assert.equal(minionGold('melee',89.99),21);assert.equal(minionGold('caster',90),13.2);
  w.elapsedTime=90;
  for(const type of ['melee','caster'])handleUnitDeath(w,createMinion(type,'red'),p);
  assert.equal(p.gold,34.5);
  p.gold=500;p.x+=500;assert.equal(buyItem(w,'bow'),false);
});

test('guaranteed critical basic hits deal 180% while physical abilities keep base damage', () => {
  const w=match(), p=w.player,t=w.enemyBot;
  t.x=p.x+70;t.y=p.y;
  p.inventory=Array(7).fill('dagger');
  assert.equal(computeUnitStats(p).critChance,100);
  const damage=computeUnitStats(p).attackDamage;
  const normal=dealDamage(w,p,t,damage,'physical');
  const hp=t.hp;
  assert.ok(tryBasicAttack(w,p,t));w.elapsedTime=1;updateBasicAttackWindups(w);
  near(hp-t.hp,normal*1.8);
});

test('starter passives distinguish primary attacks, ability damage and time since damage', () => {
  const w=match(),p=w.player,t=w.enemyBot;
  p.inventory=['oak','bow','amore','shield'];p.hp=100;p.mana=0;
  const dealt=dealDamage(w,p,t,100,'physical',{basic:true});near(p.hp,103+.04*dealt);
  const before=p.hp;
  const ability=dealDamage(w,p,t,100,'physical');near(p.hp-before,.33*.04*ability);
  w.elapsedTime=5;updateEquipmentRecovery(w,p,computeUnitStats(p),5);near(p.mana,5);
  dealDamage(w,t,p,1,'physical');
  const wounded=p.hp;
  w.elapsedTime=12.99;updateEquipmentRecovery(w,p,computeUnitStats(p),.01);near(p.hp,wounded);
  w.elapsedTime=13;updateEquipmentRecovery(w,p,computeUnitStats(p),.01);near(p.hp,wounded+5);
  w.elapsedTime=18;updateEquipmentRecovery(w,p,computeUnitStats(p),.01);near(p.hp,wounded+10);
  const minion=createMinion('caster','red');
  const abilityHit=dealDamage(w,p,minion,10,'physical');
  const basicHit=dealDamage(w,p,minion,10,'physical',{basic:true});near(basicHit,abilityHit*1.5);
});

test('flat and percent penetration ignore resistance using its current post-shred value', () => {
  const attacker = {armorPen:5, armorPenPct:.1, magicPen:8, magicPenPct:.2};
  const defender = {armor:100, baseArmor:100, magicResist:50, baseMagicResist:50};
  near(calculateMitigatedDamage(100,'physical',defender,attacker),10000/185);
  near(calculateMitigatedDamage(100,'physical',{...defender,armor:80},attacker),10000/167);
  near(calculateMitigatedDamage(100,'magic',defender,attacker),10000/132);
  near(calculateMitigatedDamage(100,'magic',{...defender,magicResist:40},attacker),10000/124);
  near(calculateMitigatedDamage(100,'physical',{...defender,armor:5},attacker),100);
  near(calculateMitigatedDamage(100,'true',defender,attacker),100);
  const p=match().player;
  p.inventory=['crescentfang','duskneedle'];
  const stats=computeUnitStats(p);
  assert.equal(stats.armorPen,5);
  assert.equal(stats.magicPen,10);
  near(stats.armorPenPct,.15);
});
