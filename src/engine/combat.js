import { butchOnHit, deferDeath, ripAxe } from './butch.js';
import { RUNES, runeAmount } from '../data/runes.js';
import { damageRunes, outgoingMultiplier, runeKill, runeTakedown } from './runes.js';
import { contractDamage, luciusEvent } from './lucius.js';
import { recordIncomingDamage } from './bot-shop.js';
import { visibleTo } from '../engine/vision.js';
import { trackMission } from './mission-stats.js';
import { voidWound, leaveStone } from './azzann.js';
import { hasSeekingMark, shotRange, consumeBolster, steerSeekingRound } from './lesley.js';
import { addConviction, checkConviction, finishVerdict } from './meiko.js';
import { getAbilityValues } from './ability-values.js';
import { ciaraBasicHit, fencingHit } from './ciara.js';
import { allyPower, parriesFrom } from './status-effects.js';
import { basicHitRitual } from './barnard.js';
import { passiveTier } from '../data/champions/arin.js';
import { minionGold, removeOneItem } from './equipment.js';
/**
 * Combat system: basic attacks, damage application, healing, XP/leveling,
 * turret aggro switching, projectiles, and death/respawn.
 */

import {
  MINION_AGGRO_RANGE,
  MINION_DEATH_DURATION,
  TURRET_DESTRUCTION_DURATION,
  DAMAGE_TYPES,
  getXpForNextLevel,
  LEVELING,
  RESPAWN,
  TEAMS,
} from '../data/constants.js';
import { angleBetween, dist, normalize, projectPointOntoSegment, segmentCircleEntry } from './math.js';
import { createProjectile } from './entities.js';
import { announceTurretDestruction, recordChampionDeath } from './announcer.js';
import {
  calculateMitigatedDamage,
  computeUnitStats,
  getReevaPenetratingAdMultiplier,
} from './stats.js';
import { startPlateCooldown, applyTimedEffect, applyToxinStacks, cancelPendingAction, isActionLocked, isUntargetable } from './status-effects.js';

export function isStructureProtected(world, structure) {
  if (!structure.requiresId) return false;
  const required = world.findUnitById(structure.requiresId);
  return Boolean(required && required.alive);
}

export function canTargetUnit(world, attacker, target) {
  if (!target || !target.alive) return false;
  const team=attacker.controllerId?world.findUnitById(attacker.controllerId)?.team:attacker.team;
  if (attacker===target || team === target.team) return false;
  if (isUntargetable(target)) return false;
  if (target.kind === 'structure' && isStructureProtected(world, target)) return false;
  return true;
}

/**
 * Applies healing to a unit, respecting Grievous Wounds / Frostbite heal reduction.
 */
export function healUnit(world, unit, rawAmount, label = null, source = unit) {
  if (!unit || !unit.alive || rawAmount <= 0) return 0;
  const stats = computeUnitStats(unit);
  const effectiveHeal = rawAmount * (stats.healingBonus ?? 1) * allyPower(source,unit) * (1 - (stats.healReduction || 0));
  const missing = Math.max(0, stats.maxHp - unit.hp);
  const actual = Math.min(missing, effectiveHeal);
  unit.hp += actual;
  if (unit.kind === 'champion') trackMission(source, 'healing', actual);

  if (actual >= 3) {
    world.pushVfx({
      type: 'floatingText',
      x: unit.x + (Math.random() - 0.5) * 18,
      y: unit.y - unit.radius - 10,
      text: `+${Math.round(actual)}`,
      color: '#6eff9a',
      duration: 0.75,
    });
  }
  if (label && actual >= 1) {
    world.pushVfx({
      type: 'ring',
      x: unit.x,
      y: unit.y,
      radius: unit.radius + 14,
      color: '#6eff9a',
      duration: 0.35,
    });
  }
  return actual;
}

/**
 * Grants XP to a champion and processes multi-level ups if needed.
 */
export function grantXp(world, champion, amount) {
  if (!champion || champion.kind !== 'champion' || champion.level >= LEVELING.MAX_LEVEL) {
    return;
  }
  champion.xp += amount;
  while (champion.level < LEVELING.MAX_LEVEL && champion.xp >= champion.xpToNext) {
    champion.xp -= champion.xpToNext;
    const prevStats = computeUnitStats(champion);
    champion.level += 1;
    champion.skillPoints += 1;
    champion.xpToNext = getXpForNextLevel(champion.level);

    const nextStats = computeUnitStats(champion);
    champion.hp = Math.min(nextStats.maxHp, champion.hp + (nextStats.maxHp - prevStats.maxHp));
    champion.mana = Math.min(
      nextStats.maxMana,
      champion.mana + (nextStats.maxMana - prevStats.maxMana)
    );

    world.pushVfx({
      type: 'floatingText',
      x: champion.x,
      y: champion.y - champion.radius - 26,
      text: `LEVEL ${champion.level}!`,
      color: '#ffd966',
      duration: 1.25,
    });
    world.pushVfx({
      type: 'ring',
      x: champion.x,
      y: champion.y,
      radius: 56,
      color: '#ffd966',
      duration: 0.55,
    });
  }
}

// Stand Guard picks its strongest source separately for physical and magic hits.
const guardItems = [
  {item:'sentinel', range:375, physical:.12, magic:.05},
  {item:'oathwall', range:375, physical:.09, magic:.09},
  {item:'watchplate', range:325, physical:.05, magic:.05},
];
export function activeGuard(world, target, damageType) {
  let best = null;
  for (const ally of world.champions) {
    if (!ally.alive || ally.team !== target.team || !ally.inventory?.length) continue;
    const distance = dist(ally,target);
    for (const guard of guardItems) {
      const pct = damageType === DAMAGE_TYPES.PHYSICAL ? guard.physical : guard.magic;
      if (distance <= guard.range && pct > (best?.pct ?? 0) && ally.inventory.includes(guard.item))
        best = {sourceId:ally.id, item:guard.item, pct};
    }
  }
  return best;
}

