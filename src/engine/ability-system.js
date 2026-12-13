import { castButch, thrownAxeHit } from './butch.js';
import { castLucius, grabHit } from './lucius.js';
import { visibleTo } from '../engine/vision.js';
/**
 * Data-driven ability validation, casting, skillshots, ground zones, and leaps.
 */

import { castFreya, fireboltHit, tickField } from './freya.js';
import { castAzzann } from './azzann.js';
import { castLesley } from './lesley.js';
import { castMeiko } from './meiko.js';
import { releaseCiara } from './ciara.js';
import { releaseVerosa } from './verosa.js';
import { trackMission } from './mission-stats.js';
import { releaseBarnard, validWardTarget, amuletHit } from './barnard.js';
import { releaseAntares, spearContact } from './antares.js';
import { primePursuit, runeCast } from './runes.js';
import { castArin, arinProjectileHit, swapShadow } from './arin.js';
import { DAMAGE_TYPES, getMaxRankAtLevel, TARGET_TYPES } from '../data/constants.js';
import {
  angleBetween,
  clamp,
  constrainToPlayableLane,
  dist,
  normalize,
  projectPointOntoSegment,
} from './math.js';
import { createProjectile, createZone } from './entities.js';
import { getAbilityValues } from './ability-values.js';
import { computeUnitStats } from './stats.js';
import {
  hasMagicShield,
  applyFrostbite,
  empowerBasicAttacks,
  applyTimedEffect,
  cancelPendingAction,
  applyToxinStacks,
  getToxinStacks,
  isActionLocked,
  isImmobilized,
  triggerUnstableFrostbite,
} from './status-effects.js';
import { canTargetUnit, dealDamage } from './combat.js';

export function canRankUpAbility(champion, slot) {
  if (!champion || champion.skillPoints <= 0) return false;
  const def = champion.def.abilities[slot];
  if (!def) return false;
  const maxForLevel = getMaxRankAtLevel(slot, champion.level);
  return champion.ranks[slot] < Math.min(def.maxRank, maxForLevel);
}

export function rankUpAbility(champion, slot) {
  if (!canRankUpAbility(champion, slot)) return false;
  champion.ranks[slot] += 1;
  champion.skillPoints -= 1;
  return true;
}

export function getAbilityCost(champion, slot) {
  const rank = champion.ranks[slot];
  if (rank <= 0) return 0;
  const ab = champion.def.abilities[slot];
  return ab.cost[rank - 1] ?? 0;
}

export function getAbilityMaxCooldown(champion, slot, rank = champion.ranks[slot]) {
  if (rank <= 0) return 0;
  const ab = champion.def.abilities[slot];
  const base = ab.cooldown[rank - 1] ?? 0;
  return base * (100 - computeUnitStats(champion).cooldownReduction) / 100;
}

