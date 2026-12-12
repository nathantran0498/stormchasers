import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { CHAMPION_LIST } from '../src/data/champions/index.js';
import { itemsByKey } from '../src/data/equipment.js';
import { lanePoint } from '../src/data/map-config.js';
import { dist } from '../src/engine/math.js';
import { createMinion } from '../src/engine/entities.js';
import { updateBotChampionsAI } from '../src/engine/ai.js';
import { planPurchase, makePurchase, recordIncomingDamage } from '../src/engine/bot-shop.js';

test('3v3 opening has two scouts trading and backing off while teammates guard the outer turrets',()=>{
  const world = new GameWorld({playerChampionId:'meiko',enemyChampionId:'reeva',
    allies:['annalita','barnard'],opponents:['slayther','lesley']});
  const scouts = world.champions.filter(c=>['annalita','reeva'].includes(c.championId));
  const guards = world.champions.filter(c=>!c.isPlayer && !scouts.includes(c));
  const advanced = new Set(), backedOff = new Set(), poked = new Set();
  for (let frame=0;frame<35*30;frame++) {
    world.step(1/30);
    for (const bot of scouts) {
      const d = dist(bot,lanePoint(.5));
      if (d<180) advanced.add(bot);
      if (advanced.has(bot) && d>320) backedOff.add(bot);
      if (bot.cooldowns.Q>0) poked.add(bot);
    }
    if (frame%30===0 && frame>=300) for (const bot of guards) {
      assert.ok(world.structures.some(t=>t.team===bot.team && t.structureKind==='turret' && dist(t,bot)<t.attackRange));
    }
  }
  assert.equal(world.waveCount,0);
  assert.equal(backedOff.size,2);
  assert.ok(poked.size>0);
  for (let i=0;i<30*20;i++) world.step(1/30);
  assert.equal(world.waveCount,1);
  assert.ok(guards.some(c=>dist(c,lanePoint(.5))<400));
});

test('a bot uses its own potion to stay for a last hit just short of a component',()=>{
  const world = new GameWorld({playerChampionId:'meiko',enemyChampionId:'reeva'});
  const bot=world.enemyBot;
  updateBotChampionsAI(world,.04);
  updateBotChampionsAI(world,.04);
  assert.deepEqual(bot.inventory,['bow','potion']);
  Object.assign(bot,lanePoint(.5),{hp:300,gold:305});
  const minion=Object.assign(createMinion('caster','blue'),{x:bot.x+100,y:bot.y,hp:1});
  world.minions.push(minion);
  const decisions=[];
  world.onBotDecision=(_,d)=>decisions.push(d.kind);
  updateBotChampionsAI(world,.04);
  assert.deepEqual(decisions,['potion','last-hit']);
  assert.equal(bot.hp,450);
  assert.equal(bot.potionUntil,10);
  assert.ok(!bot.inventory.includes('potion'));
  assert.equal(world.player.gold,500);
  assert.ok(bot.recallEnd==null);
});

test('a bot withdraws to complete its Tier III item and recalls once safe',()=>{
  const world = new GameWorld({playerChampionId:'meiko',enemyChampionId:'reeva'});
  const bot=world.enemyBot;
  Object.assign(bot,lanePoint(.5),{inventory:['bow','arbalest','duelist'],gold:600});
  Object.assign(world.player,{x:bot.x+370,y:bot.y});
  let choice;
  world.onBotDecision=(_,d)=>choice=d.kind;
  updateBotChampionsAI(world,.04);
  assert.equal(choice,'reset-to-shop');
  Object.assign(world.player,lanePoint(.05));
  updateBotChampionsAI(world,.04);
  assert.equal(choice,'recall');
  assert.ok(bot.recallEnd>0);
});

test('every bot can finish five Tier III items and one pair of boots with staggered income',()=>{
  for (const {id} of CHAMPION_LIST) for (const income of [350,900,1300]) {
    const world=new GameWorld({playerChampionId:'meiko',enemyChampionId:id});
    const bot=world.enemyBot;
    for (let time=0;time*income<24000;time++) {
      if (income===350) recordIncomingDamage(bot,time,'magic',500);
      bot.gold+=income;
      for (let i=0;i<20;i++) {
        const plan=planPurchase(bot,time);
        if (!plan || plan.cost>bot.gold) break;
        assert.ok(makePurchase(world,bot,plan),id+' '+plan.key);
        assert.ok(bot.gold>=0);
      }
    }
    const gear=bot.inventory.map(k=>itemsByKey.get(k));
    assert.equal(gear.filter(i=>i?.tier===3).length,5,id+' '+bot.inventory);
    assert.equal(gear.filter(i=>i?.tier===2 && i.footwear).length,1,id);
  }
});

test('a new marksman scouts, pokes, farms and completes a build with no champion ID registration',()=>{
  const world=new GameWorld({playerChampionId:'meiko',enemyChampionId:'reeva',
    allies:['annalita','barnard'],opponents:['slayther','lesley']});
  const bot=world.enemyBot;
  bot.def={...bot.def,id:'test-marksman',ai:{damageType:'physical',skills:{Q:{purpose:'poke'}}}};
  bot.championId=bot.def.id;
  const actions=new Set();
  world.onBotDecision=(actor,d)=>{if(actor===bot) actions.add(d.kind);};
  for (let i=0;i<30*35;i++) world.step(1/30);
  assert.ok(actions.has('scout'));
  assert.ok(actions.has('poke'));
  Object.assign(bot,lanePoint(.5),{gold:305});
  Object.assign(world.player,lanePoint(.05));
  const minion=Object.assign(createMinion('caster','blue'),{x:bot.x+100,y:bot.y,hp:1});
  world.minions.push(minion);
  for (let i=0;i<30;i++) world.step(1/30);
  assert.ok(actions.has('last-hit'));
  assert.equal(bot.cs,1);
  bot.gold=3200;
  for (let i=0;i<30*35 && !bot.inventory.includes('storm');i++) world.step(1/30);
  assert.ok(bot.inventory.includes('storm'));
  assert.ok(!CHAMPION_LIST.some(c=>c.id===bot.championId));
});
