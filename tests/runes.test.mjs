import test from 'node:test';
import assert from 'node:assert/strict';
import { RUNES, chooseMinor, choosePath, recommendedRunes, validRunes } from '../src/data/runes.js';
import { GameWorld } from '../src/engine/game-world.js';
import { createMinion } from '../src/engine/entities.js';
import { castAbility, updateAbilityCasts } from '../src/engine/ability-system.js';
import { dealDamage, healUnit } from '../src/engine/combat.js';
import { computeUnitStats as stats, calculateMitigatedDamage } from '../src/engine/stats.js';
import { applyTimedEffect, updateUnitEffects } from '../src/engine/status-effects.js';
import { equipRunes, updateRunes, runeCast } from '../src/engine/runes.js';
import { playerStatuses } from '../src/ui/status-strip.js';
import { moveUnitToward } from '../src/engine/ai.js';
import { lanePoint } from '../src/data/map-config.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const attack={basic:true};
function setup(primary, secondary, minors, hero='slayther') {
  const w=new GameWorld({playerChampionId:hero,enemyChampionId:'reeva',allies:['arin'],opponents:['lesley']});
  const [p,e,ally,other]=w.champions;
  const page={primary,secondary,minors};
  assert.ok(validRunes(page));
  equipRunes(p,page);
  Object.assign(p,lanePoint(.5),{mana:stats(p).maxMana,ranks:{Q:1,W:1,E:1,R:1}});
  Object.assign(e,{x:p.x+80,y:p.y});
  Object.assign(other,{x:p.x-90,y:p.y});
  return {w,p,e,ally,other};
}

test('every path exchange keeps two distinct keystones and exactly 2+1 legal bonuses',()=>{
  let page=recommendedRunes({role:'Mage'});
  for(const side of ['primary','secondary']) for(const key in RUNES) {
    page=choosePath(page,side,key);
    assert.equal(page[side],key);
    assert.ok(validRunes(page));
    for(const [id] of RUNES[key].minors) {
      page=chooseMinor(page,side,id);
      assert.ok(validRunes(page));
    }
  }
  assert.ok(!validRunes({...page,secondary:page.primary}));
  assert.ok(!validRunes({...page,minors:Array(3).fill('tempo')}));
  const w=new GameWorld({playerChampionId:'reeva',enemyChampionId:'slayther',
    allies:['arin','antares'],opponents:['verosa','barnard'],runes:page});
  assert.equal(w.player.runes.primary,page.primary);
  assert.ok(w.champions.every(c=>validRunes(c.runes)&&c.hp===stats(c).maxHp));
  assert.equal(new Set(w.champions.map(c=>c.runes.ready)).size,6);
});

test('Rapid Fire and Break the Trance operate together, with healing, health growth and assist refresh',()=>{
  const {w,p,e,ally,other}=setup('rapid','trance',['tempo','sustain','vitality']);
  assert.equal(p.hp,p.def.stats.maxHp+15);
  const base=p.def.stats.attackSpeed;
  close(stats(p).attackSpeed,base*1.06);
  p.hp-=100;
  const hit=target=>dealDamage(w,p,target,1,'true',attack);
  hit(e);
  close(p.hp,stats(p).maxHp-95);
  const debuff=playerStatuses({...w,player:e,findUnitById:id=>w.findUnitById(id)}).find(s=>s.negative);
  assert.equal(debuff.rune,'trance');
  assert.match(debuff.source,/Slayther/);
  close(dealDamage(w,e,p,100,'true'),88);
  hit(other); hit(e); hit(e);
  assert.equal(p.runes.chain.times.length,2);
  w.elapsedTime=6.1; hit(e);
  assert.equal(p.runes.chain.times.length,1);
  hit(e); hit(e);
  close(stats(p).attackSpeed,base*1.36);
  assert.equal(p.runes.ready.rapid,14.1);
  updateUnitEffects(w,p,2,dealDamage);
  dealDamage(w,ally,e,2000,'true');
  assert.equal(p.assists,1);
  assert.equal(p.effects.find(f=>f.type==='rapidFire').remaining,4.5);
  updateUnitEffects(w,p,4.51,dealDamage);
  close(stats(p).attackSpeed,base*1.06);
  p.level=2;
  assert.equal(stats(p).maxHp,Math.round(p.def.stats.maxHp+22+.736*p.def.stats.hpPerLevel));
});