export function canCastAbility(world, champion, slot, payload = {}) {
  if (champion?.spiritGuard) {
    const canEnd = slot==='W' && champion.alive && world.phase==='playing' && !champion.controllerId &&
      world.elapsedTime-champion.spiritGuard.start >= champion.def.abilities.W.minDuration-1e-9;
    return canEnd ? {ok:true} : {ok:false,reason:'locked'};
  }
  if(champion?.controllerId || champion?.possession)return {ok:false,reason:'possessed'};
  if(champion?.championId==='azzann'){
    if(slot==='W' && !champion.auraNext && champion.hp<computeUnitStats(champion).maxHp*.15)return {ok:false,reason:'health'};
    if(slot==='Q' && isImmobilized(champion))return {ok:false,reason:'rooted'};
  }
  if (champion?.effects.some(e=>e.type==='taunt')) return {ok:false,reason:'taunted'};
  const sweep = champion?.reeling && slot==='Q' && !champion.pendingAction && !isImmobilized(champion);
  if (world.phase !== 'playing' || !champion || !champion.alive || (isActionLocked(champion) && !sweep && champion.pendingAction?.kind !== 'attack' && !(champion.championId==='barnard' && slot==='R'))) return { ok: false, reason: 'locked' };
  if (champion.effects.some(e=>e.type==='polymorph'||e.type==='fear')) return {ok:false,reason:'locked'};
  const rank = champion.ranks[slot];
  if (rank <= 0) return { ok: false, reason: 'unlearned' };
  if (champion.championId==='lesley') {
    if (slot==='R' && isImmobilized(champion)) return {ok:false,reason:'rooted'};
    if (slot==='R' && world.elapsedTime < champion.dashUntil) return {ok:world.elapsedTime>=champion.dashAfter,reason:'recast'};
  }
  if (champion.championId === 'arin' && slot === 'E' && champion.phantom)
    return isImmobilized(champion) ? {ok:false, reason:'rooted'} : {ok:true};
  if (slot==='E' && champion.thrownBlade?.anchored)
    return isImmobilized(champion) ? {ok:false,reason:'rooted'} : {ok:true};
  if (champion.cooldowns[slot] > 0) return { ok: false, reason: 'cooldown' };

  const cost = getAbilityCost(champion, slot);
  if (champion.mana < cost) return { ok: false, reason: 'mana' };

  const ab = champion.def.abilities[slot];
  if (champion.championId==='ciara' && slot==='Q' && isImmobilized(champion)) return {ok:false,reason:'rooted'};
  if (champion.championId==='barnard' && ['W','E'].includes(slot) && isImmobilized(champion)) return {ok:false,reason:'rooted'};
  if (ab.targetType === TARGET_TYPES.UNIT_ALLY_CHAMPION) {
    const ally = world.findUnitById(payload.targetId);
    if (!validWardTarget(champion, ally) || dist(champion, ally) > ab.range) return {ok:false,reason:'no_target'};
  }
  if (champion.championId === 'antares' && slot==='W' && isImmobilized(champion)) return {ok:false,reason:'rooted'};
  if (ab.targetType === TARGET_TYPES.UNIT_ENEMY || ab.targetType === TARGET_TYPES.UNIT_ENEMY_CHAMPION) {
    const target = world.findUnitById(payload.targetId);
    if (!visibleTo(world,champion.team,target) || !canTargetUnit(world, champion, target)) {
      return { ok: false, reason: 'no_target' };
    }
    if (ab.targetType === TARGET_TYPES.UNIT_ENEMY_CHAMPION && target.kind !== 'champion') {
      return { ok: false, reason: 'need_champion' };
    }
    if (dist(champion, target) > ab.range) {
      return { ok: false, reason: 'out_of_range' };
    }
    if (champion.championId === 'slayther' && slot === 'R' && isImmobilized(champion)) {
      return { ok: false, reason: 'rooted' };
    }
  }

  return { ok: true };
}

function triggerCastEquipment(world, champion) {
  if ((champion.inventory?.includes('wellhilt') || champion.inventory?.includes('runewell')) &&
      world.elapsedTime >= (champion.wellReadyAt ?? 0)) {
    applyTimedEffect(champion,{type:'wellPrimed',item:champion.inventory.includes('runewell')?'runewell':'wellhilt',remaining:4},champion);
  }
  const spire = champion.inventory?.includes('wardglass');
  const mantle = champion.inventory?.includes('citrine');
  if ((!spire && !mantle && !champion.inventory?.includes('amberward')) || world.elapsedTime < (champion.amberReadyAt ?? 0)) return;
  const {abilityPower:ap,armor} = computeUnitStats(champion);
  const amount = Math.max(spire ? 65 + .15 * ap : 40 + .1 * ap, mantle ? 60 + .15 * ap + .25 * armor : 0);
  applyTimedEffect(champion, {
    type:'amberShield', shieldAgainst:'all', tag:'amberVeil', item:mantle?'citrine':spire?'wardglass':'amberward', amount, remaining:2
  }, champion);
  champion.amberReadyAt = world.elapsedTime + 16;
}

