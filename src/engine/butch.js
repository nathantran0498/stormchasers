import { createProjectile } from './entities.js';
import { applyTimedEffect, parriesFrom } from './status-effects.js';
import { getAbilityValues } from './ability-values.js';
import { dealDamage, handleUnitDeath } from './combat.js';

// Snapshot the contact point so an impact doesn't follow a retreating unit.
function butchImpact(world,c,target,style,duration,empowered=false) {
  world.pushVfx({type:'butch',style,duration,empowered,
    x:target.x,y:target.y,targetKind:target.kind,champion:target.championId,
    side:c.x>target.x?-1:1});
}

function armorbreaker(c,target) {
  return target.effects.find(e=>e.type==='armorShred' && e.tag===c.id && e.remaining>0);
}

export function castButch(world,c,slot,rank,payload) {
  const ab=c.def.abilities[slot];
  if (slot==='Q') {
    const angle=Math.atan2(payload.y-c.y,payload.x-c.x);
    const values=getAbilityValues(c,slot,rank);
    c.visualEvent.shotFacing=angle;
    world.projectiles.push(createProjectile({
      kind:'skillshot',abilityKey:'butch_Q',ownerId:c.id,team:c.team,spawnedAt:world.elapsedTime,
      x:c.x,y:c.y,startX:c.x,startY:c.y,vx:Math.cos(angle),vy:Math.sin(angle),
      speed:ab.projectileSpeed,maxRange:ab.range,radius:ab.projectileRadius,pierce:true,
      damage:values.damage,ripDamage:values.empoweredDamage
    }));
  } else if (slot==='W') {
    applyTimedEffect(c,{type:'berserk',pct:ab.speed[rank-1],remaining:ab.duration},c);
  } else if (slot==='E') {
    const enemy=world.findUnitById(payload.targetId);
    // Check before applying this strike's on-hit stack.
    const full=armorbreaker(c,enemy)?.stacks===c.def.abilities.P.maxStacks;
    const blocked=parriesFrom(enemy,c);
    dealDamage(world,c,enemy,getAbilityValues(c,slot,rank).damage,full?'true':'physical',{slot,onHit:true});
    if (!blocked) butchImpact(world,c,enemy,'chop',.82,full);
  } else {
    applyTimedEffect(c,{type:'rage',pct:ab.speed,drain:ab.drain[rank-1],remaining:ab.duration},c);
  }
}

export function thrownAxeHit(world,p,target,owner) {
  const ab=owner.def.abilities.Q;
  const blocked=parriesFrom(target,owner);
  dealDamage(world,owner,target,p.damage,'physical',{slot:'Q',area:true,hinders:true});
  if (blocked) return;
  butchImpact(world,owner,target,'hit',.38,target.alive && target.kind==='champion');
  if (!target.alive) return;
  applyTimedEffect(target,{type:'slow',tag:'thrown_axe',remaining:ab.slowDuration,pct:ab.slowPct},owner);
  if (target.kind==='champion') {
    applyTimedEffect(target,{type:'impaled',tag:owner.id,remaining:ab.duration,damage:p.ripDamage,side:p.vx<0?-1:1},owner);
  }
}

// Called once per successful attack or on-hit spell. Only a real attack retrieves the axe.
export function butchOnHit(world,c,target,basic) {
  if (basic) butchImpact(world,c,target,'slash',.29);
  if (target.kind!=='champion' && target.kind!=='minion') return 0;
  const {P,Q}=c.def.abilities;
  const mark=armorbreaker(c,target);
  if (mark) {
    mark.stacks=Math.min(P.maxStacks,mark.stacks+1);
    mark.pct=P.shred*mark.stacks;
    mark.remaining=P.duration;
  } else {
    applyTimedEffect(target,{type:'armorShred',tag:c.id,remaining:P.duration,pct:P.shred,stacks:1},c);
  }
  const axe=basic && target.effects.find(e=>e.type==='impaled' && e.sourceId===c.id);
  if (!axe) return 0;
  target.effects.splice(target.effects.indexOf(axe),1);
  c.cooldowns.Q=Math.max(0,c.cooldowns.Q-Q.refund);
  return axe.damage;
}

export function ripAxe(world,c,target,amount) {
  if (dealDamage(world,c,target,amount,'physical',{slot:'Q'})>0)
    butchImpact(world,c,target,'rip',.46);
}

export function deferDeath(world,c,killer) {
  if (!c.lastStand) {
    if (!c.effects.some(e=>e.type==='rage' && e.remaining>0)) return false;
    // A minion may despawn during the five-second delay. Keep enough
    // identity for normal environmental kill credit, without retaining a unit.
    const {id,kind,team,name,structureKind}=killer ?? {};
    c.lastStand={end:world.elapsedTime+c.def.abilities.R.lastStand,
      killer:killer ? {id,kind,team,name,structureKind} : null};
  }
  c.hp=1;
  return true;
}

export function finishLastStand(world,c) {
  const source=c.lastStand.killer;
  const killer=world.findUnitById(source?.id) ?? source;
  delete c.lastStand;
  handleUnitDeath(world,c,killer);
}
