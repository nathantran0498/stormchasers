import { MINION_AGGRO_RANGE } from '../data/constants.js';
import { lanePoint, MAP_CONFIG } from '../data/map-config.js';
import { passiveTier } from '../data/champions/arin.js';
import { canCastAbility, castAbility } from './ability-system.js';
import { imminentPerilDamage } from './arin.js';
import { tryBasicAttack } from './combat.js';
import { getMovementDestination } from './collision.js';
import { dist, normalize, projectPointOntoSegment, segmentCircleEntry } from './math.js';
import { calculateMitigatedDamage, computeUnitStats } from './stats.js';
import { isImmobilized } from './status-effects.js';

function targetVelocity(bot, target, now) {
  const prev = bot.lastArinObservation;
  bot.lastArinObservation = {id:target.id, x:target.x, y:target.y, time:now};
  if (!prev || prev.id !== target.id) return {x:0,y:0};
  const dt = now-prev.time, delta = normalize(target.x-prev.x,target.y-prev.y);
  const speed = dt > 0 && dt < .8 ? Math.min(delta.len/dt,computeUnitStats(target).moveSpeed) : 0;
  return {x:delta.x*speed,y:delta.y*speed};
}

function chainAim(enemies, bot, origin, target, velocity) {
  const ab = bot.def.abilities.W;
  const delay = ab.castTime + dist(origin,target)/ab.projectileSpeed;
  const aim = {x:target.x+velocity.x*delay,y:target.y+velocity.y*delay};
  const dir = normalize(aim.x-origin.x,aim.y-origin.y);
  const end = {x:origin.x+dir.x*ab.range,y:origin.y+dir.y*ab.range};
  const contact = segmentCircleEntry(origin,end,aim,target.radius+ab.projectileRadius);
  if (contact === null) return null;
  for (const unit of enemies) {
    if (unit.id === target.id || !unit.alive) continue;
    const obstruction = segmentCircleEntry(origin,end,unit,unit.radius+ab.projectileRadius);
    if (obstruction !== null && obstruction <= contact) return null;
  }
  return aim;
}

function safeLanding(world, bot, point, enemy, stats, towers, lethal) {
  const fountain = MAP_CONFIG.fountains[enemy.team];
  if (dist(point,fountain) <= fountain.radius) return false;
  const home = MAP_CONFIG.fountains[bot.team];
  const retreat = normalize(home.x-point.x,home.y-point.y);
  let damage = 0;
  for (const t of towers) {
    const dx = point.x-t.x, dy = point.y-t.y;
    if (Math.hypot(dx,dy) > t.attackRange) continue;
    if (!lethal) return false;
    // Distance along the way home until the bot actually leaves this tower's disk.
    const dot = dx*retreat.x+dy*retreat.y;
    const exit = -dot + Math.sqrt(Math.max(0,dot*dot+t.attackRange**2-dx*dx-dy*dy));
    const shots = Math.ceil((.5+exit/stats.moveSpeed)*t.attackSpeed);
    for (let i=0;i<shots;i++) {
      const streak = t.lockChampionId === bot.id ? t.consecutiveShots : 0;
      damage += calculateMitigatedDamage(t.attackDamage*(1+.35*Math.min(6,streak+i)),'physical',stats);
    }
  }
  return !damage || bot.hp-damage > stats.maxHp*.22;
}