export function castAbility(world, champion, slot, payload = {}) {
  const check = canCastAbility(world, champion, slot, payload);
  if (!check.ok) return check;
  if (champion.spiritGuard) {
    delete champion.spiritGuard;
    champion.visualEvent=null;
    return {ok:true};
  }
  const reel = slot==='E' && champion.thrownBlade?.anchored;
  const sweep = slot==='Q' && Boolean(champion.reeling);
  if (reel) payload={x:champion.thrownBlade.x,y:champion.thrownBlade.y};
  if (sweep || (champion.championId==='meiko' && slot==='W')) payload={};
  const freeDash=champion.championId==='lesley' && slot==='R' && world.elapsedTime<champion.dashUntil;
  if (champion.championId === 'arin' && slot === 'E' && champion.phantom) {
    cancelPendingAction(champion);
    const result = swapShadow(world,champion);
    if (result.ok) { primePursuit(champion,world.elapsedTime); triggerCastEquipment(world, champion); trackMission(champion,'casts'); }
    return result;
  }
  champion.recallEnd = null;

  const rank = champion.ranks[slot];
  const ab = champion.def.abilities[slot];
  cancelPendingAction(champion);
  trackMission(champion,'casts');
  if (!freeDash && !reel) {
    champion.mana -= getAbilityCost(champion, slot);
    champion.cooldowns[slot] = getAbilityMaxCooldown(champion, slot);
  }

  // Face cast point or target when directional/targeted
  if (payload.targetId) {
    const t = world.findUnitById(payload.targetId);
    if (t) champion.facing = angleBetween(champion, t);
  } else if (payload.x !== undefined && payload.y !== undefined) {
    if (dist(champion, payload) > 4) {
      champion.facing = angleBetween(champion, payload);
    }
  }

  if ((champion.championId==='meiko' && slot==='W') || (champion.championId==='azzann' && slot==='W') || (champion.championId==='lesley' && ab.castTime===0) || (champion.championId==='barnard' && slot==='R') || (champion.championId==='ciara' && slot==='W')) {
    champion.visualEvent={type:'cast',slot,phase:'release',time:world.elapsedTime,duration:.45};
    triggerCastEquipment(world,champion);
    releaseAbility(world,champion,slot,rank,payload);
    return {ok:true};
  }
  const windup = reel ? ab.dashWindup : ab.castTime ?? 0.25;
  const castPayload = { ...payload };
  if (slot === "Q" && ["ciara","meiko"].includes(champion.championId)) castPayload.castCooldown = champion.cooldowns.Q;
  if (champion.championId==='meiko') Object.assign(castPayload,{reel,sweep});
  if (champion.championId === 'slayther' && slot === 'R') {
    const target = world.findUnitById(payload.targetId);
    castPayload.landing = { x: target.x, y: target.y };
  }
  if (ab.targetType === TARGET_TYPES.POINT) Object.assign(castPayload, clampTargetPoint(champion, payload, ab.range));
  if (!ab.canMoveDuringCast) champion.moveTarget = null;
  champion.pendingAction = {
    kind: 'ability', slot, rank, payload: castPayload, releaseAt: world.elapsedTime + windup,
  };
  champion.visualEvent = { type: 'cast', slot, phase: 'windup', time: world.elapsedTime, windup, duration: windup + 0.3 };
  if (champion.championId==='meiko') Object.assign(champion.visualEvent,{reel,sweep});
  return { ok: true };
}

export function updateAbilityCasts(world) {
  for (const champion of world.champions) {
    if (world.phase !== 'playing') return;
    const action = champion.pendingAction;
    if (action?.kind !== 'ability') continue;
    const ab = champion.def.abilities[action.slot];
    if (ab.maintainRange) {
      const target = world.findUnitById(action.payload.targetId);
      if (!canTargetUnit(world,champion,target) || dist(champion,target)>ab.range) {
        cancelPendingAction(champion);
        continue;
      }
      champion.facing = angleBetween(champion,target);
    }
    if (world.elapsedTime + 1e-9 < action.releaseAt) continue;
    cancelPendingAction(champion);
    if (!champion.alive || (isActionLocked(champion) &&
        !(champion.reeling && action.payload.sweep && !isImmobilized(champion)))) continue;
    const butcheringLeap = champion.championId === 'slayther' && action.slot === 'R';
    // Ordinary targeted casts retain their initial range check. Sustained locks were validated above.
    if (action.payload.targetId && !butcheringLeap) {
      const target = world.findUnitById(action.payload.targetId);
      if (ab.targetType===TARGET_TYPES.UNIT_ALLY_CHAMPION) {
        if (!validWardTarget(champion,target)) continue;
      } else if (!canTargetUnit(world, champion, target)) continue;
    }
    if (butcheringLeap && isImmobilized(champion)) continue;
    champion.visualEvent = { type: 'cast', slot: action.slot, phase: 'release', time: world.elapsedTime, duration: 0.3 };
    triggerCastEquipment(world, champion);
    releaseAbility(world, champion, action.slot, action.rank, action.payload);
  }
}