function triggerSupportItems(world, owner, enemy, ap) {
  const items = owner.inventory;
  const beacon = items.includes('dawnbeacon');
  const carillon = items.includes('stormchoir');
  if ((beacon || items.includes('dawncenser')) && world.elapsedTime >= (owner.kindleReadyAt ?? 0)) {
    const allies = world.champions.filter(c => c.alive && c.team === owner.team && dist(owner,c) <= 350);
    const fraction = c => c.hp / computeUnitStats(c).maxHp;
    const recipient = allies.reduce((best,c) => fraction(c) < fraction(best) ? c : best, owner);
    if (beacon || fraction(recipient) < 1) {
      healUnit(world, recipient, beacon ? 65 + .15*ap : 35 + .10*ap, null, owner);
      if (beacon) {
        const amount = (55 + .10*ap)*computeUnitStats(recipient).incomingBonus*allyPower(owner,recipient);
        const shield = recipient.effects.find(e => e.type === 'kindleShield');
        if (shield) {
          if (amount >= shield.amount) shield.sourceId = owner.id;
          shield.amount = Math.max(shield.amount, amount);
          shield.remaining = 2;
        } else applyTimedEffect(recipient, {type:'kindleShield', shieldAgainst:'all', tag:'kindle', sourceId:owner.id, remaining:2, amount, adjusted:true}, owner);
      }
      owner.kindleReadyAt = world.elapsedTime + 8;
    }
  }
  if ((carillon || items.includes('galebell')) && world.elapsedTime >= (owner.crosswindReadyAt ?? 0)) {
    applyTimedEffect(enemy,{type:'slow', tag:'crosswind', item:carillon?'stormchoir':'galebell', remaining:1.5, pct:carillon ? .25 : .15}, owner);
    if (carillon) {
      for (const ally of world.champions) {
        if (ally.alive && ally.team === owner.team && dist(owner,ally) <= 350)
          applyTimedEffect(ally,{type:'msBonus', beneficial:true, tag:'crosswind', remaining:2, pct:.15}, owner);
      }
    }
    owner.crosswindReadyAt = world.elapsedTime + 8;
  }
}

function triggerDuelingEquipment(world, attacker, target, stats, critical) {
  const now = world.elapsedTime;
  const items = attacker.inventory;
  if (items.includes('redfang') && now >= (attacker.redfangReadyAt ?? 0)) {
    applyTimedEffect(attacker,{type:'redfangShield',shieldAgainst:'all',amount:stats.maxHp*.05,remaining:2},attacker);
    applyTimedEffect(attacker,{type:'msBonus',tag:'redfang',pct:.15,remaining:2},attacker);
    attacker.redfangReadyAt = now + 10;
  }
  if (critical && items.includes('twinwake') && now >= (attacker.slipstreamReadyAt ?? 0)) {
    applyTimedEffect(attacker,{type:'msBonus',tag:'slipstream',pct:.22,remaining:2},attacker);
    attacker.slipstreamReadyAt = now + 4;
  }
  if (items.includes('briarwheel') && target.hp > 0 && now >= (attacker.briarReadyAt ?? 0) &&
      (critical || target.hp < computeUnitStats(target).maxHp / 2)) {
    applyTimedEffect(target,{type:'slow',tag:'briarSnare',pct:.25,remaining:1.5},attacker);
    attacker.briarReadyAt = now + 5;
  }
  const glaive = items.includes('runewell');
  if ((glaive || items.includes('wellhilt')) && attacker.effects.some(e => e.type === 'wellPrimed')) {
    attacker.effects = attacker.effects.filter(e => e.type !== 'wellPrimed');
    attacker.mana = Math.min(stats.maxMana,attacker.mana + (glaive ? 35 : 20));
    if (glaive) healUnit(world,attacker,.03 * stats.maxHp);
    attacker.wellReadyAt = now + 6;
  }
}

function absorbShield(world, attacker, target, shield, damage) {
  const absorbed = Math.min(damage, shield.amount);
  if (target.kind === 'champion' && attacker?.kind === 'champion' && attacker.team !== target.team) {
    trackMission(world.findUnitById(shield.sourceId), 'shielding', absorbed);
  }
  return absorbed;
}

