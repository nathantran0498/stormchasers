import { distSq } from './math.js';
import { RUNES, runeAmount, runeRemaining, recommendedRunes, validRunes } from '../data/runes.js';
import { applyTimedEffect, hasStatus } from './status-effects.js';
import { computeUnitStats } from './stats.js';

export function equipRunes(unit,page) {
  const choice=validRunes(page) ? page : recommendedRunes(unit.def);
  const {primary,secondary,minors}=choice;
  unit.runes={
    primary,secondary,minors:[...minors],
    active:Object.fromEntries([primary,secondary,...minors].map(key=>[key,true])),
    ready:{}, areas:{}, charges:0
  };
  const stats=computeUnitStats(unit);
  unit.hp=stats.maxHp;
  unit.mana=stats.maxMana;
}

function ready(r,key,now) {
  return r.active[key] && !runeRemaining(r,key,now);
}

// Only successful releases start a new area hit list. Delayed hits from a
// piercing projectile or persistent field share that list across frames.
const movements=new Set(['ciara_Q','arin_R','antares_W','azzann_Q','slayther_R',
  'lesley_R','barnard_W','barnard_E']);
export function runeCast(c,slot,payload,now) {
  const r=c.runes;
  if (!r) return;
  if (r.active.changer) delete r.areas[slot];
  if (r.bloodCasts) delete r.bloodCasts[slot];
  if (r.wayHits) for (const chain of Object.values(r.wayHits)) delete chain.casts[slot];
  if (movements.has(c.championId+'_'+slot) || (c.championId==='meiko' && payload.reel))
    primePursuit(c,now);
}

export function primePursuit(c,now) {
  if (c.runes && ready(c.runes,'pursuit',now)) c.runes.primed=true;
}

export function outgoingMultiplier(now,c,target,options) {
  if (c?.kind!=='champion' || options.isExecute) return 1;
  let scale=hasStatus(c,'tranceBreak') ? .88 : 1;
  const r=c.runes;
  if (!r || !c.alive || c.team===target.team) return scale;
  if (r.active.breach && target.kind==='structure') scale*=1.05;
  if (r.active.blood && target.kind==='champion') {
    const stacks=c.effects.find(e=>e.type==='bloodPact')?.stacks ?? 0;
    scale*=1+stacks*.01;
  }
  if (options.basic && r.primed) {
    scale*=1.09;
    r.primed=false;
    r.ready.pursuit=now+30;
  }
  if (options.hinders && ready(r,'impact',now)) {
    scale*=1.06;
    r.ready.impact=now+12;
  }
  return scale;
}

function attackRunes(world,c,target,stats,heal) {
  const r=c.runes, now=world.elapsedTime;
  if (target.kind!=='structure' && ready(r,'sustain',now)) {
    r.ready.sustain=now+12;
    heal(world,c,runeAmount.sustain(c,stats));
  }
  if (target.kind!=='champion') {
    delete r.chain;
    return;
  }
  if (ready(r,'trance',now)) {
    r.ready.trance=now+RUNES.trance.cooldown;
    applyTimedEffect(target,{type:'tranceBreak',tag:c.id,remaining:3,rune:'trance'},c);
  }
  if (ready(r,'rapid',now) && !hasStatus(c,'rapidFire')) {
    if (r.chain?.id!==target.id) r.chain={id:target.id,times:[]};
    const times=r.chain.times;
    while (times.length && now-times[0]>6+1e-9) times.shift();
    times.push(now);
    if (times.length===3) {
      delete r.chain;
      r.ready.rapid=now+RUNES.rapid.cooldown;
      applyTimedEffect(c,{type:'rapidFire',remaining:4.5,pct:.30,rune:'rapid'},c);
    }
  }
}

// Separate bonus packets let each damage type use its own mitigation.
// Arm cooldowns before resolving it, allowing a lethal hit to reset Finisher.
export function damageRunes(world,c,target,stats,defense,options,healthBefore,heal) {
  if (!c || c.team===target.team) return;
  const now=world.elapsedTime, r=c.runes;
  if (r?.active.roam) r.combatUntil=now+5;
  if (target.runes?.active.roam) target.runes.combatUntil=now+5;
  if (c.kind==='champion' && target.kind==='champion') protectAlly(world,target,defense);
  if (target.runes && c.kind==='champion' && target.hp>0 && ready(target.runes,'resolve',now)) {
    target.runes.ready.resolve=now+10;
    applyTimedEffect(target,{type:'runeResolve',remaining:4,rune:'trance'},target);
  }
  if (!r || !c.alive || options.rune || options.isExecute) return;
  if (options.basic || options.onHit) attackRunes(world,c,target,stats,heal);
  if (target.kind==='champion' && options.area && !options.basic && options.slot && r.active.changer) {
    const hits=r.areas[options.slot] ??= [];
    if (!hits.includes(target.id)) {
      hits.push(target.id);
      if (hits.length===2 && ready(r,'changer',now)) {
        r.ready.changer=now+RUNES.changer.cooldown;
        heal(world,c,runeAmount.changer(c,stats));
        applyTimedEffect(c,{type:'gamechanger',remaining:3,rune:'changer'},c);
      }
    }
  }
  const echo=target.kind==='champion' && (r.active.echo || r.active.wayfarer || r.active.blood)
    ? championHits(world,c,target,stats,options,healthBefore-target.hp,heal) : null;
  if ((target.kind==='champion'||target.kind==='minion') && healthBefore<.35*defense.maxHp &&
      ready(r,'finisher',now)) {
    const amount=runeAmount.finisher(c,stats);
    r.charges++;
    r.ready.finisher=now+RUNES.finisher.cooldown;
    const finisher={key:'finisher',amount,type:stats.abilityPower>stats.attackDamage?'magic':'physical'};
    return echo ? [echo,finisher] : [finisher];
  }
  if (echo) return [echo];
}