function releaseAbility(world, champion, slot, rank, payload) {
  runeCast(champion,slot,payload,world.elapsedTime);
  const ab = champion.def.abilities[slot];
  const stats = computeUnitStats(champion);
  const key = `${champion.championId}_${slot}`;
  if (champion.championId==='butch') return castButch(world,champion,slot,rank,payload);
  if (champion.championId==='meiko') return castMeiko(world,champion,slot,rank,payload);
  if (champion.championId==='lucius') return castLucius(world,champion,slot,rank,payload);
  if (champion.championId==='freya') return castFreya(world,champion,slot,rank,payload);
  if(champion.championId==='azzann')return castAzzann(world,champion,slot,rank,payload);
  if (champion.championId === 'lesley') return castLesley(world,champion,slot,rank,payload);
  if (champion.championId === 'ciara') return releaseCiara(world,champion,slot,rank,payload);
  if (champion.championId === 'verosa') return releaseVerosa(world,champion,slot,rank,payload);
  if (champion.championId === 'barnard') return releaseBarnard(world,champion,slot,rank,payload);
  if (champion.championId === 'antares') return releaseAntares(world,champion,slot,rank,payload);
  if (champion.championId === 'arin') return castArin(world,champion,slot,rank,payload);
  switch (ab.castKey ?? key) {
    case 'annalita_Q':
      castAnnalitaQ(world, champion, ab, rank, stats, payload);
      break;
    case 'annalita_W':
      castAnnalitaW(world, champion, ab, payload);
      break;
    case 'annalita_E':
      castAnnalitaE(world, champion, ab, rank, stats, payload);
      break;
    case 'annalita_R':
      castAnnalitaR(world, champion, ab, rank, stats, payload);
      break;

    case 'slayther_Q':
      castSlaytherQ(world, champion, ab, rank, stats);
      break;
    case 'slayther_W':
      castSlaytherW(world, champion, ab, rank);
      // The grip effect follows the active buff in the sprite renderer.
      return { ok: true };
    case 'slayther_E':
      castSlaytherE(world, champion, ab, rank);
      break;
    case 'slayther_R':
      castSlaytherR(world, champion, ab, rank, stats, payload);
      break;

    case 'reeva_Q':
      castReevaQ(world, champion, ab, rank, stats, payload);
      break;
    case 'reeva_W':
      castReevaW(world, champion, ab, payload);
      break;
    case 'reeva_E':
      castReevaE(world, champion, ab);
      break;
    case 'reeva_R':
      castReevaR(world, champion, ab, rank, stats);
      return { ok: true };
  }

  const visualTarget = key === 'slayther_R' && payload.landing ? payload.landing : payload.targetId ? world.findUnitById(payload.targetId)
    : (slot === 'W' ? clampTargetPoint(champion, payload, ab.range ?? 0) : champion);
  world.pushVfx({
    type: 'ability',
    abilityKey: key,
    angle: champion.facing,
    x: champion.x,
    y: champion.y,
    targetX: visualTarget?.x ?? champion.x,
    targetY: visualTarget?.y ?? champion.y,
    radius: ab.radius ?? 60,
    duration: key === 'reeva_W' ? 0.35 : 0.55,
  });
  return { ok: true };
}

/* ==================== ANNALITA ==================== */

function castAnnalitaQ(world, caster, ab, rank, stats, payload) {
  const dir = getCastDirection(caster, payload);
  world.projectiles.push(createProjectile({
    spawnedAt: world.elapsedTime, kind: 'frostWave', abilityKey: 'annalita_Q', ownerId: caster.id, team: caster.team,
    x: caster.x, y: caster.y, startX: caster.x, startY: caster.y,
    vx: dir.x, vy: dir.y, speed: ab.range / ab.travelDuration,
    maxRange: ab.range, radius: ab.width / 2, pierce: true,
    damage: getAbilityValues(caster, 'Q', rank, stats).damage,
  }));
}

function castAnnalitaW(world, caster, ab, payload) {
  const pos = clampTargetPoint(caster, payload, ab.range);
  world.zones.push(
    createZone({
      spawnedAt: world.elapsedTime,
      kind: 'pillar_of_ice',
      team: caster.team,
      ownerId: caster.id,
      x: pos.x,
      y: pos.y,
      radius: ab.radius,
      coreRadius: ab.coreRadius,
      auraRadius: ab.auraRadius,
      duration: ab.duration,
      slowPct: ab.slowPct,
      allyMsBonusPct: ab.allyMsBonusPct,
      color: '#67e0ff',
    })
  );
}

