import { canTargetUnit, dealDamage, healUnit } from './combat.js';
import { getAbilityValues } from './ability-values.js';
import { applyTimedEffect, hasMagicShield } from './status-effects.js';
import { dist, angleBetween } from './math.js';

export function releaseVerosa(world,c,slot,rank,payload) {
  const kit=c.def.abilities, ab=kit[slot], values=getAbilityValues(c,slot,rank);
  if (world.elapsedTime >= (c.fervorReadyAt ?? 0)) {
    applyTimedEffect(c,{type:'fervor',remaining:kit.P.duration,pct:kit.P.fraction},c);
    c.fervorReadyAt=world.elapsedTime+kit.P.cooldown[Math.min(3,Math.floor((c.level-1)/5))];
  }
  if (slot==='W') {
    applyTimedEffect(c,{type:'gloryShield',shieldAgainst:'all',remaining:3.5,amount:values.shield},c);
    return;
  }
  if (slot==='R') applyTimedEffect(c,{type:'vanguardGuard',remaining:ab.duration,pct:ab.reduction[rank-1]},c);
  if (slot==='E' || slot==='R') world.pushVfx({type:'radiant',style:slot,x:c.x,y:c.y,
    angle:c.facing,radius:ab.radius ?? ab.range,arc:(ab.arcDegrees ?? 360)*Math.PI/180,duration:slot==='R'?.55:.52});
  const targets=slot==='Q' ? [world.findUnitById(payload.targetId)] : world.getEnemiesOf(c.team);
  for (const target of targets) {
    if (!canTargetUnit(world,c,target) || target.kind==='structure') continue;
    if (slot!=='Q' && dist(c,target)>(ab.radius ?? ab.range)+target.radius) continue;
    if (slot==='E' && Math.cos(angleBetween(c,target)-c.facing)<Math.cos(ab.arcDegrees*Math.PI/360)) continue;
    const blocked=hasMagicShield(target);
    dealDamage(world,c,target,values.damage,'magic',{slot,area:slot!=='Q',hinders:true});
    if (slot==='Q') world.pushVfx({type:'radiant',style:'bash',x:target.x,y:target.y,targetId:target.id,angle:angleBetween(c,target),duration:.32});
    if (slot==='E' && target.kind==='champion') {
      healUnit(world,c,values.heal);
      world.pushVfx({type:'radiant',style:'return',x:target.x,y:target.y,sourceId:target.id,targetId:c.id,duration:.48});
    }
    if (!blocked) {
      const control=slot==='Q' ? {type:'stun',remaining:1.5} : slot==='E' ?
        {type:'slow',remaining:1.5,pct:ab.slowPct} : {type:'taunt',remaining:ab.duration};
      applyTimedEffect(target,{...control,tag:c.id},c);
    }
  }
}
