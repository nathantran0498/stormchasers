import { parryControl } from './status-effects.js';
import { createProjectile } from './entities.js';
import { canTargetUnit, dealDamage } from './combat.js';
import { computeUnitStats } from './stats.js';
import { getAbilityValues } from './ability-values.js';
import { applyTimedEffect, hasMagicShield, isImmobilized } from './status-effects.js';
import { getMovementDestination } from './collision.js';
import { dist, normalize, projectPointOntoSegment } from './math.js';

function slash(world, start, end, style) {
  world.pushVfx({type:'shadowSlash', style, x:start.x, y:start.y, endX:end.x, endY:end.y,
    duration:style === 'finish' ? .75 : .38});
}

export function updateArinShadows(world, dt) {
  for (const unit of [...world.champions, ...world.minions]) {
    if (unit.chainPull) {
      const pull = unit.chainPull;
      const step = Math.min(1, dt / Math.max(.001, pull.remaining));
      Object.assign(unit, getMovementDestination(world, unit, unit.x + (pull.x-unit.x)*step, unit.y + (pull.y-unit.y)*step));
      pull.remaining -= dt;
      if (pull.remaining <= 0 || !unit.alive) delete unit.chainPull;
    }
    const shadow = unit.phantom;
    if (!shadow) continue;
    const age = world.elapsedTime - shadow.start;
    if (!unit.alive || age >= 2.85) { delete unit.phantom; continue; }
    const progress = Math.min(1, age / .85);
    shadow.x = shadow.fromX + (shadow.toX-shadow.fromX)*progress;
    shadow.y = shadow.fromY + (shadow.toY-shadow.fromY)*progress;
  }
}

export function swapShadow(world, unit) {
  if (isImmobilized(unit)) return {ok:false,reason:'rooted'};
  const start = {x:unit.x, y:unit.y};
  const shadow = unit.phantom;
  const end = getMovementDestination(world, unit, shadow.x, shadow.y);
  delete unit.phantom;
  unit.recallEnd = null;
  unit.moveTarget = null;
  Object.assign(unit,end);
  unit.visualEvent = {type:'cast',slot:'E',phase:'release',time:world.elapsedTime,duration:.3,
    swap:true,shotFacing:Math.atan2(end.y-start.y,end.x-start.x)};
  slash(world,start,end,'swap');
  const { damage } = getAbilityValues(unit, 'E');
  for (const enemy of world.getEnemiesOf(unit.team)) {
    if (canTargetUnit(world,unit,enemy) && projectPointOntoSegment(enemy.x,enemy.y,start.x,start.y,end.x,end.y).dist <= enemy.radius + 15)
      dealDamage(world,unit,enemy,damage,'magic',{slot:'E',area:true});
  }
  return {ok:true};
}

export function imminentPerilDamage(unit, rank, missingHp, stats) {
  return getAbilityValues(unit, 'R', rank, stats).damage + unit.def.abilities.R.missingRatio[rank-1] * missingHp;
}

export function castArin(world, unit, slot, rank, payload) {
  const ab = unit.def.abilities[slot];
  const target = slot === 'Q' || slot === 'R' ? world.findUnitById(payload.targetId) : payload;
  if (!target) return;
  const aim = normalize((target.x ?? unit.x)-unit.x, (target.y ?? unit.y)-unit.y);
  const dir = aim.len ? aim : {x:Math.cos(unit.facing), y:Math.sin(unit.facing)};
  if (slot === 'Q' || slot === 'W') {
    const values = getAbilityValues(unit,slot,rank);
    const launchFacing = Math.atan2(dir.y,dir.x);
    unit.visualEvent.shotFacing = launchFacing;
    const flight = slot === 'Q' ? {kind:'targetedAbility',targetId:target.id}
      : {kind:'skillshot',vx:dir.x,vy:dir.y,maxRange:ab.range};
    world.projectiles.push(createProjectile({...flight, launchFacing, abilityKey:'arin_'+slot, ownerId:unit.id,
      team:unit.team, rank, damage:values.damage, markDamage:values.empoweredDamage, spawnedAt:world.elapsedTime,
      x:unit.x, y:unit.y, startX:unit.x, startY:unit.y,
      speed:ab.projectileSpeed, radius:ab.projectileRadius}));
  } else if (slot === 'E') {
    const end = getMovementDestination(world,unit,unit.x+dir.x*ab.range,unit.y+dir.y*ab.range);
    unit.phantom = {x:unit.x,y:unit.y,fromX:unit.x,fromY:unit.y,toX:end.x,toY:end.y,start:world.elapsedTime};
  } else if (!isImmobilized(unit)) {
    const end = getMovementDestination(world,unit,unit.x+dir.x*ab.dashDistance,unit.y+dir.y*ab.dashDistance);
    slash(world,unit,end,'ultimate');
    unit.visualEvent.dashOrigin = {x:unit.x,y:unit.y};
    Object.assign(unit,end);
    const damage = dealDamage(world,unit,target,imminentPerilDamage(unit,rank,computeUnitStats(target).maxHp-target.hp),'magic',{slot:'R'});
    if (damage > 0) slash(world,target,target,'strike');
    if (!target.alive) slash(world,target,target,'finish');
  }
}

export function arinProjectileHit(world, projectile, target, owner) {
  const blocked = hasMagicShield(target);
  dealDamage(world,owner,target,projectile.damage,'magic',{slot:projectile.abilityKey.slice(-1),hinders:projectile.abilityKey==='arin_W'});
  if (!target.alive || target.kind === 'structure') return;
  if (projectile.abilityKey === 'arin_Q') {
    applyTimedEffect(target,{type:'kunaiMark',tag:owner.id,remaining:3,damage:projectile.markDamage,
      speed:owner.def.abilities.Q.speedBonus[projectile.rank-1]}, owner);
  } else {
    if (blocked || target.effects?.some(e=>e.type==='ccImmune') || parryControl(target,owner)) return;
    const dir = normalize(owner.x-target.x,owner.y-target.y);
    const length = Math.max(0,Math.min(100,dist(owner,target)-owner.radius-target.radius));
    target.chainPull = {sourceId:owner.id,x:target.x+dir.x*length,y:target.y+dir.y*length,remaining:.16};
    world.pushVfx({type:'shadowSlash',style:'hook',unitId:target.id,x:target.x,y:target.y,duration:.42});
    applyTimedEffect(target,{type:'slow',tag:'kama',remaining:1,pct:.3}, owner);
  }
}