function castAnnalitaE(world, caster, ab, rank, stats, payload) {
  world.pushVfx({ type: 'muzzle', championId: 'annalita', abilityKey: 'annalita_E',
    x: caster.x, y: caster.y, angle: caster.facing, color: '#d3f5ff', duration: .14 });
  world.projectiles.push(createProjectile({
    launchFacing: caster.facing, spawnedAt: world.elapsedTime, kind: 'targetedAbility', abilityKey: 'annalita_E', ownerId: caster.id,
    team: caster.team, targetId: payload.targetId,
    x: caster.x, y: caster.y, speed: ab.speed, radius: ab.projectileRadius,
    normalDamage: getAbilityValues(caster, 'E', rank, stats).damage,
    empoweredDamage: getAbilityValues(caster, 'E', rank, stats).empoweredDamage,
    color: '#8cecff',
  }));
}

function castAnnalitaR(world, caster, ab, rank, stats, payload) {
  const target = world.findUnitById(payload.targetId);
  if (!target) return;
  const pParams = caster.def.abilities.P.params;
  const empowered = triggerUnstableFrostbite(target, pParams);
  const rawDmg = getAbilityValues(caster, ab.slot, rank, stats).damage;

  const blocked = hasMagicShield(target);
  dealDamage(world, caster, target, rawDmg, DAMAGE_TYPES.MAGIC,{slot:'R',hinders:true});
  if (target.alive) applyFrostbite(target,caster,pParams);
  if (target.alive && !blocked) {
    applyTimedEffect(target, {
      type: 'stasis',
      tag: 'annalita_r_stasis',
      remaining: ab.stasisDuration,
    }, caster);
    target.moveTarget = null;
    target.attackTargetId = null;

    if (target.effects.some(e=>e.tag==='annalita_r_stasis')) world.pushVfx({
      type: 'floatingText',
      x: target.x,
      y: target.y - target.radius - 26,
      text: empowered ? 'CRYSTALLIZED!' : 'STASIS',
      color: '#d4f7ff',
      duration: 1.2,
    });
  }

  world.pushVfx({
    type: 'ring',
    x: target.x,
    y: target.y,
    radius: 75,
    color: '#99e6ff',
    duration: 0.55,
  });
}

/* ==================== SLAYTHER ==================== */

function castSlaytherQ(world, caster, ab, rank, stats) {
  const rawDmg = getAbilityValues(caster, ab.slot, rank, stats).damage;

  for (const enemy of world.getEnemiesOf(caster.team)) {
    if (!canTargetUnit(world, caster, enemy)) continue;
    if (dist(caster, enemy) <= ab.radius + enemy.radius) {
      dealDamage(world, caster, enemy, rawDmg, DAMAGE_TYPES.PHYSICAL,{slot:'Q',area:true});
    }
  }
}

function castSlaytherW(world, caster, ab, rank) {
  empowerBasicAttacks(caster, {
    type: 'slaytherW',
    tag: 'slayther_w',
    remaining: ab.buffDuration,
    adMultiplier: ab.adMultiplier[rank - 1],
    championHealRatio: ab.championHealRatio,
    nonChampionHealRatio: ab.nonChampionHealRatio,
  });
}

function castSlaytherE(world, caster, ab, rank) {
  const shredPct = ab.armorShredPct[rank - 1];

  for (const enemy of world.getEnemiesOf(caster.team)) {
    if (!canTargetUnit(world, caster, enemy)) continue;
    if (dist(caster, enemy) <= ab.radius + enemy.radius) {
      applyTimedEffect(enemy, {
        type: 'armorShred',
        tag: 'slayther_e_shred',
        pct: shredPct,
        remaining: ab.duration,
      }, caster);
      applyTimedEffect(enemy, {
        type: 'slow',
        tag: 'slayther_e_slow',
        pct: ab.slowPct,
        remaining: ab.duration,
      }, caster);
    }
  }
}

function castSlaytherR(world, caster, ab, rank, stats, payload) {
  const landing = payload.landing ?? world.findUnitById(payload.targetId);
  if (!landing) return;

  const threshold = getAbilityValues(caster, ab.slot, rank, stats).threshold;
  caster.moveTarget = null;
  caster.activeLeap = {
    startX: caster.x,
    startY: caster.y,
    targetId: payload.targetId,
    landing: clampTargetPoint(caster, landing, ab.range),
    elapsed: 0,
    startedAt: world.elapsedTime,
    duration: ab.leapDuration,
    threshold,
    maxRange: ab.range,
  };
}

/* ==================== REEVA ==================== */