test('Payday pays once on four minion last hits and Clarity obeys its cooldown',()=>{
  const {w,p}=setup('rapid','changer',['bounty','tempo','clarity']);
  p.mana=0;
  const kill=()=>dealDamage(w,p,createMinion('melee','red'),5000,'true');
  const start=p.gold;
  for(let i=0;i<4;i++) kill();
  assert.equal(p.gold-start,4*21+3);
  close(p.mana,stats(p).maxMana*.075);
  w.elapsedTime=20;
  kill();
  close(p.mana,stats(p).maxMana*(1-.925**2));
});

test('Hold Fast, Heavy Impact and Defiance apply only to eligible damage and control',()=>{
  const {w,p,e}=setup('trance','changer',['resolve','impact','tenacity']);
  const before=stats(p);
  dealDamage(w,e,p,1,'true');
  close(stats(p).armor,before.armor*1.05);
  close(stats(p).magicResist,before.magicResist*1.05);
  applyTimedEffect(p,{type:'stun',remaining:2},e);
  close(p.effects.find(x=>x.type==='stun').remaining,1.9);
  updateUnitEffects(w,p,4.1,dealDamage);
  dealDamage(w,e,p,1,'true');
  close(stats(p).armor,before.armor);
  const control={slot:'Q',hinders:true};
  close(dealDamage(w,p,e,100,'true',{slot:'Q'}),100);
  close(dealDamage(w,p,e,100,'true',control),106);
  close(dealDamage(w,p,e,100,'true',control),100);
});

for (const magic of [false,true]) test('Finisher applies one adaptive packet and resets on a takedown, magic = '+magic,()=>{
  const {w,p,e}=setup('finisher','trance',['adaptive','pierce','vitality']);
  if(magic) p.inventory=['staff','staff'];
  const s=stats(p);
  assert.equal(s.armorPen,4);
  assert.equal(s.magicPen,4);
  if(magic) assert.equal(s.abilityPower,142);
  else assert.equal(s.attackDamage,p.def.stats.attackDamage+8);
  e.hp=stats(e).maxHp*.35;
  dealDamage(w,p,e,1,'true');
  assert.equal(p.runes.charges,0);
  const before=e.hp;
  dealDamage(w,p,e,1,'true');
  close(before-e.hp,1+calculateMitigatedDamage(12+.15*s.attackDamage+.125*s.abilityPower,magic?'magic':'physical',stats(e),s));
  assert.equal(p.runes.ready.finisher,40);
  dealDamage(w,p,e,2000,'true');
  assert.equal(p.runes.charges,1);
  assert.equal(p.runes.ready.finisher,0);
});

test('a released movement skill primes Pursuit for just one attack',()=>{
  const {w,p,e}=setup('finisher','rapid',['pursuit','pierce','tempo'],'ciara');
  assert.ok(castAbility(w,p,'Q',{x:p.x+40,y:p.y}).ok);
  assert.ok(!p.runes.primed);
  w.elapsedTime=p.pendingAction.releaseAt;
  updateAbilityCasts(w);
  assert.ok(playerStatuses(w).some(s=>s.type==='runePursuit'));
  close(dealDamage(w,p,e,100,'true',attack),109);
  close(dealDamage(w,p,e,100,'true',attack),100);
  close(p.runes.ready.pursuit,w.elapsedTime+30);
});

test('Gamechanger counts distinct opponents on one cast, Grace increases actual healing and shields',()=>{
  const {w,p,e,other}=setup('changer','trance',['grace','tenacity','vitality']);
  const base=stats(p);
  p.hp-=200;
  close(healUnit(w,p,40),43);
  applyTimedEffect(p,{type:'test',remaining:2,shieldAgainst:'all',amount:100},p);
  close(p.effects[0].amount,107.5);
  const cast=()=>{
    p.cooldowns.Q=0;
    assert.ok(castAbility(w,p,'Q',{}).ok);
    w.elapsedTime=p.pendingAction.releaseAt;
    updateAbilityCasts(w);
  };
  other.x=p.x+500;
  cast();
  dealDamage(w,p,e,1,'true',{slot:'Q',area:true});
  other.x=p.x-80;
  e.x=p.x+500;
  cast();
  assert.ok(!p.runes.ready.changer);
  e.x=p.x+80;
  cast();
  close(p.hp,base.maxHp-157+157*.06*1.075);
  for(const k of ['armor','moveSpeed','abilityPower']) close(stats(p)[k],base[k]+10);
  close(p.runes.ready.changer,w.elapsedTime+25);
  updateUnitEffects(w,p,3.1,dealDamage);
  close(stats(p).armor,base.armor);
});


