import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { equipment,itemsByKey } from '../src/data/equipment.js';
import { buyItem,undoPurchase,sellItem,purchaseQuote } from '../src/engine/equipment.js';
import { computeUnitStats } from '../src/engine/stats.js';
import { dealDamage } from '../src/engine/combat.js';
import { applyTimedEffect } from '../src/engine/status-effects.js';
import { getAbilityMaxCooldown,castAbility } from '../src/engine/ability-system.js';
import { lanePoint } from '../src/data/map-config.js';

const match=()=>new GameWorld({playerChampionId:'meiko',enemyChampionId:'reeva'});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);

test('Only one pair per champion, including full-bag upgrades and refunds',()=>{
  const w=match(),p=w.player;
  p.gold=w.enemyBot.gold=5000;
  assert.ok(buyItem(w,'boots'));
  assert.ok(buyItem(w,'agility',w.enemyBot));
  assert.ok(!buyItem(w,'boots',w.enemyBot));
  assert.ok(!buyItem(w,'boots'));
  for(const key of ['crossbow','crossbow','oak','oak','oak'])assert.ok(buyItem(w,key));
  assert.equal(purchaseQuote(itemsByKey.get('agility'),p.inventory).cost,250);
  assert.ok(buyItem(w,'agility'));
  const gold=p.gold;
  for(const item of equipment.filter(it=>it.footwear))assert.ok(!buyItem(w,item.key));
  assert.equal(p.gold,gold);
  assert.ok(undoPurchase(w));
  assert.deepEqual(p.inventory,['boots','crossbow','crossbow','oak','oak','oak']);
  assert.ok(sellItem(w,0));
  assert.ok(buyItem(w,'lifeline'));
});

test('Movement, regeneration, attack speed and life steal use the equipped pair',()=>{
  const w=match(),p=w.player,base=computeUnitStats(p);
  for(const [key,speed] of Object.entries({boots:15,agility:25,clarity:25,lifeline:20,fortification:20,nullmagic:20})){
    p.inventory=[key];
    const stats=computeUnitStats(p);
    assert.equal(stats.moveSpeed,base.moveSpeed+speed);
    if(key==='agility')near(stats.attackSpeed,base.attackSpeed*1.3);
    if(key==='clarity')near(stats.manaRegen,base.manaRegen*1.75);
    if(key==='lifeline'){
      assert.equal(stats.attackDamage,base.attackDamage+20);
      p.hp=200;
      const damage=dealDamage(w,p,w.enemyBot,100,'physical',{basic:true});
      near(p.hp,200+damage*.04);
    }
  }
});

test('Fortification reduces physical attacks only and Null-Magic shortens control, not displacement',()=>{
  const w=match(),p=w.player,b=w.enemyBot,base=computeUnitStats(p);
  p.inventory=['fortification'];
  assert.equal(computeUnitStats(p).armor,base.armor+35);
  near(dealDamage(w,b,p,30,'physical',{basic:true}),.88*dealDamage(w,b,p,30,'physical'));
  near(dealDamage(w,b,p,30,'magic',{basic:true}),dealDamage(w,b,p,30,'magic'));
  p.inventory=['nullmagic'];
  assert.equal(computeUnitStats(p).magicResist,base.magicResist+35);
  for(const type of ['slow','stun','taunt','fear','polymorph','root','airborne','reeled','stasis']){
    applyTimedEffect(p,{type,remaining:2},b);
    assert.equal(p.effects.find(e=>e.type===type).remaining,['airborne','reeled','stasis'].includes(type)?2:1.5);
  }
});

test('Cooldown reductions stack on active abilities and halve the adjusted Q cooldown on hit',()=>{
  const w=match(),p=w.player,b=w.enemyBot;
  p.inventory=['clarity','tidescript','runewell'];
  p.ranks={Q:1,W:1,E:1,R:1};
  const pos=lanePoint(.5);
  Object.assign(p,pos); Object.assign(b,pos,{x:pos.x+120,isPlayer:true});
  for(const slot of 'QWER')near(getAbilityMaxCooldown(p,slot),p.def.abilities[slot].cooldown[0]*.75);
  assert.ok(castAbility(w,p,'Q',b).ok);
  near(p.cooldowns.Q,4.5);
  for(let i=0;i<20;i++)w.step(.01);
  near(p.cooldowns.Q,2.05);
});