function castReevaQ(world, caster, ab, rank, stats, payload) {
  const target = world.findUnitById(payload.targetId);
  if (!target) return;
  const rawDmg = getAbilityValues(caster, ab.slot, rank, stats).damage;

  caster.facing = angleBetween(caster, target);
  caster.visualEvent.shotFacing = caster.facing;
  world.pushVfx({ type: 'muzzle', championId: 'reeva', abilityKey: 'reeva_Q', x: caster.x, y: caster.y,
    angle: caster.facing, color: '#e1ff9c', duration: .14 });
  world.projectiles.push(
    createProjectile({
      startX: caster.x, startY: caster.y, launchFacing: caster.facing,
      spawnedAt: world.elapsedTime,
      kind: 'targetedAbility',
      abilityKey: 'reeva_Q',
      team: caster.team,
      ownerId: caster.id,
      targetId: target.id,
      x: caster.x,
      y: caster.y,
      speed: ab.projectileSpeed,
      radius: 10,
      damage: rawDmg,
      toxinStacks: ab.toxinStacks,
      color: '#82ff85',
    })
  );
}

function castReevaW(world, caster, ab, payload) {
  const pos = clampTargetPoint(caster, payload, ab.range);
  world.zones.push(
    createZone({
      spawnedAt: world.elapsedTime,
      kind: 'chemical_strand',
      team: caster.team,
      ownerId: caster.id,
      x: pos.x,
      y: pos.y,
      radius: ab.radius,
      duration: ab.duration,
      slowPct: ab.slowPct,
      toxinTickInterval: ab.toxinTickInterval,
      endRootDuration: ab.endRootDuration,
      color: '#5ce35f',
    })
  );
}

function castReevaE(world, caster, ab) {
  empowerBasicAttacks(caster, {
    type: 'reevaE',
    tag: 'reeva_e',
    remaining: ab.duration,
    pierceLength: ab.pierceLength,
    pierceWidth: ab.pierceWidth,
    secondaryMult: ab.secondaryDamageMultiplier,
  });

  world.pushVfx({
    type: 'ring',
    x: caster.x,
    y: caster.y,
    radius: 44,
    color: '#6effa8',
    duration: 0.35,
  });
}

function castReevaR(world, caster, ab, rank, stats) {
  const baseDmg = getAbilityValues(caster, ab.slot, rank, stats).damage;
  const perStackDmg = getAbilityValues(caster, ab.slot, rank, stats).perStackDamage;

  const hits = [];
  for (const enemy of world.getEnemiesOf(caster.team)) {
    if (!canTargetUnit(world, caster, enemy)) continue;
    if (dist(caster, enemy) <= ab.radius + enemy.radius) {
      hits.push({ x: enemy.x, y: enemy.y, kind: enemy.kind });
      const stacks = getToxinStacks(enemy);
      const totalRaw = baseDmg + stacks * perStackDmg;
      dealDamage(world, caster, enemy, totalRaw, DAMAGE_TYPES.PHYSICAL,{slot:'R',area:true});
      applyToxinStacks(enemy, caster, 1);
    }
  }
  world.pushVfx({ type: 'ability', abilityKey: 'reeva_R', x: caster.x, y: caster.y,
    radius: ab.radius, hits, duration: .86 });
}

/* ==================== PROJECTILE, ZONE, LEAP UPDATES ==================== */