test('Arcane Echo requires different spells against one target and respects its cooldown',()=>{
  const {w,p,e,other}=setup('echo','oath',['insight','haste','reserve'],'annalita');
  const s=stats(p);
  assert.equal(s.abilityPower,9);
  assert.equal(s.cooldownReduction,5);
  assert.equal(s.maxMana,p.def.stats.maxMana+100);
  const hit=(target,slot)=>dealDamage(w,p,target,1,'true',{slot});
  hit(e,'Q');hit(other,'W');hit(e,'Q');
  assert.equal(p.runes.ready.echo,undefined);
  w.elapsedTime=4.01;
  hit(e,'W');
  assert.equal(p.runes.ready.echo,undefined);
  const before=e.hp;
  hit(e,'R');
  close(before-e.hp,1+calculateMitigatedDamage(20+.15*9,'magic',stats(e),s));
  close(p.runes.ready.echo,19.01);
  hit(e,'W');hit(e,'R');
  assert.equal(e.championDamage.filter(h=>h.slot==='echo').length,1);
});

test('Guardian’s Oath shields the endangered ally and owner, with ally-only bonuses and directional speed',()=>{
  const {w,p,e,ally}=setup('oath','echo',['benevolence','rescue','wellspring'],'barnard');
  const s=stats(p);
  close(s.manaRegen,p.def.stats.manaRegen*1.5);
  Object.assign(ally,{x:p.x+326,y:p.y,hp:stats(ally).maxHp*.39});
  dealDamage(w,e,ally,1,'true');
  assert.equal(p.effects.length,0);
  ally.x=p.x+325;
  dealDamage(w,e,ally,1,'true');
  close(ally.effects.find(f=>f.type==='oathShield').amount,s.maxHp*.04*1.08);
  close(p.effects.find(f=>f.type==='oathShield').amount,s.maxHp*.04);
  close(p.runes.ready.oath,18);
  close(healUnit(w,ally,100,null,p),108);
  ally.hp=100;
  const x=p.x;
  moveUnitToward(p,x+100,p.y,s.moveSpeed,.05,null,w);
  close(p.x-x,(s.moveSpeed+15)*.05);
  const at=p.x;
  moveUnitToward(p,x-100,p.y,s.moveSpeed,.05,null,w);
  close(at-p.x,s.moveSpeed*.05);
});

test('Wayfarer requires three distinct actions, and roaming resumes after five seconds',()=>{
  const {w,p,e}=setup('wayfarer','iron',['roam','traction','renew']);
  const base=p.def.stats.moveSpeed;
  close(stats(p).moveSpeed,base+10);
  close(stats(p).hpRegen,p.def.stats.hpRegen+3);
  for(let i=0;i<5;i++) dealDamage(w,p,e,5,'true',{slot:'Q'});
  dealDamage(w,p,e,1,'true',attack);
  close(stats(p).moveSpeed,base);
  runeCast(p,'Q',{},w.elapsedTime);
  dealDamage(w,p,e,5,'true',{slot:'Q'});
  close(stats(p).moveSpeed,base*1.25);
  applyTimedEffect(p,{type:'slow',remaining:1,pct:.5},e);
  close(stats(p).slowPct,.5*.9*.6);
  updateUnitEffects(w,p,2.1,dealDamage);
  w.elapsedTime=5;
  updateRunes(w,dealDamage);
  close(stats(p).moveSpeed,base+10);
  assert.equal(p.runes.ready.wayfarer,18);
});

