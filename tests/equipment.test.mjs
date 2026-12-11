import { equipment } from '../src/data/equipment.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { createMinion } from '../src/engine/entities.js';
import { buyItem, slotQuantity, swapInventorySlots, minionGold, sellItem, undoPurchase } from '../src/engine/equipment.js';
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

test('every shop item can be bought at full price or assembled from its listed parts', () => {
  for (const item of equipment) {
    const w = match(), p = w.player;
    assert.ok(Number.isInteger(item.price) && item.price > 0, item.key);
    p.gold = item.price;
    assert.ok(buyItem(w,item.key),item.key);
    assert.equal(p.gold,0);
    assert.ok(undoPurchase(w));
    p.inventory = (item.parts ?? []).map(id => equipment[id].key);
    const fee = item.price - (item.parts ?? []).reduce((n,id) => n + equipment[id].price,0);
    assert.ok(fee >= 0);
    p.gold = fee;
    assert.ok(buyItem(w,item.key));
    assert.equal(p.gold,0);
    assert.deepEqual(p.inventory,[item.key]);
  }
});

test('potion stacks cap at five, move with hotkeys and consume, undo or sell one bottle', () => {
  const w = match(), p = w.player;
  p.gold = 6000;
  for(let i=0;i<6;i++) assert.ok(buyItem(w,'potion'));
  assert.deepEqual(p.inventory,['potion','potion']);
  assert.equal(slotQuantity(p,0),5);
  assert.ok(swapInventorySlots(p,0,5));
  assert.equal(slotQuantity(p,5),5);
  for(const key of ['oak','bow','shield','amore']) assert.ok(buyItem(w,key));
  for(let i=0;i<4;i++) assert.ok(buyItem(w,'potion'));
  assert.equal(buyItem(w,'potion'),false);
  assert.ok(swapInventorySlots(p,1,0));
  const saved=restoreWorld(createSave({name:'Scout',avatar:'reeva'},w).match);
  assert.ok(undoPurchase(saved));
  assert.equal(slotQuantity(saved.player,0),4);
  assert.ok(usePotion(saved,0));
  assert.equal(slotQuantity(saved.player,0),3);
  assert.ok(sellItem(saved,0));
  assert.equal(slotQuantity(saved.player,0),2);
  assert.equal(slotQuantity(saved.player,5),5);
});

test('melee and caster minions take unmitigated physical and magic hits', () => {
  for(const type of ['melee','caster']) {
    const w=match(), m=createMinion(type,'red');
    assert.equal(dealDamage(w,w.player,m,50,'physical'),50);
    assert.equal(dealDamage(w,w.player,m,50,'magic'),50);
  }
});

test('recall is interrupted by damage and completes after eight uninterrupted seconds', () => {
  const w = match(), p = w.player;
  p.x += 300;
  assert.ok(w.startRecall());
  dealDamage(w,w.enemyBot,p,10,'true');
  assert.equal(p.recallEnd,null);
  assert.ok(w.startRecall());
  for (let i=0;i<159;i++) w.step(.05);
  assert.notEqual(p.x,p.spawnX);
  w.step(.05);
  near(p.x,p.spawnX); near(p.y,p.spawnY);
  assert.equal(p.recallEnd,null);
});

test('minion waves start at 40s and every third wave adds one siege unit per side', () => {
  const w = match();
  w.elapsedTime = 39.99; w.updateWaveSpawner(0);
  assert.equal(w.minions.length,0);
  for (let wave=1; wave<=6; wave++) {
    w.elapsedTime = 10+wave*30;
    w.updateWaveSpawner(.05);
    w.updateWaveSpawner(2);
    for (const team of ['blue','red']) {
      const expected = ['melee','caster','caster','caster'];
      if (wave % 3 === 0) expected.push('siege');
      assert.deepEqual(w.minions.filter(m=>m.team===team).map(m=>m.minionType),expected);
    }
    w.minions=[];
  }
});

test('minion rewards pay the last hitter at any distance or a nearby observer exactly once', () => {
  const w=match(), p=w.player;
  for (const [distance,killer,type,gold,xp,cs] of [
    [700,p,'siege',60,90,1], [500,null,'melee',6.3,16.5,0],
    [501,null,'caster',0,0,0], [300,p,'caster',13,25,1],
  ]) {
    const m=createMinion(type,'red');
    Object.assign(m,{x:p.x+distance,y:p.y});
    const before=[p.gold,p.xp,p.cs];
    handleUnitDeath(w,m,killer); handleUnitDeath(w,m,killer);
    near(p.gold-before[0],gold); near(p.xp-before[1],xp); near(p.cs-before[2],cs);
  }
});

test('champion damage within ten seconds earns the kill on an allied minion finish', () => {
  const w=match(), p=w.player, t=w.enemyBot;
  dealDamage(w,p,t,1,'true');
  w.elapsedTime=10;
  dealDamage(w,createMinion('siege','blue'),t,10000,'true');
  assert.deepEqual([p.kills,p.assists,t.deaths],[1,0,1]);
});

test('undo refunds the latest remaining purchase in this visit, including after save and resume', () => {
  let w = match();
  const originalHp = w.player.hp;
  assert.ok(buyItem(w, 'oak'));
  assert.ok(buyItem(w, 'potion'));
  assert.ok(usePotion(w, 1));
  w = restoreWorld(createSave({name:'Scout',avatar:'reeva'},w).match);
  assert.ok(undoPurchase(w));
  assert.equal(w.player.gold,450);
  assert.equal(w.player.hp,originalHp);
  assert.equal(w.player.inventory.length,0);
  assert.equal(undoPurchase(w),false);
});

