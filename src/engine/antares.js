import { primePursuit } from './runes.js';
import { createProjectile } from './entities.js';
import { canTargetUnit, dealDamage } from './combat.js';
import { getAbilityValues } from './ability-values.js';
import { getMovementDestination } from './collision.js';
import { parryControl, applyTimedEffect, hasMagicShield, isImmobilized } from './status-effects.js';
import { dist, normalize } from './math.js';

export function invokePlate(world,c) {
  if (c.effects.some(e=>e.type==='spellproof') || (c.plateReadyAt ?? 0)>world.elapsedTime) return;
  const p=c.def.abilities.P;
  applyTimedEffect(c,{type:'spellproof',pct:p.bonus,remaining:p.duration}, c);
}

function impact(world,c,slot,damage) {
  const ab=c.def.abilities[slot];
  world.pushVfx({type:'templeImpact',slot,x:c.x,y:c.y,radius:ab.radius,duration:slot==='R' ? 1.15 : 1.45});
  for (const e of world.getEnemiesOf(c.team)) {
    if (!canTargetUnit(world,c,e) || dist(e,c)>ab.radius+e.radius) continue;
    const blocked=hasMagicShield(e);
    dealDamage(world,c,e,damage,'magic',{area:true,slot,hinders:true});
    if (blocked) continue;
    if (slot==='R') applyTimedEffect(e,{type:'airborne',tag:'temple',remaining:ab.airTime,
      duration:ab.airTime,slowDuration:ab.slowDuration,pct:ab.slowPct}, c);
    else applyTimedEffect(e,{type:'slow',tag:'tremor',pct:ab.slowPct,remaining:ab.slowDuration}, c);
  }
}

export function releaseAntares(world,c,slot,rank,point) {
  invokePlate(world,c);
  const ab=c.def.abilities[slot], values=getAbilityValues(c,slot,rank);
  if (slot==='Q') {
    const angle=Math.atan2((point.y??c.y)-c.y,(point.x??c.x)-c.x);
    c.visualEvent.shotFacing=angle;
    world.projectiles.push(createProjectile({kind:'skillshot',abilityKey:'antares_Q',ownerId:c.id,team:c.team,
      x:c.x,y:c.y,startX:c.x,startY:c.y,vx:Math.cos(angle),vy:Math.sin(angle),spawnedAt:world.elapsedTime,
      maxRange:ab.range,speed:ab.projectileSpeed,radius:ab.projectileRadius,damage:values.damage}));
  } else if (slot==='W') {
    if (isImmobilized(c)) return;
    const end=getMovementDestination(world,c,point.x,point.y);
    c.templeLeap={fromX:c.x,fromY:c.y,x:end.x,y:end.y,start:world.elapsedTime,duration:.28,damage:values.damage};
  } else if (slot==='E') {
    applyTimedEffect(c,{type:'magicShield', shieldAgainst:'magic',remaining:ab.duration,amount:values.shield}, c);
  } else impact(world,c,'R',values.damage);
}

export function spearContact(world,p,target,c) {
  if (!c?.alive) return;
  world.pushVfx({type:'hookContact',targetId:target.id,x:target.x,y:target.y,
    kind:target.kind,radius:32,duration:.22});
  if (target.kind==='structure' || target.effects?.some(e=>e.type==='ccImmune') || hasMagicShield(target) || isImmobilized(c)) {
    dealDamage(world,c,target,p.damage,'magic',{slot:'Q',hinders:true});
    return;
  }
  if (parryControl(target,c)) return;
  primePursuit(c,world.elapsedTime);
  c.spearLink={targetId:target.id,damage:p.damage,start:world.elapsedTime};
  applyTimedEffect(target,{type:'reeled',tag:c.id,remaining:.45}, c);
}

export function updateTempleMotion(world,dt) {
  for (const c of world.champions) {
    const leap=c.templeLeap;
    if (leap) {
      const t=Math.min(1,(world.elapsedTime-leap.start)/leap.duration);
      Object.assign(c,getMovementDestination(world,c,leap.fromX+(leap.x-leap.fromX)*t,leap.fromY+(leap.y-leap.fromY)*t));
      if (t>=1) { delete c.templeLeap; impact(world,c,'W',leap.damage); }
    }
    const link=c.spearLink;
    if (!link) continue;
    const target=world.findUnitById(link.targetId);
    if (!canTargetUnit(world,c,target) || !c.alive || world.elapsedTime-link.start>.45) {
      delete c.spearLink; continue;
    }
    const dir=normalize(target.x-c.x,target.y-c.y);
    const separation=c.radius+target.radius+2;
    const step=Math.min(Math.max(0,(dir.len-separation)/2),dt*1000);
    Object.assign(c,getMovementDestination(world,c,c.x+dir.x*step,c.y+dir.y*step));
    Object.assign(target,getMovementDestination(world,target,target.x-dir.x*step,target.y-dir.y*step));
    if (dist(c,target)<=separation+1) {
      delete c.spearLink;
      target.effects=target.effects.filter(e=>!(e.type==='reeled' && e.tag===c.id));
      const blocked=hasMagicShield(target);
      dealDamage(world,c,target,link.damage,'magic',{slot:'Q',hinders:true});
      if (!blocked) applyTimedEffect(target,{type:'stun',tag:'spearhook',remaining:c.def.abilities.Q.stunDuration}, c);
      world.pushVfx({type:'templeImpact',slot:'Q',x:target.x,y:target.y,radius:38,duration:.28,
        centerX:(target.x+c.x)/2,centerY:(target.y+c.y)/2});
    }
  }
}