export function dealDamage(world, attacker, target, rawAmount, damageType, options = {}) {
  if (!target || !target.alive) return 0;
  if (isUntargetable(target)) return 0;
  if (target.kind === 'structure' && isStructureProtected(world, target)) return 0;

  if (parriesFrom(target,attacker)) {
    fencingHit(world,target,attacker,'block');
    target.parryBeatAt = world.elapsedTime;
    return 0;
  }
  const defenderStats = computeUnitStats(target);
  const attackerStats = attacker ? computeUnitStats(attacker) : null;

  // An on-hit spell keeps its skill damage, mission credit and mitigation rules.
  const onHit = options.basic || options.onHit;
  if (onHit && target.kind === 'minion' && attacker?.inventory?.includes('amore')) rawAmount += 5;
  if (onHit && damageType === DAMAGE_TYPES.PHYSICAL && target.kind === 'champion' &&
      attacker?.team !== target.team && defenderStats.armor >= 80) {
    if (attacker?.inventory?.includes('riftballista')) rawAmount *= 1.10;
    else if (attacker?.inventory?.includes('riftbodkin')) rawAmount *= 1.05;
  }
  if (onHit && damageType === DAMAGE_TYPES.PHYSICAL && target.kind === 'champion' &&
      attacker?.team !== target.team && attacker?.inventory?.includes('titanstring')) {
    const fraction = attacker.def.attackType === 'ranged' ? .03 : .015;
    rawAmount += defenderStats.maxHp * fraction;
  }
  if (onHit && attacker?.runes?.active.harvest && target.kind==='minion') rawAmount+=5;
  if (onHit && target.structureKind==='turret' && attacker?.runes?.siegeTarget===target.id) {
    rawAmount+=runeAmount.siege(attacker,attackerStats);
    attacker.runes.ready.siege=world.elapsedTime+RUNES.siege.cooldown;
    delete attacker.runes.siegeTarget;
    delete attacker.runes.charging;
  }
  rawAmount*=outgoingMultiplier(world.elapsedTime,attacker,target,options);
  if (attacker?.championId==='meiko' && target.kind==='champion' && target.team!==attacker.team &&
      (options.basic || ['Q','E','P'].includes(options.slot))) addConviction(world,attacker,target,rawAmount);
  let finalDamage = options.isExecute
    ? rawAmount
    : calculateMitigatedDamage(rawAmount, damageType, defenderStats, attackerStats);

  if (target.structureKind === 'turret' && !world.minions.some(m =>
    m.alive && m.team !== target.team && dist(m, target) <= target.attackRange)) {
    finalDamage *= 0.33;
  }

  if (attacker?.kind === 'champion' && target.kind === 'champion' && attacker.team !== target.team &&
      !options.isExecute && damageType !== DAMAGE_TYPES.TRUE) {
    finalDamage *= 1 - (activeGuard(world,target,damageType)?.pct ?? 0);
  }

  if (options.basic && damageType === DAMAGE_TYPES.PHYSICAL && !options.isExecute &&
      target.inventory?.includes('fortification')) finalDamage *= .88;

  if (options.basic && damageType === DAMAGE_TYPES.PHYSICAL && !options.isExecute &&
      attacker?.kind === 'champion' && attacker.team !== target.team && target.inventory?.includes('blackstone')) {
    finalDamage = Math.max(0, finalDamage * (options.critical ? .8 : 1) - 12);
  }

  if (target.spiritGuard && damageType !== DAMAGE_TYPES.TRUE && !options.isExecute)
    finalDamage *= 1-target.spiritGuard.pct;
  const duet=target.effects?.find(e=>e.type==='duet');
  if (duet && dist(target,duet)<=duet.radius) {
    const outside = attacker && dist(attacker,duet)>duet.radius;
    finalDamage *= 1 - (outside ? duet.outside : duet.inside);
    if (attacker && rawAmount > 0) fencingHit(world,target,attacker,outside ? 'outside' : 'inside');
  }
  const guard=target.effects?.find(effect=>effect.type==='vanguardGuard');
  if (guard) finalDamage*=1-guard.pct;
  if (damageType === DAMAGE_TYPES.MAGIC) {
    const mantle = target.effects?.find(e => e.type === 'moltenShield');
    if (mantle && finalDamage > 0) {
      finalDamage *= 1 - mantle.pct;
      world.pushVfx({type:'inferno',style:'scatter',x:target.x,y:target.y,targetId:target.id,
        side:attacker?.x < target.x ? -1 : 1,duration:.38});
    }
  }
  const fervor=target.effects?.find(effect=>effect.type==='fervor');
  if (fervor && !options.reflected && attacker?.alive && attacker.team!==target.team) {
    const deflected=finalDamage*fervor.pct;
    finalDamage-=deflected;
    if (deflected>0) world.pushVfx({type:'radiant',style:'deflect',x:target.x,y:target.y,sourceId:target.id,targetId:attacker.id,duration:.28});
    dealDamage(world,target,attacker,deflected,DAMAGE_TYPES.MAGIC,{reflected:true,slot:'P'});
  }
  if (damageType === DAMAGE_TYPES.MAGIC) {
    for (const shield of target.effects ?? []) {
      if (finalDamage <= 0) break;
      if (shield.shieldAgainst !== 'magic' && shield.type !== 'magicShield') continue;
      const absorbed=absorbShield(world, attacker, target, shield, finalDamage);
      finalDamage-=absorbed;
      shield.amount-=absorbed;
      if (shield.amount<=0) target.effects=target.effects.filter(e=>e!==shield);
    }
    if (target.effects?.some(e=>e.type==='spellproof')) target.runeFlashAt=world.elapsedTime;
  }
  if (!options.isExecute && target.effects) {
    for (const shield of target.effects) {
      if (finalDamage <= 0) break;
      if (shield.shieldAgainst !== 'all' && shield.type !== 'kindleShield' && shield.type !== 'amberShield') continue;
      const absorbed = absorbShield(world, attacker, target, shield, finalDamage);
      finalDamage -= absorbed;
      shield.amount -= absorbed;
      if (shield.type==='gloryShield' && absorbed>0) world.pushVfx({type:'radiant',
        style:shield.amount<=0?'break':'crack',direction:Math.cos(target.facing)<0?-1:1,targetId:target.id,x:target.x,y:target.y,
        angle:attacker ? angleBetween(target,attacker) : target.facing,duration:shield.amount<=0?.48:.32});
      if (shield.amount <= 0) target.effects = target.effects.filter(e => e !== shield);
    }
  }
  if (!options.isExecute && finalDamage > 0 && attacker?.kind === 'champion' && attacker.team !== target.team &&
      target.inventory?.includes('veilwing') && target.hp-finalDamage < defenderStats.maxHp*.35 &&
      world.elapsedTime >= (target.breakawayReadyAt ?? 0)) {
    const shield = (140 + .08 * defenderStats.maxHp)*defenderStats.incomingBonus;
    const absorbed = Math.min(shield,finalDamage);
    finalDamage -= absorbed;
    if (shield > absorbed) applyTimedEffect(target,{
      type:'breakawayShield',shieldAgainst:'all',adjusted:true,amount:shield-absorbed,remaining:3
    },target);
    applyTimedEffect(target,{type:'msBonus',tag:'breakaway',pct:.2,remaining:2},target);
    target.breakawayReadyAt = world.elapsedTime + 75;
  }
  const ripDamage = onHit && attacker?.championId==='butch' && attacker.team!==target.team
    ? butchOnHit(world,attacker,target,options.basic) : 0;
  if (finalDamage <= 0) {
    if (ripDamage) ripAxe(world,attacker,target,ripDamage);
    if (onHit) basicHitRitual(world,attacker,target);
    return 0;
  }
  if (damageType === DAMAGE_TYPES.MAGIC && attacker?.kind === 'champion' && attacker.team !== target.team &&
      target.inventory?.includes('hourglass') && world.elapsedTime >= (target.borrowedTimeReadyAt ?? 0)) {
    applyTimedEffect(target, {type:'msBonus', tag:'borrowedTime', pct:.10, remaining:2}, target);
    target.borrowedTimeReadyAt = world.elapsedTime + 10;
  }

  let kunaiMark;
  if (attacker?.championId === 'arin' && attacker.alive && !options.markProc) {
    if ((attacker.embraceReadyAt ?? 0) <= world.elapsedTime) {
      const tier = passiveTier(attacker.level);
      const heal = 15 + 5*(attacker.level-1) + (.03+.01*tier)*(attackerStats.maxHp-attacker.hp);
      if (healUnit(world,attacker,heal) > 0) {
        world.pushVfx({type:'shadowSlash',style:'embrace',unitId:attacker.id,x:attacker.x,y:attacker.y,duration:.66});
      }
      attacker.embraceReadyAt = world.elapsedTime + attacker.def.abilities.P.cooldown[tier];
    }
    kunaiMark = target.effects?.find(e => e.type === 'kunaiMark' && e.tag === attacker.id);
    if (kunaiMark) {
      target.effects = target.effects.filter(e => e !== kunaiMark);
      applyTimedEffect(attacker,{type:'msBonus',tag:'dark_kunai',remaining:2,pct:kunaiMark.speed}, attacker);
      world.pushVfx({type:'shadowSlash',style:'mark',x:target.x,y:target.y,endX:target.x,endY:target.y,duration:.32});
    }
  }
  const damageDealt = Math.min(target.hp, finalDamage);
  if (target.kind === 'champion' && !target.isPlayer && attacker && attacker.team !== target.team) {
    recordIncomingDamage(target, world.elapsedTime, damageType, damageDealt);
  }
  if (target.isPlayer && attacker && attacker.team !== target.team && attacker.kind !== 'champion') {
    target.environmentHits = (target.environmentHits ?? []).filter(h=>world.elapsedTime-h.time<=10);
    target.environmentHits.push({id:attacker.id,time:world.elapsedTime,amount:damageDealt});
  }
  if (target.kind==='champion' && attacker?.team!==target.team) trackMission(attacker,'damage',damageDealt);
  if (target.kind === 'champion' && attacker?.kind === 'champion' && attacker.team !== target.team) {
    trackMission(target, 'damageTaken', damageDealt);
    if (!options.basic) trackMission(attacker, 'abilityDamage', damageDealt);
  }
  if (target.championId === 'arin' && !target.isPlayer && attacker?.kind === 'champion' &&
      attacker.team !== target.team && dist(attacker,target) <= target.def.abilities.W.range) {
    target.approachDamage = (target.approachDamage ?? 0) + damageDealt;
  }
  if (attacker?.championId==='butch' && attacker.alive && attacker.team!==target.team) {
    const rage=attacker.effects.find(e=>e.type==='rage');
    if (rage) healUnit(world,attacker,damageDealt*rage.drain);
  }
  const healthBefore=target.hp;
  target.hp = Math.max(0, target.hp - finalDamage);
  if (target.recallEnd != null) target.recallEnd = null;
  if (target.inventory?.includes('shield')) target.shieldHealAt = world.elapsedTime + 8;
  if (attacker?.alive && attacker.inventory?.length) {
    if (onHit && damageType === DAMAGE_TYPES.PHYSICAL && attackerStats.lifeSteal > 0 &&
        attacker.team !== target.team && (target.kind === 'minion' || target.kind === 'champion')) {
      const criticalBonus = options.critical && attacker.inventory.includes('sanguinebow') ? 6 : 0;
      healUnit(world,attacker,damageDealt * (attackerStats.lifeSteal + criticalBonus) / 100);
    }
    if (damageType === DAMAGE_TYPES.PHYSICAL && attacker.inventory.includes('oak')) {
      const ratio = target.kind === 'champion' ? .04 : .02;
      healUnit(world, attacker, damageDealt * ratio * (options.basic && !options.area ? 1 : .33));
    }
    if (target.kind === 'champion') {
      if (onHit && damageDealt > 0 && attacker.team !== target.team) {
        triggerDuelingEquipment(world,attacker,target,attackerStats,options.critical);
      }
      if (attacker.team !== target.team) triggerSupportItems(world, attacker, target, attackerStats.abilityPower);
      if (attacker.inventory.includes('amore')) attacker.manaRegenUntil = world.elapsedTime + 5;
      if (onHit && attacker.inventory.includes('bow')) healUnit(world, attacker, 3);
    }
  }
  const animationActive = target.visualEvent && world.elapsedTime - target.visualEvent.time < target.visualEvent.duration;
  if (!options.isDoT && !animationActive) {
    target.visualEvent = { type: 'hit', time: world.elapsedTime, duration: 0.22 };
  }

  // Turret aggro: if a champion damages an enemy champion inside an enemy turret's range
  if (
    attacker &&
    attacker.kind === 'champion' &&
    target.kind === 'champion' &&
    attacker.team !== target.team
  ) {
    target.championDamage = (target.championDamage ?? []).filter(hit => world.elapsedTime - hit.time <= 10);
    target.championDamage.push({id: attacker.id, time: world.elapsedTime, amount: damageDealt, slot:options.slot ?? 'AA'});
    target.assistHits ??= {};
    target.assistHits[attacker.id] = world.elapsedTime;
    alertDefendingMinions(world, attacker, target);
    for (const s of world.structures) {
      if (
        s.alive &&
        s.structureKind === 'turret' &&
        s.team === target.team &&
        dist(s, attacker) <= s.attackRange && dist(s, target) <= s.attackRange
      ) {
        s.forcedTargetId = attacker.id;
      }
    }
  }

  // Floating combat text (skip tiny DoT spam by throttling or showing crisp numbers)
  const displayThreshold = options.isDoT ? 3 : 1;
  if (!options.silent && finalDamage >= displayThreshold) {
    const color =
      options.isExecute
        ? '#ff2e4c'
        : damageType === DAMAGE_TYPES.MAGIC
        ? '#73c8ff'
        : damageType === DAMAGE_TYPES.TRUE
        ? '#ffffff'
        : '#ff9654';

    world.pushVfx({
      type: 'floatingText',
      x: target.x + (Math.random() - 0.5) * 18,
      y: target.y - target.radius - 8,
      text: options.isExecute ? `EXECUTE ${Math.round(finalDamage)}` : `${Math.round(finalDamage)}${options.critical ? "!" : ""}`,
      color,
      duration: options.isDoT ? 0.45 : 0.7,
    });
  }

  const bonuses=damageRunes(world,attacker,target,attackerStats,defenderStats,options,healthBefore,healUnit);
  const adjudicator = checkConviction(world,target);
  if (target.hp <= 0 && !(target.championId==='butch' && deferDeath(world,target,adjudicator ?? attacker))) {
    handleUnitDeath(world, target, adjudicator ?? attacker);
  }

  if (onHit) basicHitRitual(world,attacker,target);
  if (bonuses) for (const hit of bonuses) {
    if (!target.alive) break;
    dealDamage(world,attacker,target,hit.amount,hit.type,{slot:hit.key,rune:true});
  }
  if (ripDamage && target.alive) ripAxe(world,attacker,target,ripDamage);
  if (kunaiMark && target.alive) dealDamage(world,attacker,target,kunaiMark.damage,'magic',{markProc:true,slot:'Q'});
  return finalDamage;
}

