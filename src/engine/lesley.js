import { createProjectile } from './entities.js';
import { getAbilityValues } from './ability-values.js';
import { getMovementDestination } from './collision.js';
import { applyTimedEffect, hasStatus } from './status-effects.js';
import { dist } from './math.js';

export function hasSeekingMark(world, unit, target) {
  return !!target && unit.markedTarget === target.id && world.elapsedTime < unit.markedUntil;
}

function bolsterSource(world, unit, target) {
  if (unit.championId !== 'lesley') return null;
  if (hasSeekingMark(world, unit, target)) return 'mark';
  if (unit.tempoShot) return 'tempo';
  return world.elapsedTime >= (unit.bolsterReadyAt ?? 0) ? 'passive' : null;
}

export function shotRange(world, unit, target, stats) {
  return stats.attackRange * (bolsterSource(world,unit,target) ? 1.5 : 1);
}

export function consumeBolster(world, unit, target) {
  const source = bolsterSource(world,unit,target);
  if (source === 'mark') unit.markedTarget = null;
  if (source === 'tempo') unit.tempoShot = false;
  if (source === 'passive') {
    const tier = Math.min(3, Math.floor((unit.level-1)/5));
    unit.bolsterReadyAt = world.elapsedTime + unit.def.abilities.P.cooldown[tier];
  }
  return source ? unit.level : 0;
}

function fire(world, unit, slot, rank, angle) {
  const ab = unit.def.abilities[slot];
  world.pushVfx({type:'frontier',style:'fire',key:'lesley_'+slot,x:unit.x,y:unit.y,angle,duration:.42});
  world.projectiles.push(createProjectile({
    launchFacing:angle, kind:'skillshot', abilityKey:'lesley_'+slot, ownerId:unit.id, team:unit.team,
    damage:getAbilityValues(unit,slot,rank).damage, spawnedAt:world.elapsedTime,
    x:unit.x,y:unit.y,startX:unit.x,startY:unit.y, vx:Math.cos(angle),vy:Math.sin(angle),
    speed:ab.projectileSpeed ?? 1180, radius:7, maxRange:ab.range, color:'#c08b56'
  }));
}

export function castLesley(world, unit, slot, rank, aim) {
  const ab = unit.def.abilities[slot];
  const angle = Number.isFinite(aim.x) && dist(unit,aim)>0 ? Math.atan2(aim.y-unit.y,aim.x-unit.x) : unit.facing;
  if (slot === 'Q') {
    unit.visualEvent.shotFacing=angle;
    fire(world,unit,slot,rank,angle);
  }
  if (slot === 'W') {
    world.pushVfx({type:'frontier',style:'survey',x:unit.x,y:unit.y,radius:ab.radius,angle,duration:1.65});
    for (const enemy of world.getEnemiesOf(unit.team)) {
      if (enemy.alive && enemy.kind !== 'structure' && !hasStatus(enemy,'invisible') && dist(unit,enemy)<=ab.radius)
        applyTimedEffect(enemy,{type:'revealed',tag:unit.team,remaining:5},unit);
    }
  }
  if (slot === 'E') unit.barrage = {angle,rank,start:world.elapsedTime, fired:0, tracers:0};
  if (slot === 'R') {
    const recast = world.elapsedTime < (unit.dashUntil ?? 0);
    unit.dashUntil = recast ? 0 : world.elapsedTime+8;
    unit.dashAfter = world.elapsedTime+1.5;
    unit.tempoDash={x:unit.x,y:unit.y,start:world.elapsedTime,angle};
    Object.assign(unit,getMovementDestination(world,unit,unit.x+Math.cos(angle)*ab.range,unit.y+Math.sin(angle)*ab.range));
    unit.moveTarget=null;
    unit.tempoShot=true;
    unit.attackCooldown=0;
    applyTimedEffect(unit,{type:'tempoSpeed',pct:ab.attackSpeed[rank-1],remaining:6},unit);
    applyTimedEffect(unit,{type:'msBonus',tag:'tempo',pct:ab.moveSpeed[rank-1],remaining:6},unit);
  }
}

export function updateBarrage(world, unit) {
  const volley = unit.barrage;
  if (!volley) return;
  if (!unit.alive || hasStatus(unit,'stun') || hasStatus(unit,'stasis')) { unit.barrage=null; return; }
  // Four purely visual tracers between successive half-second combat rounds.
  while (volley.tracers<30 && world.elapsedTime+1e-9>=volley.start+(volley.tracers+1)*.1) {
    const index=++volley.tracers;
    if (index%5===0) continue;
    const angle=volley.angle;
    const dx=Math.cos(angle),dy=Math.sin(angle);
    let reach=unit.def.abilities.E.range;
    for (const enemy of world.getEnemiesOf(unit.team)) {
      if (!enemy.alive) continue;
      const x=enemy.x-unit.x,y=enemy.y-unit.y,along=x*dx+y*dy;
      const across=x*dy-y*dx,radius=enemy.radius+7;
      if (along>0 && Math.abs(across)<radius)
        reach=Math.min(reach,Math.max(0,along-Math.sqrt(radius*radius-across*across)));
    }
    world.pushVfx({type:'frontier',style:'tracer',key:'lesley_E',index,
      x:unit.x,y:unit.y,angle,reach,duration:.31});
  }
  while (volley.fired<6 && world.elapsedTime+1e-9 >= volley.start+(volley.fired+1)*.5) {
    fire(world,unit,'E',volley.rank,volley.angle);
    volley.fired++;
  }
  if (volley.fired===6) {
    unit.barrage=null;
    unit.visualEvent={type:'cast',slot:'E',phase:'release',time:world.elapsedTime,duration:.22,shotFacing:volley.angle};
  }
}

export function steerSeekingRound(world,p,dt) {
  p.trail ??= [];
  p.trail.push({x:p.x,y:p.y,traveled:p.traveled});
  while(p.trail.length>2 && p.traveled-p.trail[0].traveled>120)p.trail.shift();
  const heading=Math.atan2(p.vy,p.vx);
  let turn=0, nearest=Infinity;
  for (const enemy of world.getEnemiesOf(p.team)) {
    const distance=dist(p,enemy);
    if (!enemy.alive || distance>180 || distance>=nearest || hasStatus(enemy,'invisible')) continue;
    const delta=Math.atan2(enemy.y-p.y,enemy.x-p.x)-heading;
    const offset=Math.atan2(Math.sin(delta),Math.cos(delta));
    if (Math.abs(offset)>.45) continue;
    nearest=distance; turn=offset;
  }
  const angle=heading+Math.max(-3*dt,Math.min(3*dt,turn));
  p.vx=Math.cos(angle); p.vy=Math.sin(angle);
}
