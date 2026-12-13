import { canTargetUnit, dealDamage, dealMeleeHit } from './combat.js';
import { getAbilityValues } from './ability-values.js';
import { applyTimedEffect, isImmobilized, parriesFrom } from './status-effects.js';
import { getMovementDestination } from './collision.js';
import { dist, projectPointOntoSegment } from './math.js';

// Windups and damage ticks can resolve before updateMeiko in the same step.
function expireConviction(target,now) {
  if (!target.convictionEnds) return;
  let active = false;
  for (const id in target.convictionEnds) {
    if (now < target.convictionEnds[id]-1e-9) {
      active = true;
      continue;
    }
    delete target.convictionEnds[id];
    delete target.conviction[id];
  }
  if (!active) {
    delete target.convictionEnds;
    delete target.conviction;
  }
}

export function addConviction(world,c,target,raw) {
  if (raw<=0) return;
  const now=world.elapsedTime;
  expireConviction(target,now);
  const verdictEnd = target.verdict?.id === c.id ? target.verdict.end : 0;
  const multiplier = now < verdictEnd-1e-9 ? 2 : 1;
  const passive = c.def.abilities.P;
  target.conviction ??= {};
  target.convictionEnds ??= {};
  target.conviction[c.id] = (target.conviction[c.id] ?? 0) + passive.fraction * multiplier * raw;
  target.convictionEnds[c.id] = Math.max(now + passive.convictionDuration, verdictEnd);
}

export function checkConviction(world,target) {
  if (!target.conviction || !target.alive || target.hp<=0) return;
  expireConviction(target,world.elapsedTime);
  if (!target.conviction) return;
  for (const [id,threshold] of Object.entries(target.conviction)) {
    if (target.hp >= threshold) continue;
    const c = world.champions.find(u=>String(u.id)===id);
    if (!c?.alive) continue;
    world.pushVfx({type:'meiko',style:'execute',x:target.x,y:target.y,duration:.8});
    target.executedBy = c.id;
    target.hp = 0;
    return c;
  }
}

export function finishVerdict(world,target) {
  for (const c of world.champions) {
    if (c.championId !== 'meiko' || !c.alive) continue;
    const marked = target.verdict?.id === c.id && world.elapsedTime < target.verdict.end;
    if (marked || target.executedBy === c.id) {
      const {P,R} = c.def.abilities;
      applyTimedEffect(c,{type:'soulflame',remaining:marked ? R.soulDuration : P.duration},c);
    }
  }
  delete target.executedBy;
  delete target.convictionEnds;
  delete target.conviction;
  delete target.verdict;
}

function enemies(world,c) {
  return [...world.champions,...world.minions,...world.voidStones].filter(u=>canTargetUnit(world,c,u));
}

export function castMeiko(world,c,slot,rank,point) {
  const now = world.elapsedTime;
  const ab = c.def.abilities[slot];
  const {damage} = getAbilityValues(c,slot,rank);
  if (slot==='W') {
    c.attackTargetId=null;
    c.moveTarget=null;
    c.spiritGuard={start:now,end:now+ab.duration,pct:ab.reduction[rank-1]};
    c.visualEvent.duration=ab.duration;
  } else if (slot==='R') {
    const target=world.findUnitById(point.targetId);
    expireConviction(target,now);
    target.verdict={id:c.id,end:now+ab.duration};
    if (target.convictionEnds?.[c.id]!=null) {
      target.convictionEnds[c.id]=Math.max(target.convictionEnds[c.id],target.verdict.end);
    }
  } else if (slot==='E' && point.reel) {
    const blade=c.thrownBlade;
    if (!blade || isImmobilized(c)) return;
    const goal=getMovementDestination(world,c,blade.x,blade.y);
    c.reeling={...goal,blade,fromX:c.x,fromY:c.y,start:now,duration:dist(c,goal)/ab.dashSpeed};
    c.visualEvent.reel=true;
    c.visualEvent.duration=c.reeling.duration+.15;
    delete c.thrownBlade;
  } else if (slot==='E') {
    c.thrownBlade={x:c.x,y:c.y,toX:point.x,toY:point.y,start:now,angle:Math.atan2(point.y-c.y,point.x-c.x),
      length:dist(c,point),hit:new Set(),damage};
  } else if (slot==='Q') {
    const sweep=point.sweep;
    const soulflame=c.effects.some(e=>e.type==='soulflame');
    world.pushVfx({type:'meiko',style:sweep?'sweep':'thrust',x:c.x,y:c.y,angle:c.facing,
      range:sweep?c.def.abilities.E.sweepRadius:ab.range,width:ab.width,duration:sweep ? .43 : .33});
    c.visualEvent.sweep=sweep;
    let refund=false;
    for (const u of enemies(world,c)) {
      const dx=u.x-c.x, dy=u.y-c.y, cos=Math.cos(c.facing), sin=Math.sin(c.facing);
      const along=dx*cos+dy*sin;
      if (sweep ? dist(c,u)>c.def.abilities.E.sweepRadius :
          along<0 || along>ab.range || Math.abs(dx*sin-dy*cos)>ab.width/2) continue;
      if (parriesFrom(u,c)) continue;
      dealMeleeHit(world,c,u,damage,{slot:'Q',onHit:true,area:true},soulflame);
      if (u.kind==='champion') refund=true;
    }
    if (refund) c.cooldowns.Q=Math.max(0,c.cooldowns.Q-(point.castCooldown ?? ab.cooldown[rank-1])/2);
  }
}

export function updateMeiko(world) {
  const now=world.elapsedTime;
  for (const c of world.champions) {
    expireConviction(c,now);
    if (c.verdict && c.verdict.end<=now+1e-9) delete c.verdict;
    if (c.championId!=='meiko' || !c.alive) continue;
    if (c.spiritGuard && now>=c.spiritGuard.end-1e-9) delete c.spiritGuard;
    const ab=c.def.abilities.E, blade=c.thrownBlade, dash=c.reeling;
    if (dash) {
      const t=dash.duration ? Math.min(1,(now-dash.start)/dash.duration) : 1;
      if (!isImmobilized(c)) {
        c.x=dash.fromX+(dash.x-dash.fromX)*t;
        c.y=dash.fromY+(dash.y-dash.fromY)*t;
      }
      if (t>=1 || isImmobilized(c)) delete c.reeling;
    }
    if (!blade) continue;
    if (blade.anchored) {
      if (now>=blade.end && !c.pendingAction?.payload?.reel) delete c.thrownBlade;
      continue;
    }
    const t=blade.length ? Math.min(1,(now-blade.start)*ab.speed/blade.length) : 1;
    const x=blade.toX-Math.cos(blade.angle)*blade.length*(1-t);
    const y=blade.toY-Math.sin(blade.angle)*blade.length*(1-t);
    for (const u of enemies(world,c)) {
      if (blade.hit.has(u.id) || projectPointOntoSegment(u.x,u.y,blade.x,blade.y,x,y).dist>ab.width/2) continue;
      blade.hit.add(u.id);
      if (parriesFrom(u,c)) continue;
      dealDamage(world,c,u,blade.damage,'physical',{slot:'E',area:true,hinders:true});
      if (u.alive) applyTimedEffect(u,{type:'slow',tag:c.id,pct:ab.slowPct,remaining:ab.slowDuration},c);
    }
    Object.assign(blade,{x,y});
    if (t>=1) {
      Object.assign(blade,{anchored:true,end:now+ab.duration});
      world.pushVfx({type:'meiko',style:'anchor',x,y,duration:.36});
    }
  }
}