function awardChampionTakedown(world, champion, victim, gold, xp) {
  runeTakedown(champion);
  if (champion.championId === 'azzann' && champion.alive && champion.hp > 0) {
    const missing = computeUnitStats(champion).maxHp - champion.hp;
    const fraction = champion.def.abilities.P.takedownHeal[passiveTier(champion.level)];
    healUnit(world, champion, missing * fraction);
  }
  if (champion.alive && champion.ascension) {
    const seconds=champion.def.abilities.R.extension;
    champion.ascension.end+=seconds;
    luciusEvent(world,'extend',champion,1.05,{seconds});
  }
  champion.gold += gold;
  const earnsXp = champion.level < LEVELING.MAX_LEVEL;
  if (earnsXp) grantXp(world, champion, xp);
  if (champion.isPlayer) {
    world.pushVfx({type:'floatingText', x:victim.x, y:victim.y-72,
      text:`+${gold} G` + (earnsXp ? `  +${xp} XP` : ''), color:'#ffe18a', duration:1.35});
  }
}

export function handleUnitDeath(world, victim, killer) {
  if (!victim.alive) return;
  cancelPendingAction(victim);
  victim.alive = false;
  if (victim.kind==='champion') {
    if (victim.conviction || victim.verdict) finishVerdict(world,victim);
    delete victim.reeling;
    delete victim.thrownBlade;
    delete victim.spiritGuard;
  }
  delete victim.contractReady;
  if(victim.kind==='voidStone')return;
  const voidwalker = victim.championId === 'azzann' && leaveStone(world,victim);
  if (victim.championId==='lesley') Object.assign(victim,{markedTarget:null,tempoShot:false,dashUntil:0});
  victim.visualEvent = { type: 'death', time: world.elapsedTime, duration: victim.kind === 'minion' ? MINION_DEATH_DURATION : victim.kind === 'structure' ? TURRET_DESTRUCTION_DURATION : 2.4 };
  if (voidwalker) victim.visualEvent.voidwalker = true;
  victim.hp = 0;
  victim.attackTargetId = null;
  victim.moveTarget = null;
  victim.activeLeap = null;
  const plate=victim.effects.find(e=>e.type==='spellproof');
  if (plate) startPlateCooldown(world,victim);
  delete victim.spearLink;
  delete victim.templeLeap;
  delete victim.fencingDash;
  delete victim.riposteTarget;
  delete victim.ritualMotion;
  delete victim.fortifiedHits;
  victim.effects = [];
  if (victim.runes) {
    delete victim.runes.chain;
    delete victim.runes.primed;
    victim.runes.areas={};
    for (const key of ['charging','siegeTarget','ironEnd','hardControl','echoHits','wayHits','bloodCasts'])
      delete victim.runes[key];
  }

  if (victim.kind !== 'minion' && !voidwalker) {
    world.pushVfx({
      type: 'burst',
      style: victim.championId ?? 'physical',
      x: victim.x,
      y: victim.y,
      radius: victim.radius * 1.8,
      color: victim.team === TEAMS.BLUE ? '#5ec2ff' : '#ff6b78',
      duration: 0.55,
    });
  }

  if (victim.kind === 'champion') {
    if (killer?.team !== victim.team && (killer?.kind === 'minion' || killer?.kind === 'fountain' || killer?.structureKind === 'turret')) {
      const totals = new Map();
      let winner = null;
      // On equal totals the most recent damaging hit wins.
      for (const hit of victim.championDamage ?? []) {
        if (world.elapsedTime - hit.time > 10 + 1e-9) continue;
        const total = (totals.get(hit.id) ?? 0) + hit.amount;
        totals.set(hit.id, total);
        if (total >= (totals.get(winner) ?? 0)) winner = hit.id;
      }
      if (winner) killer = world.champions.find(c => c.id === winner && c.team !== victim.team) ?? killer;
    }
    if (victim.isPlayer) {
      const hits = (victim.championDamage ?? []).filter(hit => world.elapsedTime-hit.time <= 10+1e-9);
      const recent = [...new Set(hits.slice().reverse().map(hit=>hit.id))];
      const ids = [killer?.id,...recent.filter(id=>id!==killer?.id).slice(0,2)];
      victim.deathRecap = ids.filter(Boolean).map(id => {
        const source = world.findUnitById(id);
        const amounts = {};
        for (const hit of hits.filter(h=>h.id===id)) amounts[hit.slot] = (amounts[hit.slot] ?? 0)+hit.amount;
        if (id === killer?.id && !source?.championId) amounts[source?.kind==='fountain'?'Laser':'AA'] = (victim.environmentHits ?? [])
          .filter(h=>h.id===id && world.elapsedTime-h.time<=10).reduce((sum,h)=>sum+h.amount,0);
        return {id,name:source?.name ?? killer?.name,championId:source?.championId,amounts};
      });
      victim.environmentHits = [];
    }
    victim.championDamage = [];
    victim.deaths += 1;
    victim.respawnTimer = Math.min(
      RESPAWN.MAX_SECONDS,
      RESPAWN.BASE_SECONDS + victim.level * RESPAWN.PER_LEVEL_SECONDS
    );

    if (killer && killer.kind === 'champion' && killer.team !== victim.team) {
      if (killer.championId==='lesley') killer.bolsterReadyAt=0;
      killer.kills += 1;
      runeKill(world,killer,victim);
      const xp =
        LEVELING.CHAMPION_KILL_BASE_XP + victim.level * LEVELING.CHAMPION_KILL_PER_LEVEL_XP;
      const gold = LEVELING.CHAMPION_KILL_GOLD;
      awardChampionTakedown(world, killer, victim, gold, xp);
      const assistants = world.champions.filter(ally => ally.team === killer.team && ally.id !== killer.id &&
        world.elapsedTime - (victim.assistHits?.[ally.id] ?? -Infinity) <= 10 + 1e-9);
      const goldPool = Math.round(gold * LEVELING.CHAMPION_ASSIST_POOL_RATIO);
      const xpPool = Math.round(xp * LEVELING.CHAMPION_ASSIST_POOL_RATIO);
      for (const [index, ally] of assistants.entries()) {
        const share = pool => Math.floor(pool / assistants.length) + Number(index < pool % assistants.length);
        ally.assists = (ally.assists ?? 0) + 1;
        awardChampionTakedown(world, ally, victim, share(goldPool), share(xpPool));
      }
    }
    victim.assistHits = {};

    recordChampionDeath(world, victim, killer);
    delete victim.ascension;
    world.addFeedMessage(
      `${killer ? killer.name : 'Structure'} eliminated ${victim.name}!`,
      victim.team === TEAMS.RED ? 'good' : 'bad'
    );
    return;
  }

  if (victim.kind === 'minion') {
    for (const champ of world.champions) {
      if (champ.team === victim.team) continue;
      const lastHit = champ.id === killer?.id;
      if (!lastHit && (!champ.alive || dist(champ, victim) > LEVELING.MINION_XP_RANGE)) continue;
      const fraction = lastHit ? 1 : 0.3;
      const xp = champ.level < LEVELING.MAX_LEVEL ? victim.xpReward * fraction : 0;
      const before = Math.floor(champ.gold);
      champ.gold = Math.round((champ.gold + minionGold(victim.minionType, world.elapsedTime) * fraction) * 1000) / 1000;
      if (lastHit) {
        champ.cs += 1;
        runeKill(world,champ,victim);
        if (victim.minionType==='siege') trackMission(champ,'siege');
      }
      grantXp(world, champ, xp);
      if (champ.isPlayer) {
        world.pushVfx({ type: 'floatingText', x: victim.x, y: victim.y - 72,
          text: `+${Math.floor(champ.gold) - before} G  +${xp} XP`, color: '#ffe18a', duration: 1.35 });
      }
    }
    return;
  }

  if (victim.kind === 'structure') {
    if (victim.structureKind === 'turret' && killer?.kind === 'champion' && killer.team !== victim.team) {
      announceTurretDestruction(world, killer);
    }
    if (killer?.team!==victim.team) trackMission(killer,'structures');
    if (victim.structureKind === 'nexus') {
      world.winner = victim.team === TEAMS.RED ? TEAMS.BLUE : TEAMS.RED;
      world.phase = 'ended';
      world.addFeedMessage(`${victim.name} has been destroyed!`, 'highlight');
      return;
    }

    for (const champ of world.champions) {
      if (champ.team !== victim.team) {
        grantXp(world, champ, LEVELING.TURRET_DESTROY_XP);
      }
    }
    world.addFeedMessage(`${victim.name} destroyed!`, 'highlight');
  }
}