export function onAbilityProjectileHit(world, proj, target, owner) {
  if (!owner) return;
  if (proj.abilityKey==='butch_Q') return thrownAxeHit(world,proj,target,owner);
  if (proj.abilityKey==='lucius_E') return grabHit(world,owner,target,proj.damage);
  if (proj.abilityKey==='freya_Q') return fireboltHit(world,owner,target,proj.damage);
  if (proj.abilityKey?.startsWith('lesley_')) {
    dealDamage(world,owner,target,proj.damage,DAMAGE_TYPES.PHYSICAL,{slot:proj.abilityKey.slice(-1)});
    if (proj.abilityKey==='lesley_E') world.pushVfx({type:'frontier',style:'impact',x:target.x,y:target.y,
      height:target.kind==='champion'?44:22,duration:.32});
    if (proj.abilityKey==='lesley_Q' && target.alive) {
      owner.markedTarget=target.id;
      owner.markedUntil=world.elapsedTime+owner.def.abilities.Q.markDuration;
      owner.attackCooldown=0;
    }
    return;
  }
  if (proj.abilityKey === 'barnard_Q') return amuletHit(world,proj,target,owner);
  if (proj.abilityKey === 'antares_Q') return spearContact(world,proj,target,owner);
  if (proj.abilityKey?.startsWith('arin_')) return arinProjectileHit(world,proj,target,owner);
  world.pushVfx({ type: 'impact', style: owner.championId, x: target.x, y: target.y, radius: 38, duration: 0.35 });

  if (proj.abilityKey === 'annalita_Q') {
    const ab = owner.def.abilities.Q;
    const params = owner.def.abilities.P.params;
    const empowered = triggerUnstableFrostbite(target, params);
    const blocked = hasMagicShield(target);
    dealDamage(world, owner, target, proj.damage, DAMAGE_TYPES.MAGIC,{slot:'Q',area:true,hinders:true});
    if (blocked) {applyFrostbite(target,owner,params);return;}
    applyTimedEffect(target, { type: 'slow', tag: 'annalita_q_slow', pct: ab.slowPct, remaining: ab.slowDuration }, owner);
    const position = projectPointOntoSegment(target.x, target.y, proj.startX, proj.startY,
      proj.startX + proj.vx * ab.range, proj.startY + proj.vy * ab.range);
    if (position.t >= ab.tipStartRatio) {
      applyTimedEffect(target, { type: 'root', tag: 'annalita_q_root', remaining: empowered ? ab.empoweredRootDuration : ab.rootDuration }, owner);
    }
    applyFrostbite(target, owner, params);
    return;
  }

  if (proj.abilityKey === 'annalita_E') {
    const pParams = owner.def.abilities.P.params;
    const empowered = triggerUnstableFrostbite(target, pParams);
    const dmg = empowered ? proj.empoweredDamage : proj.normalDamage;
    dealDamage(world, owner, target, dmg, DAMAGE_TYPES.MAGIC,{slot:proj.abilityKey.slice(-1)});
    applyFrostbite(target, owner, pParams);

    world.pushVfx({
      type: 'burst',
      style: 'annalita', targetKind: target.kind, targetChampion: target.championId,
      x: target.x,
      y: target.y,
      radius: empowered ? 68 : 53,
      color: empowered ? '#ffffff' : '#7ae8ff',
      duration: 0.46,
    });
    return;
  }

  if (proj.abilityKey === 'reeva_Q') {
    dealDamage(world, owner, target, proj.damage, DAMAGE_TYPES.PHYSICAL,{slot:proj.abilityKey.slice(-1)});
    applyToxinStacks(target, owner, proj.toxinStacks);
    world.pushVfx({
      type: 'burst',
      style: 'reeva', abilityKey: 'reeva_Q', targetKind: target.kind, targetChampion: target.championId,
      x: target.x,
      y: target.y,
      radius: 30,
      color: '#7bf589',
      duration: 0.25,
    });
  }
}

export function updateZones(world, dt) {
  const nextZones = [];

  for (const z of world.zones) {
    const zoneDt = Math.min(dt, Math.max(0, world.elapsedTime - (z.spawnedAt ?? -Infinity)));
    z.elapsed += zoneDt;
    z.tickAccum += zoneDt;
    if (z.kind==='survey') {
      if (world.elapsedTime < z.spawnedAt + z.duration - 1e-9) nextZones.push(z);
      continue;
    }
    if (z.kind === 'pyromanic_field') {
      while (z.tickAccum >= 1 - 1e-9) {
        tickField(world, z);
        z.tickAccum -= 1;
      }
      if (z.elapsed < z.duration - 1e-9) nextZones.push(z);
      continue;
    }
    const owner = world.findUnitById(z.ownerId);

    if (z.kind === 'pillar_of_ice') {
      if (owner && owner.alive && dist(owner, z) <= z.auraRadius) {
        applyTimedEffect(owner, {
          type: 'msBonus',
          tag: 'annalita_w_ms',
          pct: z.allyMsBonusPct,
          remaining: 0.25,
        }, owner);
      }

      const pParams = owner?.def?.abilities?.P?.params;
      for (const enemy of world.getEnemiesOf(z.team)) {
        if (!canTargetUnit(world, { team: z.team }, enemy)) continue;
        if (dist(enemy, z) <= z.radius + enemy.radius && !hasMagicShield(enemy)) {
          applyTimedEffect(enemy, {
            type: 'slow',
            tag: 'annalita_w_slow',
            pct: z.slowPct,
            remaining: 0.25,
          }, owner);
          if (owner && pParams) {
            applyFrostbite(enemy, owner, pParams, { fromWZone: true });
          }
        }
      }
    }

    if (z.kind === 'chemical_strand') {
      const applyTickToxin = z.tickAccum >= z.toxinTickInterval;
      if (applyTickToxin) {
        z.tickAccum -= z.toxinTickInterval;
      }

      for (const enemy of world.getEnemiesOf(z.team)) {
        if (!canTargetUnit(world, { team: z.team }, enemy)) continue;
        if (dist(enemy, z) <= z.radius + enemy.radius) {
          applyTimedEffect(enemy, {
            type: 'slow',
            tag: 'reeva_w_slow',
            pct: z.slowPct,
            remaining: 0.25,
          }, owner);
          if (applyTickToxin && owner) {
            applyToxinStacks(enemy, owner, 1);
          }
        }
      }

      // Root on dissipation
      if (z.elapsed >= z.duration) {
        for (const enemy of world.getEnemiesOf(z.team)) {
          if (!canTargetUnit(world, { team: z.team }, enemy)) continue;
          if (dist(enemy, z) <= z.radius + enemy.radius) {
            applyTimedEffect(enemy, {
              type: 'root',
              tag: 'reeva_w_root',
              remaining: z.endRootDuration,
            }, owner);
            world.pushVfx({
              type: 'floatingText',
              x: enemy.x,
              y: enemy.y - enemy.radius - 22,
              text: 'ROOTED',
              color: '#9aff96',
              duration: 0.85,
            });
          }
        }
      }
    }

    if (z.elapsed < z.duration) {
      nextZones.push(z);
    }
  }

  world.zones = nextZones;
}