test('leaving the fountain clears refunds and a return visit permits sale for exactly 70%', () => {
  const w = match(), p = w.player;
  assert.ok(buyItem(w,'brittle'));
  p.x += 500;
  w.step(.05);
  assert.equal(sellItem(w,0),false);
  p.x = p.spawnX; p.y = p.spawnY;
  assert.equal(undoPurchase(w),false);
  assert.ok(sellItem(w,0));
  near(p.gold,387.5);
  assert.equal(sellItem(w,0),false);
});

test('life steal uses physical basic damage to health, including critical and low-health bonuses', () => {
  for (const [key,critical,ratio] of [['garnetedge',false,.06],['bloodhearth',false,.18],
      ['sanguinebow',false,.10],['sanguinebow',true,.16]]) {
    const w=match(), p=w.player, t=w.enemyBot;
    p.inventory=[key];p.hp=100;
    dealDamage(w,p,t,20,'physical');
    assert.equal(p.hp,100);
    const damage=dealDamage(w,p,t,80,'physical',{basic:true,critical});
    near(p.hp,100+damage*ratio);
  }
});

test('dueling equipment procs grant speed, slow, mana after casting, and a shield on the triggering hit', async () => {
  const {castAbility,updateAbilityCasts}=await import('../src/engine/ability-system.js');
  const w=match(),p=w.player,t=w.enemyBot;
  p.inventory=['twinwake','briarwheel','runewell'];p.ranks.W=1;p.hp=100;p.mana=200;
  assert.ok(castAbility(w,p,'W').ok);w.elapsedTime=p.pendingAction.releaseAt;updateAbilityCasts(w);
  const mana=p.mana;
  dealDamage(w,p,t,10,'physical',{basic:true,critical:true});
  assert.equal(p.mana,mana+35);
  near(p.hp,100+.03*computeUnitStats(p).maxHp);
  assert.ok(p.effects.some(e=>e.tag==='slipstream'));
  assert.ok(t.effects.some(e=>e.tag==='briarSnare'));
  dealDamage(w,p,t,10,'physical',{basic:true,critical:true});
  assert.equal(p.mana,mana+35);
  t.inventory=['veilwing'];t.hp=100;
  dealDamage(w,p,t,90,'true');
  assert.equal(t.hp,100);
  assert.ok(t.effects.some(e=>e.type==='breakawayShield'));
  assert.equal(t.breakawayReadyAt,w.elapsedTime+75);
});

test('Seamfinder uses current armor before penetration and applies the strongest passive once', () => {
  const w=match('reeva'), p=w.player, t=w.enemyBot;
  t.inventory=['linen','linen','linen','linen'];
  const hit = multiplier => {
    const stats = computeUnitStats(t);
    near(dealDamage(w,p,t,50,'physical',{basic:true}),
      calculateMitigatedDamage(50*multiplier,'physical',stats,computeUnitStats(p)));
  };
  assert.ok(computeUnitStats(t).armor >= 80);
  p.inventory=['riftbodkin'];near(computeUnitStats(p).armorPenPct,.12);hit(1.05);
  p.inventory.push('riftballista');hit(1.10);
  t.effects.push({type:'armorShred',pct:.5,remaining:3});
  hit(1);
});

test('Wardglass penetrates current MR and shares a single cast shield with Amber Ward', async () => {
  const {castAbility,updateAbilityCasts}=await import('../src/engine/ability-system.js');
  const w=match('annalita'), p=w.player, t=w.enemyBot;
  p.inventory=['amberward','wardglass'];t.inventory=['cloak','cloak'];p.ranks.W=1;
  near(computeUnitStats(p).magicPenPct,.30);
  near(dealDamage(w,p,t,100,'magic'),10000/(100+.7*computeUnitStats(t).magicResist));
  assert.ok(castAbility(w,p,'W',{x:p.x,y:p.y}).ok);
  w.elapsedTime=p.pendingAction.releaseAt;updateAbilityCasts(w);
  const shields=p.effects.filter(e=>e.tag==='amberVeil');
  assert.equal(shields.length,1);near(shields[0].amount,65+.15*computeUnitStats(p).abilityPower);
});

test('Giantfall scales with enemy maximum Health and attack type before armor mitigation', () => {
  for (const [hero,fraction] of [['reeva',.03],['slayther',.015]]) {
    const w=match(hero), p=w.player, t=w.enemyBot;
    p.inventory=['titanstring'];t.inventory=['brace','linen'];
    const defender=computeUnitStats(t), attacker=computeUnitStats(p);
    t.hp=defender.maxHp*.55;
    for (const critical of [false,true]) {
      const attack=critical ? 180 : 100;
      const expected=calculateMitigatedDamage(attack+defender.maxHp*fraction,'physical',defender,attacker);
      near(dealDamage(w,p,t,attack,'physical',{basic:true,critical}),expected);
    }
    near(dealDamage(w,p,t,10,'physical'),calculateMitigatedDamage(10,'physical',defender,attacker));
    near(dealDamage(w,p,createMinion('melee','red'),10,'physical',{basic:true}),10);
  }
});
