import { createProjectile } from './entities.js';
import { getAbilityValues } from './ability-values.js';
import { computeUnitStats } from './stats.js';
import { dealDamage } from './combat.js';
import { empowerBasicAttacks, applyTimedEffect, cleanseControl, hasMagicShield, isImmobilized } from './status-effects.js';
import { getMovementDestination } from './collision.js';
import { dist } from './math.js';

function ritual(world,unit,slot,radius,duration) {
  world.pushVfx({type:'exorcism',x:unit.x,y:unit.y,slot,radius,duration});
}

export function validWardTarget(c,target) {
  return target!==c && target?.alive && target.kind==='champion' && target.team===c.team;
}

export function releaseBarnard(world,c,slot,rank,point) {
  const ab=c.def.abilities[slot], values=getAbilityValues(c,slot,rank);
  if (slot==='Q') {
    const angle=Math.atan2(point.y-c.y,point.x-c.x);
    c.visualEvent.shotFacing = angle;
    world.projectiles.push(createProjectile({kind:'skillshot',abilityKey:'barnard_Q',ownerId:c.id,team:c.team,
      x:c.x,y:c.y,startX:c.x,startY:c.y,vx:Math.cos(angle),vy:Math.sin(angle),maxRange:ab.range,
      speed:ab.projectileSpeed,radius:ab.projectileRadius,damage:values.damage,markDamage:values.mark}));
    return;
  }
  if (slot==='R') {
    ritual(world,c,'R',ab.radius,1.12);
    for (const ally of world.champions) {
      if (!ally.alive || ally.team!==c.team || dist(c,ally)>ab.radius) continue;
      if (cleanseControl(world,c,ally)) ritual(world,ally,'smoke',32,.84);
      applyTimedEffect(ally,{type:'ccImmune',tag:c.id,remaining:2.5}, c);
    }
    return;
  }
  if (isImmobilized(c)) return;
  const ally=slot==='W' ? world.findUnitById(point.targetId) : null;
  if (slot==='W' && !validWardTarget(c,ally)) return;
  const end=getMovementDestination(world,c,(ally??point).x,(ally??point).y);
  c.ritualMotion={slot,x:c.x,y:c.y,endX:end.x,endY:end.y,start:world.elapsedTime,duration:slot==='W'?.24:.16};
  if (ally) {
    world.pushVfx({type:'wardStream',x:(c.x+ally.x)/2,y:(c.y+ally.y)/2,endX:ally.x,endY:ally.y,duration:.56});
    for (const unit of [ally,c]) {
      applyTimedEffect(unit,{type:'wardArmor',beneficial:true,tag:c.id,value:values.armor,remaining:4}, c);
      ritual(world,unit,'W',44,.58);
    }
  } else empowerBasicAttacks(c,{type:'reciprocate',tag:c.id,fraction:values.fraction,remaining:3});
}

export function updateRitualMotion(world) {
  for (const c of world.champions) {
    const m=c.ritualMotion;
    if (!m) continue;
    if (!c.alive || isImmobilized(c)) {delete c.ritualMotion;continue;}
    const t=Math.min(1,(world.elapsedTime-m.start)/m.duration);
    Object.assign(c,getMovementDestination(world,c,m.x+(m.endX-m.x)*t,m.y+(m.endY-m.y)*t));
    if (t>=1) delete c.ritualMotion;
  }
}

export function amuletHit(world,p,target,owner) {
  dealDamage(world,owner,target,p.damage,'magic',{slot:'Q'});
  if (target.alive) applyTimedEffect(target,{type:'blight',tag:owner.id,damage:p.markDamage,remaining:3}, owner);
}

export function basicHitRitual(world,attacker,target) {
  if (attacker?.kind!=='champion') return;
  if (attacker.championId==='barnard') {
    attacker.fortifiedHits=((attacker.fortifiedHits??0)+1)%4;
    const e=attacker.effects.find(buff=>buff.type==='reciprocate');
    if (e) attacker.effects=attacker.effects.filter(buff=>buff!==e);
    const fortified = attacker.fortifiedHits===0;
    world.pushVfx({
      type:'exorcism', slot:e?'E':fortified?'P':'AA', fortified,
      x:target.x, y:target.y, targetKind:target.kind, targetChampion:target.championId,
      radius:e?52:fortified?40:26, duration:(e || fortified) ? .48 : .27,
    });
    if (target.alive && (e || fortified)) {
      const blocked=hasMagicShield(target);
      const bonus=(e ? e.fraction*computeUnitStats(target).maxHp : 0)+
        (fortified ? getAbilityValues(attacker,'P').strike : 0);
      dealDamage(world,attacker,target,bonus,'magic',{slot:e?'E':'P',hinders:Boolean(e)});
      if (e && !blocked) applyTimedEffect(target,{type:'stun',tag:'reciprocate',remaining:1.5}, attacker);
    }
  }
  for (const mark of target.effects?.filter(e=>e.type==='blight')??[]) {
    const owner=world.findUnitById(mark.tag);
    if (!target.alive || owner?.team!==attacker.team) continue;
    target.effects=target.effects.filter(e=>e!==mark);
    ritual(world,target,'Q',40,.48);
    dealDamage(world,owner,target,mark.damage,'magic',{slot:'Q'});
  }
}