export function updateChampionLeaps(world, dt) {
  for (const champ of world.champions) {
    if (!champ.alive || !champ.activeLeap) continue;

    const leap = champ.activeLeap;
    const target = world.findUnitById(leap.targetId);
    leap.elapsed += Math.min(dt, Math.max(0, world.elapsedTime - (leap.startedAt ?? -Infinity)));
    const t = clamp(leap.elapsed / leap.duration, 0, 1);

    // Legacy mid-leap saves carry only the target ID. Freeze their endpoint once.
    leap.landing ??= clampTargetPoint({x:leap.startX,y:leap.startY}, target ?? champ, leap.maxRange);
    champ.x = leap.startX + (leap.landing.x - leap.startX) * t;
    champ.y = leap.startY + (leap.landing.y - leap.startY) * t;
    champ.facing = Math.atan2(leap.landing.y - leap.startY, leap.landing.x - leap.startX);

    if (t >= 1) {
      champ.activeLeap = null;
      champ.visualEvent = { type: 'cast', slot: 'R', phase: 'landing', time: world.elapsedTime, duration: .22 };
      if (target && target.alive && canTargetUnit(world, champ, target)) {
        const shouldExecute = target.hp < leap.threshold;
        if (shouldExecute) {
          dealDamage(world, champ, target, target.hp + 999, DAMAGE_TYPES.TRUE, {
            slot:"R", isExecute: true,
          });
        } else {
          dealDamage(world, champ, target, leap.threshold, DAMAGE_TYPES.PHYSICAL,{slot:'R'});
        }

        world.pushVfx({
          type: 'ability',
          abilityKey: 'slayther_R',
          landing: true,
          executed: shouldExecute,
          angle: champ.facing,
          x: target.x,
          y: target.y,
          radius: shouldExecute ? champ.def.abilities.R.executeImpactRadius : champ.def.abilities.R.impactRadius,
          duration: 0.6,
        });
      }
    }
  }
}

/* ==================== HELPERS ==================== */

function getCastDirection(caster, payload) {
  if (payload.x !== undefined && payload.y !== undefined) {
    const n = normalize(payload.x - caster.x, payload.y - caster.y);
    if (n.len > 1e-3) return { x: n.x, y: n.y };
  }
  return { x: Math.cos(caster.facing), y: Math.sin(caster.facing) };
}

export function clampTargetPoint(caster, payload, maxRange) {
  const tx = payload.x ?? caster.x;
  const ty = payload.y ?? caster.y;
  const d = Math.hypot(tx - caster.x, ty - caster.y);
  let rx = tx;
  let ry = ty;
  if (d > maxRange) {
    const n = normalize(tx - caster.x, ty - caster.y);
    rx = caster.x + n.x * maxRange;
    ry = caster.y + n.y * maxRange;
  }
  return constrainToPlayableLane(rx, ry, 24);
}