// Champion aggression temporarily overrides the lane minions' normal priorities.
function alertDefendingMinions(world, attacker, target) {
  if (attacker?.kind !== 'champion' || target?.kind !== 'champion' || attacker.team === target.team) return;
  for (const minion of world.minions) {
    if (!minion.alive || minion.team !== target.team || dist(minion, attacker) > MINION_AGGRO_RANGE) continue;
    minion.championAggroId = attacker.id;
    minion.attackTargetId = attacker.id;
    if (minion.pendingAction?.kind === 'attack' && minion.pendingAction.targetId !== attacker.id) {
      cancelPendingAction(minion);
    }
  }
}

/** Initiates a basic attack if cooldown is ready and target is in range. */
export function tryBasicAttack(world, attacker, target) {
  if (world.phase !== 'playing' || !attacker.alive || !canTargetUnit(world, attacker, target) ||
      !visibleTo(world,attacker.controllerId ? world.findUnitById(attacker.controllerId)?.team : attacker.team,target)) return false;
  if (isActionLocked(attacker) || attacker.effects.some(e=>e.type==='polymorph'||e.type==='fear')) return false;
  if (attacker.attackCooldown > 0) return false;

  const stats = computeUnitStats(attacker);
  const edgeRange = shotRange(world,attacker,target,stats) + (attacker.kind === 'champion' ? 0 : target.radius * 0.45);
  if (dist(attacker, target) > edgeRange) return false;

  alertDefendingMinions(world, attacker, target);

  attacker.facing = angleBetween(attacker, target);
  attacker.attackCooldown = 1 / Math.max(0.2, stats.attackSpeed);
  const windup = attacker.kind === 'champion' ? attacker.def.stats.attackWindup ?? 0 : attacker.attackWindup ?? 0;
  if (windup > 0) {
    attacker.moveTarget = null;
    attacker.pendingAction = {
      kind: 'attack', targetId: target.id, releaseAt: world.elapsedTime + windup,
    };
    attacker.visualEvent = {
      type: 'attack', phase: 'windup', time: world.elapsedTime,
      windup, duration: windup + 0.25,
    };
    if (attacker.championId === 'ciara') {
      const frenzy = attacker.effects.find(e => e.type === 'frenzy');
      const beat = frenzy ? 4 - frenzy.charges : 0;
      const variant = beat ? [0,2,3][beat-1] : (attacker.thrustIndex ?? 0);
      if (!beat) attacker.thrustIndex = (variant + 1) % 4;
      Object.assign(attacker.pendingAction, {variant,beat});
      Object.assign(attacker.visualEvent, {variant,beat});
    }
  } else {
    executeBasicAttackImpactOrLaunch(world, attacker, target, stats);
  }
  return true;
}