export function playArinTrade(world, bot, enemy, stats, towers, move, retreating, enemies) {
  if (!enemy) return false;
  const distance = dist(bot,enemy), home = MAP_CONFIG.fountains[bot.team];
  const velocity = targetVelocity(bot,enemy,world.elapsedTime);
  const dir = normalize(enemy.x-bot.x,enemy.y-bot.y);
  const shadow = bot.phantom;
  const ab = bot.def.abilities;
  const enemyStats = computeUnitStats(enemy);
  const mark = enemy.effects.find(e=>e.type==='kunaiMark' && e.tag===bot.id);
  const attackers = enemies.filter(m=>m.kind==='minion' &&
    Math.min(dist(bot,m),dist(enemy,m))<=MINION_AGGRO_RANGE);
  const allies = world.minions.filter(m=>m.alive && m.team===bot.team);
  const coverDistance = allies.reduce((nearest,m)=>Math.min(nearest,dist(enemy,m)),dist(enemy,home));
  const exposure = Math.min(3, .5 + coverDistance/stats.moveSpeed);
  const minionDamage = attackers.reduce((sum,m)=>sum+
    Math.ceil(exposure*m.attackSpeed)*calculateMitigatedDamage(m.attackDamage,'physical',stats),0);
  const missing = stats.maxHp-bot.hp;
  const heal = world.elapsedTime >= (bot.embraceReadyAt ?? 0)
    ? Math.min(missing,(15+5*(bot.level-1)+missing*(.03+.01*passiveTier(bot.level)))*(1-(stats.healReduction||0))) : 0;
  const withdraw = retreating || bot.hp+heal-minionDamage < stats.maxHp*.3 ||
    (attackers.some(m=>m.championAggroId===bot.id) && !mark && bot.effects.some(e=>e.tag==='dark_kunai'));
  if (withdraw) {
    if (distance>620 && !shadow) return false;
    if (shadow && dist(shadow,home)+90 < dist(bot,home) && dist(shadow,enemy)>distance &&
        safeLanding(world,bot,shadow,enemy,stats,towers,false)) castAbility(world,bot,'E');
    else if (!shadow && distance<480 && !isImmobilized(bot) && castAbility(world,bot,'E',home).ok) return true;
    else move(home);
    return true;
  }
  if (distance > ab.E.range + enemy.radius) return false;
  if (mark && mark.remaining > bot.def.stats.attackWindup && distance<=stats.attackRange &&
      safeLanding(world,bot,bot,enemy,stats,towers,false) && tryBasicAttack(world,bot,enemy)) return true;

  const lethalR = () => {
    const rank = bot.ranks.R;
    const raw = imminentPerilDamage(bot,rank,enemyStats.maxHp-enemy.hp,stats) +
      (mark && mark.remaining>ab.R.castTime ? mark.damage : 0);
    return calculateMitigatedDamage(raw,'magic',enemyStats,stats)>=enemy.hp;
  };
  if (!isImmobilized(bot) && canCastAbility(world,bot,'R',{targetId:enemy.id}).ok && lethalR()) {
    const end = getMovementDestination(world,bot,bot.x+dir.x*ab.R.dashDistance,bot.y+dir.y*ab.R.dashDistance);
    if (safeLanding(world,bot,end,enemy,stats,towers,true)) {
      castAbility(world,bot,'R',{targetId:enemy.id});
      return true;
    }
  }
  const nearWave = allies.some(m=>dist(m,bot)<470);
  if (!nearWave && dist(bot,home)>dist(lanePoint(.5),home)+180) return false;
  if (shadow && safeLanding(world,bot,shadow,enemy,stats,towers,false) &&
      dist(bot,shadow)>60 && projectPointOntoSegment(enemy.x,enemy.y,bot.x,bot.y,shadow.x,shadow.y).dist<=enemy.radius+15 &&
      castAbility(world,bot,'E').ok) return true;
  if (!safeLanding(world,bot,bot,enemy,stats,towers,false)) return false;
  if (!mark && heal>0 && missing>stats.maxHp*.2 && enemies.some(m=>m.kind==='minion' &&
      dist(m,bot)<=stats.attackRange && m.hp<=calculateMitigatedDamage(stats.attackDamage,'physical',computeUnitStats(m),stats))) return false;

  let chainBlocked = false;
  const pull = normalize(bot.x-enemy.x,bot.y-enemy.y);
  const pullLength = Math.min(100,Math.max(0,distance-bot.radius-enemy.radius));
  const pulled = {x:enemy.x+pull.x*pullLength,y:enemy.y+pull.y*pullLength};
  const pullIntoTower = world.structures.some(t=>t.alive && t.team===bot.team && t.structureKind==='turret' &&
    dist(t,enemy)>t.attackRange && dist(t,pulled)<=t.attackRange);
  for (const slot of mark || pullIntoTower ? ['W','Q'] : ['Q','W']) {
    if (slot==='Q') {
      if (castAbility(world,bot,'Q',{targetId:enemy.id}).ok) return true;
      continue;
    }
    if (distance>ab.W.range || !canCastAbility(world,bot,'W').ok) continue;
    const aim = chainAim(enemies,bot,bot,enemy,velocity);
    if (aim) return castAbility(world,bot,'W',aim).ok;
    chainBlocked = true;
  }
  if (chainBlocked) {
    const offsets = [-1,1].map(sign=>getMovementDestination(world,bot,
      bot.x-dir.y*90*sign, bot.y+dir.x*90*sign)).sort((a,b)=>dist(a,home)-dist(b,home));
    const flank = offsets.find(p=>safeLanding(world,bot,p,enemy,stats,towers,false) && chainAim(enemies,bot,p,enemy,velocity));
    if (flank) { move(flank); return true; }
    return false;
  }
  if (safeLanding(world,bot,enemy,enemy,stats,towers,false) && attackers.length<=2) {
    if (distance<=stats.attackRange) return tryBasicAttack(world,bot,enemy);
    if (!shadow && !isImmobilized(bot) && castAbility(world,bot,'E',{x:enemy.x,y:enemy.y}).ok) return true;
    if (mark && (distance-stats.attackRange)/stats.moveSpeed + bot.def.stats.attackWindup < mark.remaining) { move(enemy); return true; }
  }
  return false;
}
