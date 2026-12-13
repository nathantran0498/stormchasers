import { createProjectile, createZone } from './entities.js';
import { canTargetUnit, dealDamage } from './combat.js';
import { applyTimedEffect, hasMagicShield } from './status-effects.js';
import { getAbilityValues } from './ability-values.js';
import { dist } from './math.js';

function burning(unit, caster) {
  return unit.effects?.find(e => e.type === 'infernalBlaze' && e.sourceId === caster.id);
}

function strike(world, caster, target, slot, damage, hinders=false) {
  const passive = caster.def.abilities.P;
  dealDamage(world, caster, target, damage, 'magic', {slot, area:true, hinders});
  if (!target.alive || target.kind === 'structure') return;
  if (!burning(target,caster)) world.pushVfx({type:'inferno',style:'ignite',targetId:target.id,
    x:target.x,y:target.y,duration:.32});
  // Refresh duration without resetting the next damage tick.
  applyTimedEffect(target, {type:'infernalBlaze', tag:caster.id, remaining:passive.duration,
    tickAccum:0, damage:getAbilityValues(caster,'P').damage}, caster);
}

function inArea(world, caster, center, radius) {
  return world.getEnemiesOf(caster.team).filter(t => t.kind !== 'structure' &&
    canTargetUnit(world, caster, t) && dist(t,center) <= radius);
}

export function fireboltHit(world, caster, target, damage) {
  const blast = burning(target,caster);
  strike(world,caster,target,'Q',damage);
  world.pushVfx({type:'inferno',style:blast?'blast':'bolt',x:target.x,y:target.y,
    radius:blast ? caster.def.abilities.Q.blastRadius : 0,duration:blast?.58:.32});
  if (!blast) return;
  for (const other of inArea(world,caster,target,caster.def.abilities.Q.blastRadius)) {
    if (other !== target) strike(world,caster,other,'Q',damage);
  }
}

export function castFreya(world, caster, slot, rank, point) {
  const ab = caster.def.abilities[slot];
  const {damage, shield} = getAbilityValues(caster,slot,rank);
  switch (slot) {
    case 'Q':
      world.projectiles.push(createProjectile({
        kind:'skillshot',abilityKey:'freya_Q',ownerId:caster.id,team:caster.team,spawnedAt:world.elapsedTime,
        x:caster.x,y:caster.y,startX:caster.x,startY:caster.y,launchFacing:caster.facing,
        vx:Math.cos(caster.facing),vy:Math.sin(caster.facing),maxRange:ab.range,
        speed:ab.projectileSpeed,radius:ab.projectileRadius,damage
      }));
      break;
    case 'W':
      world.pushVfx({type:'inferno',style:'rupture',x:point.x,y:point.y,radius:ab.radius,duration:.88});
      for (const target of inArea(world,caster,point,ab.radius)) {
        const slow = burning(target,caster) && !hasMagicShield(target);
        strike(world,caster,target,slot,damage,slow);
        if (slow && target.alive) applyTimedEffect(target,
          {type:'slow',tag:ab.id,pct:ab.slowPct,remaining:ab.slowDuration},caster);
      }
      break;
    case 'E':
      applyTimedEffect(caster,{type:'moltenShield',pct:ab.reduction[rank-1],remaining:ab.duration},caster);
      break;
    case 'R':
      world.zones.push(createZone({kind:ab.id,team:caster.team,ownerId:caster.id,x:point.x,y:point.y,
        radius:ab.radius,duration:ab.duration,spawnedAt:world.elapsedTime,damage,shield}));
      break;
  }
}

export function tickField(world, zone) {
  const caster = world.findUnitById(zone.ownerId);
  if (!caster) return;
  world.pushVfx({type:'inferno',style:'salvo',x:zone.x,y:zone.y,radius:zone.radius,
    pulse:Math.round(zone.elapsed),duration:.65});
  for (const enemy of inArea(world,caster,zone,zone.radius)) {
    world.pushVfx({type:'inferno',style:'scorch',x:enemy.x,y:enemy.y,duration:.36});
    strike(world,caster,enemy,'R',zone.damage);
  }
  if (!caster.alive || dist(caster,zone) > zone.radius) return;
  world.pushVfx({type:'inferno',style:'absorb',targetId:caster.id,x:caster.x,y:caster.y,duration:.72});
  const duration = caster.def.abilities.R.shieldDuration;
  const barrier = caster.effects.find(e => e.type === 'fieldShield');
  if (barrier) {
    barrier.amount += zone.shield * (caster.runes?.active.grace ? 1.075 : 1);
    barrier.remaining = duration;
  } else applyTimedEffect(caster,{type:'fieldShield',shieldAgainst:'all',amount:zone.shield,remaining:duration},caster);
}