export function updateBasicAttackWindups(world) {
  for (const attacker of [...world.champions, ...world.minions]) {
    const action = attacker.pendingAction;
    if (action?.kind !== 'attack' || world.elapsedTime + 1e-9 < action.releaseAt) continue;
    cancelPendingAction(attacker);
    if (!attacker.alive || isActionLocked(attacker)) continue;
    const target = world.findUnitById(action.targetId);
    if (!canTargetUnit(world, attacker, target)) continue;
    const stats = computeUnitStats(attacker);
    attacker.facing = angleBetween(attacker, target);
    attacker.visualEvent = { type: 'attack', phase: 'release', time: world.elapsedTime, duration: 0.25 };
    if (attacker.championId==='lesley') {
      attacker.visualEvent.shotFacing=attacker.facing;
      const tempo=attacker.effects.find(e=>e.type==='tempoSpeed');
      attacker.visualEvent.duration=Math.min(.38/(1+(tempo?.pct ?? 0)),Math.max(.09,attacker.attackCooldown));
    }
    if (attacker.championId === 'ciara') {
      Object.assign(attacker.visualEvent, {variant:action.variant, beat:action.beat,
        duration:Math.min(.34, Math.max(.10, attacker.attackCooldown))});
    }
    if (attacker.championId === 'reeva' || attacker.kind === 'minion') attacker.visualEvent.shotFacing = attacker.facing;
    executeBasicAttackImpactOrLaunch(world, attacker, target, stats);
  }
}