test('Ironclad requires successful hard control, then releases a single close-range burst',()=>{
  const {w,p,e,other}=setup('iron','wayfarer',['plate','ward','stride']);
  const base=stats(p);
  assert.equal(base.armor,p.def.stats.armor+6);
  assert.equal(base.magicResist,p.def.stats.magicResist+6);
  assert.equal(base.moveSpeed,p.def.stats.moveSpeed+5);
  applyTimedEffect(e,{type:'slow',pct:.3,remaining:2},p);
  updateRunes(w,dealDamage);
  assert.equal(stats(p).armor,base.armor);
  applyTimedEffect(e,{type:'root',remaining:1},p);
  updateRunes(w,dealDamage);
  assert.equal(stats(p).armor,base.armor+15);
  assert.equal(stats(p).magicResist,base.magicResist+15);
  other.x=p.x+226;
  const hp=e.hp;
  w.elapsedTime=3;
  updateUnitEffects(w,p,3,dealDamage);
  updateRunes(w,dealDamage);
  updateRunes(w,dealDamage);
  close(hp-e.hp,calculateMitigatedDamage(.03*base.maxHp,'magic',stats(e),base));
  assert.equal(other.hp,stats(other).maxHp);
  assert.equal(stats(p).armor,base.armor);
  assert.equal(p.runes.ready.iron,20);
});

test('Blood Pact counts a multi-target spell once, heals at five stacks, and expires',()=>{
  const {w,p,e,other}=setup('blood','siege',['might','leech','harvest']);
  assert.equal(stats(p).attackDamage,p.def.stats.attackDamage+5);
  assert.equal(stats(p).lifeSteal,3);
  const minion=createMinion('melee','red');
  close(dealDamage(w,p,minion,10,'physical',attack),15);
  for(const t of [e,other,e]) dealDamage(w,p,t,1,'true',{slot:'Q'});
  const buff=p.effects.find(f=>f.type==='bloodPact');
  assert.equal(buff.stacks,1);
  for(let i=0;i<4;i++) dealDamage(w,p,e,1,'true',attack);
  assert.equal(buff.stacks,5);
  p.hp-=100;
  const hp=p.hp;
  close(dealDamage(w,p,e,100,'true',attack),105);
  close(p.hp-hp,5.25);
  updateUnitEffects(w,p,5,dealDamage);
  close(dealDamage(w,p,e,100,'true',attack),100);
});

test('Siegebreaker charges only during a supported siege and applies to one turret attack',()=>{
  const {w,p}=setup('siege','blood',['breach','salvage','defy']);
  const t=w.structures.find(s=>s.id==='red_outer_turret');
  Object.assign(p,{x:t.x-200,y:t.y,hp:100});
  close(healUnit(w,p,100),106);
  const gold=p.gold;
  dealDamage(w,p,createMinion('siege','red'),5000,'true');
  assert.equal(p.gold-gold,62);
  updateRunes(w,dealDamage);
  assert.ok(!p.runes.charging);
  const m=createMinion('melee','blue');
  Object.assign(m,{x:t.x-150,y:t.y});
  w.minions.push(m);
  updateRunes(w,dealDamage);
  w.elapsedTime=2.99;
  updateRunes(w,dealDamage);
  assert.ok(!p.runes.siegeTarget);
  w.elapsedTime=3;
  updateRunes(w,dealDamage);
  assert.equal(p.runes.siegeTarget,t.id);
  const expected=raw=>calculateMitigatedDamage(raw*1.05,'physical',stats(t),stats(p));
  close(dealDamage(w,p,t,100,'physical',attack),expected(150+stats(p).maxHp*.04));
  close(dealDamage(w,p,t,100,'physical',attack),expected(100));
  assert.equal(p.runes.ready.siege,33);
});

test('all ten keystones can join a live match, with full resources and isolated bot pages',()=>{
  assert.equal(Object.keys(RUNES).length,10);
  assert.equal(new Set(Object.values(RUNES).flatMap(r=>r.minors.map(([id])=>id))).size,30);
  for(const key in RUNES) {
    const page=choosePath(recommendedRunes({role:'Support'}),'primary',key);
    const w=new GameWorld({playerChampionId:'barnard',enemyChampionId:'annalita',
      allies:['slayther','meiko'],opponents:['lesley','arin'],runes:page});
    assert.equal(w.player.mana,stats(w.player).maxMana);
    for(let i=0;i<40;i++) w.step(.02);
    for(const c of w.champions) {
      assert.ok(validRunes(c.runes));
      assert.ok([c.hp,c.mana,c.x,c.y,stats(c).moveSpeed].every(Number.isFinite));
    }
  }
});
