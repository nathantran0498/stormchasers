import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAMPIONS, CHAMPION_LIST } from '../src/data/champions/index.js';
import { RUNES, validRunes, recommendedRunes, choosePath } from '../src/data/runes.js';
import { chooseBotRunes } from '../src/engine/bot-runes.js';
import { GameWorld } from '../src/engine/game-world.js';
import { computeUnitStats as stats } from '../src/engine/stats.js';
import { dealDamage } from '../src/engine/combat.js';
import { equipRunes, runeCast, runeTakedown } from '../src/engine/runes.js';
import { playerStatuses } from '../src/ui/status-strip.js';
import { runeSnapshot } from '../src/ui/rune-hud.js';

test('solo and team builds use valid 2+1 pages with no unreachable team or Mana perks',()=>{
  const used=new Set();
  for (const def of CHAMPION_LIST) {
    const team=CHAMPION_LIST.filter(c=>c!==def).slice(0,2);
    for (const allies of [[],team]) {
      const page=chooseBotRunes(def,allies);
      assert.ok(validRunes(page),def.name);
      const paths=[page.primary,page.secondary];
      paths.forEach(key=>used.add(key));
      if (!allies.length) assert.ok(!paths.includes('changer') && !paths.includes('oath'));
      if (!def.stats.maxMana) assert.ok(!page.minors.some(id=>['reserve','clarity','wellspring'].includes(id)));
    }
  }
  assert.deepEqual(used,new Set(Object.keys(RUNES)));
  assert.equal(chooseBotRunes(CHAMPIONS.barnard).primary,'trance');
  assert.equal(chooseBotRunes(CHAMPIONS.barnard,[CHAMPIONS.reeva]).primary,'oath');
  assert.equal(chooseBotRunes(CHAMPIONS.antares,[CHAMPIONS.reeva]).secondary,'oath');
  assert.equal(chooseBotRunes(CHAMPIONS.antares,[CHAMPIONS.arin]).secondary,'trance');
});

test('3v3 bot pages are independent of the opposing draft and preserve the player selection',()=>{
  const runes={primary:'trance',secondary:'rapid',minors:['impact','resolve','tempo']};
  for (const opponents of [['arin','meiko'],['annalita','barnard']]) {
    const w=new GameWorld({playerChampionId:'lesley',enemyChampionId:'verosa',
      allies:['antares','barnard'],opponents,runes});
    for (const c of w.champions) {
      const {primary,secondary,minors}=c.runes;
      const friends=w.champions.filter(u=>u.team===c.team && c!==u).map(u=>u.def);
      assert.deepEqual({primary,secondary,minors},c.isPlayer?runes:chooseBotRunes(c.def,friends));
    }
    assert.equal(w.champions[2].runes.secondary,'oath');
  }
});

test('minor timers are independent of buffs and Major cooldown resets, even through death',()=>{
  const w=new GameWorld({playerChampionId:'ciara',enemyChampionId:'arin'});
  const {player:p,enemyBot:e}=w;
  equipRunes(p,{primary:'trance',secondary:'finisher',minors:['impact','resolve','pursuit']});
  runeCast(p,'Q',{},0);
  dealDamage(w,e,p,10,'physical',{basic:true});
  dealDamage(w,p,e,10,'physical',{basic:true,hinders:true});
  const timers=()=>Object.fromEntries(playerStatuses(w).filter(x=>x.minor && x.negative).map(x=>[x.minor,x.remaining]));
  assert.deepEqual(timers(),{impact:12,resolve:10,pursuit:30});
  assert.ok(playerStatuses(w).some(x=>x.type==='runeResolve' && !x.negative));
  p.alive=false;
  w.elapsedTime=10;
  assert.deepEqual(timers(),{impact:2,pursuit:20});
  w.elapsedTime=30;
  assert.deepEqual(timers(),{});
});

test('the HUD follows the actual Finisher hit, charge scaling, level and takedown reset',()=>{
  const w=new GameWorld({playerChampionId:'ciara',enemyChampionId:'arin'});
  const {player:p,enemyBot:e}=w;
  equipRunes(p,{primary:'finisher',secondary:'rapid',minors:['pierce','pursuit','sustain']});
  const read=()=>runeSnapshot('finisher',p,stats(p),w.elapsedTime);
  e.hp=150;
  dealDamage(w,p,e,1,'physical',{basic:true});
  assert.equal(read().count,1);
  assert.equal(read().clock,'40');
  assert.ok(playerStatuses(w).some(x=>x.minor==='sustain' && x.remaining===12));
  const prev=read().summary;
  p.level=12;
  assert.notEqual(read().summary,prev);
  w.elapsedTime=35.8;
  assert.equal(read().clock,'4.2');
  runeTakedown(p);
  assert.equal(read().clock,'');
  assert.match(read().summary,/Ready/);
});

test('all ten live summaries resolve, Blood Pact stacks have no cooldown',()=>{
  const w=new GameWorld({playerChampionId:'slayther',enemyChampionId:'arin'});
  for (const key in RUNES) {
    const p=w.player;
    equipRunes(p,choosePath(recommendedRunes(p.def),'primary',key));
    dealDamage(w,p,w.enemyBot,1,'physical',{basic:true});
    const state=runeSnapshot(key,p,stats(p),0);
    assert.ok(state.summary && !/undefined|NaN/.test(state.summary),key);
    if (key==='blood') {
      assert.equal(state.clock,'');
      assert.match(state.summary,/1\/5 stacks/);
    }
  }
});