function executeBasicAttackImpactOrLaunch(world, attacker, target, stats) {
  if(attacker.controllerId){
    const caster=world.findUnitById(attacker.controllerId);
    if(!caster?.alive)return;
    const critical=Math.random()*100<stats.critChance;
    const damage=.75*stats.attackDamage;
    if(attacker.def.stats.projectileSpeed>0){
      world.projectiles.push(createProjectile({kind:'basic',ownerId:caster.id,team:caster.team,targetId:target.id,
        startX:attacker.x,startY:attacker.y,x:attacker.x,y:attacker.y,speed:attacker.def.stats.projectileSpeed,
        radius:7,possessedRound:true,damage,critical,damageType:'physical',spawnedAt:world.elapsedTime}));
    }else if(dealDamage(world,caster,target,damage*(critical?1.8:1),'physical',{slot:'R',basic:true,critical})>0){
      voidWound(world,target,'vesselStrike');
    }
    return;
  }
  // Check Slayther W empowerment
  const slaytherW = attacker.effects?.find((e) => e.type === 'slaytherW');
  // Check Reeva E empowerment
  const reevaE = attacker.effects?.find((e) => e.type === 'reevaE');

  const projSpeed =
    attacker.kind === 'champion'
      ? attacker.def.stats.projectileSpeed
      : attacker.kind === 'structure'
      ? 920
      : attacker.projectileSpeed || 0;

  const critical = stats.critChance > 0 && Math.random() * 100 < stats.critChance;
  if (projSpeed > 0) {
    // The flash begins at release, after the attack windup.
    if ((attacker.kind === 'champion' && attacker.championId !== 'freya') || attacker.minionType === 'caster' || attacker.minionType === 'siege') {
      world.pushVfx({
        type: 'muzzle', minionType: attacker.minionType, team: attacker.team, championId: attacker.championId, x: attacker.x, y: attacker.y, angle: attacker.facing,
        color: attacker.championId === 'annalita' ? '#b9f4ff' : '#ffe4a1', duration: 0.16,
      });
    }
    let damage = stats.attackDamage;
    if (attacker.structureKind === 'turret' && target.kind === 'champion') {
      const shots = attacker.consecutiveShots ?? 0;
      damage *= 1 + 0.35 * Math.min(6, shots);
      attacker.consecutiveShots = Math.min(6, shots + 1);
    }
    world.projectiles.push(
      createProjectile({
        kind: 'basic',
        startX: attacker.x, startY: attacker.y,
        launchFacing: attacker.facing, minionType: attacker.minionType,
        spawnedAt: world.elapsedTime,
        team: attacker.team,
        ownerId: attacker.id,
        targetId: target.id,
        x: attacker.x,
        y: attacker.y,
        speed: projSpeed,
        radius: attacker.kind === 'structure' ? 12 : 7,
        markedShot:attacker.championId==='lesley' && hasSeekingMark(world,attacker,target),
        bolsterLevel:consumeBolster(world,attacker,target), damage, critical,
        damageType: DAMAGE_TYPES.PHYSICAL,
        color:
          attacker.kind === 'structure'
            ? attacker.team === TEAMS.BLUE
              ? '#78d4ff'
              : '#ff6978'
            : attacker.kind === 'champion'
            ? attacker.def.themeColor
            : attacker.team === TEAMS.BLUE
            ? '#8cd1ff'
            : '#ff96a1',
        reevaEActive: Boolean(reevaE),
        reevaPierceLength: reevaE ? reevaE.pierceLength : 0,
        reevaPierceWidth: reevaE ? reevaE.pierceWidth : 0,
        reevaAdMult: reevaE ? getReevaPenetratingAdMultiplier(attacker, stats.attackDamage) : 1,
        reevaSecondaryMult: reevaE ? reevaE.secondaryMult : 0.6,
      })
    );
    return;
  }

  // Melee basic attack
  let rawDmg = stats.attackDamage;
  if (slaytherW) {
    rawDmg = stats.attackDamage * slaytherW.adMultiplier;
    attacker.effects = attacker.effects.filter((e) => e !== slaytherW);
  }

  if (attacker.championId === 'ciara') {
    fencingHit(world,attacker,target,'thrust',attacker.visualEvent?.beat);
  } else if (!['butch','meiko','azzann','arin','barnard','lucius'].includes(attacker.championId)) {
    world.pushVfx({
    type: 'slash',
    style: attacker.championId ?? attacker.minionType,
    empowered: Boolean(slaytherW),
    x: attacker.x,
    y: attacker.y,
    angle: attacker.facing,
    radius: stats.attackRange * 0.85,
    color: slaytherW ? '#ffd27a' : '#ff906e',
    duration: 0.22,
  });

  const axe = attacker.championId === 'slayther';
  world.pushVfx({
    type: 'impact', style: attacker.championId ?? 'physical', empowered: Boolean(slaytherW),
    angle: attacker.facing, x: target.x, y: target.y,
    targetKind: target.kind, targetChampion: target.championId,
    radius: axe ? (slaytherW ? 69 : 55) : 36, duration: axe ? .38 : .3,
  });
  }
  const soulflame = attacker.championId==='meiko' && attacker.effects.some(e=>e.type==='soulflame');
  if (attacker.championId==='meiko') {
    world.pushVfx({type:'meiko', style:'cut',x:attacker.x,y:attacker.y,
      angle:angleBetween(attacker,target),range:Math.min(dist(attacker,target),stats.attackRange),empowered:soulflame,duration:.22});
    world.pushVfx({type:'meiko', style:'hit',x:target.x,y:target.y,
      low:target.kind==='minion',empowered:soulflame,duration:.25});
  }
  const bonusClaw=attacker.championId==='lucius' ? contractDamage(attacker,target) : 0;
  const postDamage = dealMeleeHit(world, attacker, target, rawDmg * (critical ? 1.8 : 1),
    {basic:true, critical, slot:slaytherW?'W':'AA'}, soulflame);

  if (attacker.championId==='lucius' && postDamage>0) {
    luciusEvent(world,'cut',target,.34,{side:target.x<attacker.x?-1:1,empowered:bonusClaw>0});
  }
  if (bonusClaw && target.alive && postDamage>0) dealDamage(world,attacker,target,bonusClaw,'magic',{slot:'P'});
  if (attacker.championId==='arin' && postDamage>0) {
    world.pushVfx({type:'shadowSlash',style:'claw',x:target.x,y:target.y,side:target.x<attacker.x?-1:1,
      height:target.kind==='champion'?49:27,duration:.31});
  }
  if(attacker.championId==='azzann' && postDamage>0)voidWound(world,target,'claw');
  if (slaytherW && postDamage > 0) {
    const healRatio =
      target.kind === 'champion' ? slaytherW.championHealRatio : slaytherW.nonChampionHealRatio;
    healUnit(world, attacker, postDamage * healRatio, 'Iron Discipline');
  }
}

// Snapshot Soulflame before the strike so a kill cannot empower the same sweep.
export function dealMeleeHit(world, attacker, target, raw, options, soulflame = false) {
  const blocked = options.onHit && attacker.championId === 'ciara' && parriesFrom(target,attacker);
  const dealt = dealDamage(world,attacker,target,raw,DAMAGE_TYPES.PHYSICAL,options);
  if (soulflame && target.alive && target.kind !== 'structure' && dealt > 0)
    dealDamage(world,attacker,target,getAbilityValues(attacker,'P').damage,'true',{slot:'P'});
  if (attacker.championId === 'ciara' && !blocked) ciaraBasicHit(world,attacker,target);
  return dealt;
}

export function resolveBasicAttackProjectileHit(world, proj, target) {
  const attacker = world.findUnitById(proj.ownerId);
  const turret = attacker?.structureKind === 'turret';
  const style = turret ? 'turret' : attacker?.championId ?? proj.minionType ?? attacker?.minionType ?? 'physical';
  if(proj.bolsterLevel)world.pushVfx({type:'frontier',style:'impact',marked:proj.markedShot,x:target.x,y:target.y,
    height:target.kind==='champion'?target.def.stats.radius*2:22,duration:.32});
  const contact = style === 'caster' || style === 'siege' ? proj : target;
  world.pushVfx({
    type: 'impact', style, team: proj.team, targetKind: target.kind, targetChampion: target.championId,
    x: contact.x, y: contact.y, radius: turret ? 46 : 30, duration: turret ? 0.34 : 0.3,
  });

  if (proj.reevaEActive && attacker && attacker.kind === 'champion') {
    const mainRaw = proj.damage * proj.reevaAdMult;
    dealDamage(world, attacker, target, mainRaw * (proj.critical ? 1.8 : 1), DAMAGE_TYPES.PHYSICAL, {basic:true, critical:proj.critical, area:true,slot:"E"});
    applyToxinStacks(target, attacker, 1);

    // Pierce behind target in a line
    const dir = normalize(target.x - proj.startX, target.y - proj.startY);
    const fallDir = dir.len > 0 ? dir : { x: Math.cos(attacker.facing), y: Math.sin(attacker.facing) };
    const endX = target.x + fallDir.x * proj.reevaPierceLength;
    const endY = target.y + fallDir.y * proj.reevaPierceLength;

    world.pushVfx({
      type: 'chemicalPierce',
      x1: target.x,
      y1: target.y,
      x2: endX,
      y2: endY,
      width: proj.reevaPierceWidth,
      duration: .32,
    });

    const secRaw = mainRaw * proj.reevaSecondaryMult;
    for (const enemy of world.getEnemiesOf(attacker.team)) {
      if (enemy.id === target.id || !canTargetUnit(world, attacker, enemy)) continue;
      const along = (enemy.x - target.x) * fallDir.x + (enemy.y - target.y) * fallDir.y;
      if (along <= 0 || along > proj.reevaPierceLength + enemy.radius) continue;
      const seg = projectPointOntoSegment(enemy.x, enemy.y, target.x, target.y, endX, endY);
      if (seg.dist <= proj.reevaPierceWidth * 0.5 + enemy.radius) {
        dealDamage(world, attacker, enemy, secRaw, DAMAGE_TYPES.PHYSICAL,{slot:'E'});
        applyToxinStacks(enemy, attacker, 1);
      }
    }
    return;
  }

  const level = proj.bolsterLevel;
  const bolster = !level ? 0 : target.hp < .2 * computeUnitStats(target).maxHp ? 45+20*(level-1) : 30+15*(level-1);
  const dealt=dealDamage(world, attacker, target, proj.damage * (proj.critical ? 1.8 : 1) + bolster, proj.damageType, {slot:level?"P":proj.possessedRound?"R":"AA",basic:true, critical:proj.critical});

  if(proj.possessedRound && dealt>0)voidWound(world,target,'vesselStrike');
  if (attacker && attacker.kind === 'champion' && attacker.championId === 'reeva') {
    applyToxinStacks(target, attacker, 1);
  }
}