export function runeTakedown(c) {
  if (!c.runes) return;
  c.runes.ready.finisher=0;
  const buff=c.effects.find(e=>e.type==='rapidFire');
  if (buff) buff.remaining=4.5;
}

export function runeKill(world,c,victim) {
  if (!c?.runes || c.team===victim.team) return;
  if (victim.minionType==='siege' && c.runes.active.salvage) c.gold+=2;
  if (victim.kind==='minion' && c.runes.active.bounty && c.cs%4===0) c.gold+=3;
  if (ready(c.runes,'clarity',world.elapsedTime)) {
    const stats=computeUnitStats(c);
    if (stats.maxMana>0) {
      c.mana+=runeAmount.clarity(c,stats);
      c.runes.ready.clarity=world.elapsedTime+20;
    }
  }
}

function protectAlly(world,target,defense) {
  if (target.hp<=0 || target.hp>=.4*defense.maxHp) return;
  for (const ally of world.champions) {
    if (ally===target || ally.team!==target.team || !ally.alive || !ally.runes ||
        !ready(ally.runes,'oath',world.elapsedTime) || distSq(ally,target)>325**2) continue;
    ally.runes.ready.oath=world.elapsedTime+RUNES.oath.cooldown;
    const amount=runeAmount.oath(ally,computeUnitStats(ally));
    for (const unit of [ally,target]) {
      applyTimedEffect(unit,{type:'oathShield',rune:'oath',remaining:2.5,tag:ally.id,
        beneficial:true,shieldAgainst:'all',amount},ally);
    }
  }
}

// One cast can hit several champions or keep ticking. Blood Pact counts it
// once globally, Wayfarer once per victim, and Echo compares skill slots.
function championHits(world,c,target,stats,options,dealt,heal) {
  const now=world.elapsedTime, r=c.runes;
  const spell=!options.basic && ['Q','W','E','R'].includes(options.slot);
  const slot=spell?options.slot:null;
  if (r.active.blood) {
    const pact=c.effects.find(e=>e.type==='bloodPact');
    if (options.basic || (spell && !r.bloodCasts?.[slot])) {
      if (spell) (r.bloodCasts??={})[slot]=true;
      if (!pact) {
        applyTimedEffect(c,{type:'bloodPact',rune:'blood',stacks:1,remaining:5},c);
      } else {
        pact.stacks=Math.min(5,pact.stacks+1);
        pact.remaining=5;
      }
    }
    if (pact?.stacks===5) heal(world,c,dealt*(c.def.attackType==='ranged' ? .025 : .05));
  }
  if (ready(r,'wayfarer',now) && (spell || options.basic)) {
    const chain=(r.wayHits??={})[target.id]??={times:[],casts:{}};
    if (!spell || !chain.casts[slot]) {
      if (spell) chain.casts[slot]=true;
      chain.times=chain.times.filter(t=>now-t<=4+1e-9);
      chain.times.push(now);
      if (chain.times.length===3) {
        r.wayHits={};
        r.ready.wayfarer=now+RUNES.wayfarer.cooldown;
        applyTimedEffect(c,{type:'wayfarer',rune:'wayfarer',remaining:2},c);
      }
    }
  }
  if (spell && ready(r,'echo',now)) {
    const last=(r.echoHits??={})[target.id];
    if (last && last.slot!==slot && now-last.time<=4+1e-9) {
      r.echoHits={};
      r.ready.echo=now+RUNES.echo.cooldown;
      return {key:'echo',amount:runeAmount.echo(c,stats),type:'magic'};
    }
    r.echoHits[target.id]={slot,time:now};
  }
}

function chargeSiege(world,c,r,now) {
  const turret=world.structures.find(s=>s.alive && s.structureKind==='turret' && s.team!==c.team &&
    distSq(c,s)<=250**2 && world.minions.some(m=>m.alive && m.team===c.team && distSq(m,s)<=s.attackRange**2));
  if (!turret || r.charging?.id!==turret.id) {
    r.charging=turret ? {id:turret.id,start:now} : null;
    delete r.siegeTarget;
  } else if (now-r.charging.start>=3-1e-9) r.siegeTarget=turret.id;
}

export function updateRunes(world,damage) {
  if (world.phase!=='playing') return;
  const now=world.elapsedTime;
  for (const c of world.champions) {
    const r=c.runes;
    if (!r || !c.alive) continue;
    if (r.combatUntil<=now) delete r.combatUntil;
    if (ready(r,'siege',now)) chargeSiege(world,c,r,now);
    if (!r.active.iron) continue;
    if (r.hardControl && ready(r,'iron',now)) {
      r.ready.iron=now+RUNES.iron.cooldown;
      r.ironEnd=now+3;
      applyTimedEffect(c,{type:'ironclad',rune:'iron',remaining:3},c);
    }
    r.hardControl=false;
    if (r.ironEnd<=now+1e-9) {
      delete r.ironEnd;
      const amount=runeAmount.iron(c,computeUnitStats(c));
      for (const foe of world.getEnemiesOf(c.team)) {
        if (foe.kind!=='structure' && distSq(foe,c)<=225**2)
          damage(world,c,foe,amount,'magic',{rune:true,slot:'iron'});
      }
    }
  }
}
