import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { buyItem, undoPurchase } from '../src/engine/equipment.js';
import { dealDamage } from '../src/engine/combat.js';
import { computeUnitStats } from '../src/engine/stats.js';
import { createChampion } from '../src/engine/entities.js';
import { createSave, restoreWorld } from '../src/persistence/save-game.js';

const match = () => new GameWorld({playerChampionId:'annalita',enemyChampionId:'reeva'});
test('mana regeneration scales with level and upgrades credit owned components even at six slots', () => {
  const w = match(), p = w.player;
  p.level = 10;
  const regen = computeUnitStats(p).manaRegen;
  p.gold = 3000;
  for (const key of ['dewdrop','tome','potion','potion','potion','potion']) assert.ok(buyItem(w,key));
  assert.equal(computeUnitStats(p).manaRegen,regen*1.5);
  const inventory = [...p.inventory], gold = p.gold;
  assert.ok(buyItem(w,'dawncenser'));
  assert.equal(p.gold,gold-300);
  assert.ok(buyItem(w,'dawnbeacon'));
  assert.equal(computeUnitStats(p).manaRegen,regen*2);
  const saved = restoreWorld(createSave({name:'Scout',avatar:'reeva'},w).match);
  assert.ok(undoPurchase(saved));
  assert.ok(undoPurchase(saved));
  assert.deepEqual(saved.player.inventory,inventory);
  assert.equal(saved.player.gold,gold);
});

test('nearby ally receives the strongest guard aura, Kindle heal and shield, and Crosswind haste', () => {
  const w=match(), owner=w.player, enemy=w.enemyBot;
  const ally=createChampion(owner.def,owner.team);
  Object.assign(ally,{x:owner.x+100,y:owner.y,hp:100});
  w.champions.push(ally);
  const normal=dealDamage(w,enemy,ally,10,'physical');
  owner.inventory=['watchplate','oathwall','dawnbeacon','stormchoir'];
  const reduced=dealDamage(w,enemy,ally,10,'physical');
  assert.ok(Math.abs(reduced-normal*.91)<1e-9);
  const hp=ally.hp;
  dealDamage(w,owner,enemy,1,'true');
  assert.ok(ally.hp>hp);
  assert.equal(owner.missionStats.healing,ally.hp-hp);
  assert.equal(ally.effects.find(e=>e.type==='msBonus').pct,.15);
  assert.equal(enemy.effects.find(e=>e.type==='slow').pct,.25);
  assert.equal(dealDamage(w,enemy,ally,30,'true'),0);
  assert.equal(owner.missionStats.shielding,30);
  const shield=ally.effects.find(e=>e.type==='kindleShield').amount;
  dealDamage(w,owner,enemy,1,'true');
  assert.equal(ally.effects.find(e=>e.type==='kindleShield').amount,shield);
  ally.x+=500;
  assert.equal(dealDamage(w,enemy,ally,100,'true'),100-shield);
  assert.equal(dealDamage(w,enemy,ally,10,'physical'),normal);
});

test('support finishers credit both Tier II items and restore them on undo', () => {
  for (const [first,second,result,fee] of [
    ['dawncenser','amberward','dawnbeacon',400],
    ['galebell','hourglass','stormchoir',300]
  ]) {
    const w=match(), p=w.player;
    p.gold=2100+fee;
    for (const key of [first,second,result]) assert.ok(buyItem(w,key));
    assert.equal(p.gold,0);
    assert.deepEqual(p.inventory,[result]);
    assert.ok(undoPurchase(w));
    assert.deepEqual(p.inventory,[first,second]);
    assert.equal(p.gold,fee);
  }
});

test('Amber Veil absorbs damage after a cast and Borrowed Time requires magic damage to Health', async () => {
  const {castAbility,updateAbilityCasts} = await import('../src/engine/ability-system.js');
  const w=match(), p=w.player, enemy=w.enemyBot;
  p.inventory=['amberward','hourglass'];
  p.ranks.Q=1;
  assert.ok(castAbility(w,p,'Q',{x:p.x+100,y:p.y}).ok);
  w.elapsedTime=p.pendingAction.releaseAt;
  updateAbilityCasts(w);
  assert.equal(p.effects.find(e=>e.type==='amberShield').amount,45.5);
  assert.equal(dealDamage(w,enemy,p,5,'magic'),0);
  assert.equal(p.borrowedTimeReadyAt,undefined);
  dealDamage(w,enemy,p,110,'physical');
  assert.equal(p.borrowedTimeReadyAt,undefined);
  dealDamage(w,enemy,p,10,'magic');
  const ready=p.borrowedTimeReadyAt;
  assert.equal(ready,w.elapsedTime+10);
  assert.equal(p.effects.find(e=>e.tag==='borrowedTime').pct,.10);
  w.elapsedTime+=1;
  dealDamage(w,enemy,p,10,'magic');
  assert.equal(p.borrowedTimeReadyAt,ready);
});