export function updateProjectiles(world, dt, onSkillshotHitFn) {
  const next = [];
  for (const p of world.projectiles) {
    if (!p.alive) continue;
    const projectileDt = Math.min(dt, Math.max(0, world.elapsedTime - (p.spawnedAt ?? -Infinity)));

    if (p.kind === 'basic' || p.kind === 'targetedAbility') {
      const target = world.findUnitById(p.targetId);
      if (!target || !target.alive || isUntargetable(target)) {
        p.alive = false;
        continue;
      }

      if (p.startX === undefined) {
        p.startX = p.x;
        p.startY = p.y;
      }

      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const d = Math.hypot(dx, dy);
      const step = p.speed * projectileDt;

      const distance = Math.min(d, step);
      const destination = d > 1e-9
        ? { x: p.x + dx / d * distance, y: p.y + dy / d * distance }
        : { x: p.x, y: p.y };
      let victim = target;
      let contact = segmentCircleEntry(p, destination, target, target.radius + (p.radius ?? 0));
      // Lock-In steers toward its selected champion, but the nearest body on
      // each swept segment intercepts it, even on a long simulation step.
      if (p.abilityKey==='lesley_E') {
        for (const unit of world.getEnemiesOf(p.team)) {
          if (unit===target || unit.kind==='structure' || isUntargetable(unit)) continue;
          const entry = segmentCircleEntry(p,destination,unit,unit.radius+p.radius);
          if (entry!==null && (contact===null || entry<contact)) {
            contact = entry;
            victim = unit;
          }
        }
      }
      if (contact !== null) {
        p.x += (destination.x - p.x) * contact;
        p.y += (destination.y - p.y) * contact;
        p.alive = false;
        p.hitIds.add(victim.id);
        if (p.kind === 'basic') {
          resolveBasicAttackProjectileHit(world, p, target);
        } else {
          onSkillshotHitFn(world, p, victim, world.findUnitById(p.ownerId));
        }
        continue;
      }

      p.x = destination.x;
      p.y = destination.y;
      next.push(p);
      continue;
    }

    if (p.kind === 'skillshot' || p.kind === 'frostWave') {
      if (p.abilityKey==='lesley_Q') steerSeekingRound(world,p,projectileDt);
      // Snap the last fractional step so roundoff cannot extend a wave by a frame.
      const remaining = p.maxRange - p.traveled;
      const step = p.speed * projectileDt + 1e-9 >= remaining ? remaining : p.speed * projectileDt;
      const previous = { x: p.x, y: p.y };
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.traveled += step;

      const owner = world.findUnitById(p.ownerId);
      const contacts = [];
      for (const enemy of world.getEnemiesOf(p.team)) {
        if (p.abilityKey==='butch_Q' && enemy.kind==='structure') continue;
        if ((p.abilityKey==='barnard_Q'||p.abilityKey==='lucius_E') && enemy.kind!=='champion') continue;
        if (p.hitIds.has(enemy.id) || !canTargetUnit(world, { team: p.team }, enemy)) continue;
        let contact;
        if (p.kind === 'frostWave') {
          const dx = enemy.x - p.startX;
          const dy = enemy.y - p.startY;
          const along = dx * p.vx + dy * p.vy;
          const across = Math.abs(dx * p.vy - dy * p.vx);
          if (along + enemy.radius < p.traveled - step || along - enemy.radius > p.traveled
            || across > p.radius + enemy.radius) continue;
          contact = step > 0 ? Math.max(0, (along - enemy.radius - (p.traveled - step)) / step) : 0;
        } else {
          contact = segmentCircleEntry(previous, p, enemy, p.radius + enemy.radius);
          if (contact === null) continue;
        }
        contacts.push({ enemy, time: contact });
      }
      contacts.sort((a, b) => a.time - b.time);
      for (const { enemy, time } of contacts) {
        if (!canTargetUnit(world, { team: p.team }, enemy)) continue;
        p.hitIds.add(enemy.id);
        if (p.abilityKey==='butch_Q' && enemy.kind==='champion') p.pierce=false;
        if (!p.pierce) {
          p.x = previous.x + (p.x - previous.x) * time;
          p.y = previous.y + (p.y - previous.y) * time;
          p.alive = false;
        }
        onSkillshotHitFn(world, p, enemy, owner);
        if (!p.pierce) break;
      }

      if (p.alive && p.traveled < p.maxRange) {
        next.push(p);
      }
    }
  }
  world.projectiles = next;
}

export function usePotion(world, index, p = world?.player) {
  if (world?.phase !== 'playing' || !p?.alive) return false;
  index ??= p.inventory.indexOf('potion');
  if (p.spiritGuard || p.inventory[index] !== 'potion' || p.potionUntil > world.elapsedTime) return false;
  removeOneItem(p, index);
  healUnit(world, p, 150);
  p.potionUntil = world.elapsedTime + 10;
  return true;
}

export function updateEquipmentRecovery(world, champion, stats, dt) {
  const now = world.elapsedTime;
  const activeTime = until => Math.max(0, Math.min(dt, (until ?? 0) - (now - dt)));
  if (champion.potionUntil > now - dt) healUnit(world, champion, 15 * activeTime(champion.potionUntil));
  if (champion.manaRegenUntil > now - dt) {
    champion.mana = Math.min(stats.maxMana, champion.mana + activeTime(champion.manaRegenUntil));
  }
  if (champion.inventory.includes('shield') && now >= champion.shieldHealAt) {
    healUnit(world, champion, 5);
    champion.shieldHealAt = now + 5;
  }
}
