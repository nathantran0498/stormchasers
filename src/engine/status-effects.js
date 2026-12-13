import { trackMission } from './mission-stats.js';
/**
 * Status effect management: CC (root, slow, stasis), armor shred,
 * Annalita's Frostbite + immunity, Reeva's Toxin stacks, and self-buffs.
 */

import { DAMAGE_TYPES } from '../data/constants.js';
import { getReevaToxinDpsPerStack } from './stats.js';

export const CONTROL_TYPES = new Set(['stun','stasis','slow','root','airborne','reeled','taunt','polymorph','fear']);
// Displacement and stasis keep their scripted timing.
const REDUCIBLE_CONTROL = new Set(['slow','root','stun','fear','taunt','polymorph']);
function controlDuration(unit, seconds) {
  return seconds * (unit.inventory?.includes('nullmagic') ? .75 : 1) * (unit.runes?.active.tenacity ? .95 : 1);
}

export function parriesFrom(unit,source) {
  const guard=unit.effects?.find(e=>e.type==='retorquere');
  return guard && source && source.team!==unit.team &&
    Math.cos(Math.atan2(source.y-unit.y,source.x-unit.x)-guard.angle)>=-1e-9;
}

export function parryControl(unit,source) {
  if (!parriesFrom(unit,source)) return false;
  unit.parriedControl = {x:source.x, y:source.y};
  if (Math.hypot(source.x-unit.x,source.y-unit.y)<=unit.def.stats.attackRange) unit.riposteTarget=source.id;
  return true;
}

export function hasStatus(unit, type) {
  return unit.effects?.some((e) => e.type === type) || false;
}

export function startPlateCooldown(world,unit) {
  const tier=Math.min(3,Math.floor((unit.level-1)/5));
  unit.plateReadyAt=world.elapsedTime+unit.def.abilities.P.cooldown[tier];
}

export function hasMagicShield(unit) {
  return unit.effects?.some(e=>e.type==='magicShield' && e.amount>0 && e.remaining>0) ?? false;
}

function forcedMotion(unit) {
  return Boolean(unit.templeLeap || unit.spearLink || hasStatus(unit,'reeled') || hasStatus(unit,'airborne'));
}

export function isUntargetable(unit) {
  return Boolean(unit.possession) || hasStatus(unit, 'stasis');
}

export function isImmobilized(unit) {
  return forcedMotion(unit) || hasStatus(unit, 'stasis') || hasStatus(unit, 'root') || hasStatus(unit, 'stun');
}

export function isActionLocked(unit) {
  return Boolean(unit.spiritGuard || unit.reeling) || Boolean(unit.fencingDash) || Boolean(unit.ritualMotion) || forcedMotion(unit) || hasStatus(unit, 'stasis') || hasStatus(unit, 'stun') || Boolean(unit.activeLeap) || Boolean(unit.pendingAction);
}

// A mobile cast still occupies the action slot until release.
export function actionBlocksMovement(unit) {
  const action = unit.pendingAction;
  if (action?.kind === 'ability' && unit.def.abilities[action.slot].canMoveDuringCast) {
    return forcedMotion(unit) || hasStatus(unit, 'stasis') || hasStatus(unit, 'stun') || Boolean(unit.activeLeap);
  }
  return isActionLocked(unit);
}

export function cancelPendingAction(unit) {
  unit.pendingAction = null;
  if (unit.visualEvent?.phase === 'windup') unit.visualEvent = null;
}

export function empowerBasicAttacks(champion, effect) {
  applyTimedEffect(champion, effect, champion);
  champion.attackCooldown = 0;
}

/**
 * Adds or refreshes a timed effect (slow, root, stasis, armorShred, msBonus, etc.).
 */
export function allyPower(source,unit) {
  return source!==unit && source?.team===unit.team && source?.runes?.active.benevolence ? 1.08 : 1;
}

export function applyTimedEffect(unit, effect, source) {
  if (effect.amount!=null && effect.shieldAgainst && !effect.adjusted)
    effect={...effect,amount:effect.amount*(unit.runes?.active.grace ? 1.075 : 1)*allyPower(source,unit)};
  if (!unit.effects || !unit.alive) return;
  if (unit.kind === 'structure') return; // Structures are immune to CC/debuffs

  if (effect.type!=='slow' && CONTROL_TYPES.has(effect.type) && parryControl(unit,source)) return;
  if (CONTROL_TYPES.has(effect.type) && hasStatus(unit,'ccImmune')) return;
  if (source?.runes?.active.iron && unit.kind==='champion' && unit.team!==source.team &&
      ((CONTROL_TYPES.has(effect.type) && effect.type!=='slow') || effect.tag==='kama'))
    source.runes.hardControl=true;
  if (REDUCIBLE_CONTROL.has(effect.type)) {
    effect = {...effect,remaining:controlDuration(unit,effect.remaining)};
  }
  if (['stun','stasis','airborne','reeled','taunt','polymorph','fear'].includes(effect.type)) cancelPendingAction(unit);

  if(effect.type==='fear'||effect.type==='polymorph') {unit.attackTargetId=null;unit.recallEnd=null;unit.moveTarget=null;}
  const existing = unit.effects.find(
    (e) => e.type === effect.type && e.tag === effect.tag
  );

  if (existing) {
    existing.remaining = Math.max(existing.remaining, effect.remaining);
    if (effect.pct !== undefined) {
      // Merged slows and haste display the source of the strongest modifier.
      if (source && (effect.type === 'slow' || effect.type === 'msBonus') && effect.pct >= (existing.pct ?? 0)) {
        existing.sourceId = source.id;
        if (effect.item) existing.item = effect.item;
      }
      existing.pct = Math.max(existing.pct || 0, effect.pct);
    }
    return;
  }

  unit.effects.push(source ? {...effect, sourceId:source.id} : {...effect});
  if (source && unit.kind === 'champion') {
    const enemyControl = source.team !== unit.team && CONTROL_TYPES.has(effect.type);
    const allyBuff = source.team === unit.team && source !== unit && effect.beneficial;
    if (enemyControl || allyBuff) trackMission(source, 'utility');
  }
}

/**
 * Applies or refreshes Annalita's Frostbite passive mark.
 */
export function applyFrostbite(target, source, params, { fromWZone = false } = {}) {
  if (!target.alive || target.kind === 'structure') return null;

  const immune = target.effects.find((e) => e.type === 'frostbiteImmunity');
  if (immune) return null;

  let mark = target.effects.find((e) => e.type === 'frostbite');
  if (mark) {
    if (fromWZone) {
      // Constantly refresh duration while preserving Unstable status if already reached
      if (mark.isUnstable) {
        mark.remaining = Math.max(mark.remaining, params.duration - params.unstableDelay);
      } else {
        mark.remaining = Math.max(mark.remaining, params.duration);
      }
    }
    return mark;
  }

  mark = {
    type: 'frostbite',
    tag: 'frostbite',
    sourceId: source.id,
    elapsed: 0,
    remaining: params.duration,
    unstableDelay: params.unstableDelay,
    unstableExtend: params.unstableExtend,
    immunityDuration: params.immunityDuration,
    healReduction: params.healReduction,
    isUnstable: false,
  };
  target.effects.push(mark);
  return mark;
}

/**
 * Checks whether target has Unstable Frostbite; if so, extends Unstable duration by 2.5s
 * and returns true so the calling ability is empowered.
 */
export function triggerUnstableFrostbite(target, params) {
  if (!target.effects) return false;
  const mark = target.effects.find((e) => e.type === 'frostbite');
  if (!mark || !mark.isUnstable) return false;

  mark.remaining += params.unstableExtend;
  return true;
}

export function cleanseControl(world, source, unit) {
  let removed = Boolean(unit.chainPull || unit.effects.some(e => CONTROL_TYPES.has(e.type)));
  unit.effects = unit.effects.filter(e => !CONTROL_TYPES.has(e.type));
  delete unit.chainPull;
  for (const caster of world.champions) {
    if (!caster.spearLink || caster.spearLink.targetId !== unit.id) continue;
    delete caster.spearLink;
    removed = true;
  }
  if (removed && unit.kind === 'champion' && source.team === unit.team) trackMission(source, 'utility');
  return removed;
}

/**
 * Applies Reeva's Toxin stacks (max 5, 4s duration, True DPS scaling by Reeva's level).
 */
export function applyToxinStacks(target, reeva, stacksToAdd = 1) {
  if (!target.alive || target.kind === 'structure') return null;

  const p = reeva.def.abilities.P.params;
  const dpsPerStack = getReevaToxinDpsPerStack(reeva);

  let toxin = target.effects.find((e) => e.type === 'toxin');
  if (toxin) {
    toxin.stacks = Math.min(p.maxStacks, toxin.stacks + stacksToAdd);
    toxin.remaining = p.duration;
    toxin.dpsPerStack = dpsPerStack;
    toxin.sourceId = reeva.id;
    return toxin;
  }

  toxin = {
    type: 'toxin',
    tag: 'toxin',
    sourceId: reeva.id,
    stacks: Math.min(p.maxStacks, stacksToAdd),
    remaining: p.duration,
    dpsPerStack,
    tickAccum: 0,
  };
  target.effects.push(toxin);
  return toxin;
}

export function getToxinStacks(target) {
  const toxin = target.effects?.find((e) => e.type === 'toxin');
  return toxin ? toxin.stacks : 0;
}

/**
 * Advances all status effects on a unit by `dt` seconds.
 * Handles Frostbite unstable transition + immunity, and Toxin True DPS ticks.
 */
export function updateUnitEffects(world, unit, dt, applyDamageFn) {
  if (!unit.effects || unit.effects.length === 0) return;

  const nextEffects = [];
  for (const eff of unit.effects) {
    if (eff.type === 'infernalBlaze') {
      eff.tickAccum += Math.min(eff.remaining, dt);
      while (eff.tickAccum >= 1 - 1e-9 && unit.alive) {
        eff.tickAccum -= 1;
        applyDamageFn(world,world.findUnitById(eff.sourceId),unit,eff.damage,DAMAGE_TYPES.MAGIC,
          {isDoT:true,slot:'P',label:'Infernal Blaze'});
      }
    }
    eff.remaining -= dt;
    if (eff.remaining <= 1e-9 && (eff.type === 'infernalBlaze' || eff.type === 'moltenShield')) {
      world.pushVfx({type:'inferno',style:eff.type === 'moltenShield' ? 'unravel' : 'smoke',
        x:unit.x,y:unit.y,targetId:unit.id,duration:.42});
    }

    if (eff.type === 'frostbite') {
      eff.elapsed += dt;
      if (!eff.isUnstable && eff.elapsed >= eff.unstableDelay) {
        eff.isUnstable = true;
      }
      if (eff.remaining <= 0) {
        // Apply 12s Frostbite immunity upon expiration
        nextEffects.push({
          type: 'frostbiteImmunity',
          tag: 'frostbiteImmunity', sourceId:eff.sourceId,
          remaining: eff.immunityDuration,
        });
        continue;
      }
    }

    if (eff.type === 'toxin' && unit.alive && !isUntargetable(unit)) {
      eff.tickAccum += dt;
      if (eff.tickAccum >= 0.5) {
        const ticks = Math.floor(eff.tickAccum / 0.5);
        eff.tickAccum -= ticks * 0.5;
        const dmg = eff.stacks * eff.dpsPerStack * 0.5 * ticks;
        const source = world.findUnitById(eff.sourceId);
        applyDamageFn(world, source, unit, dmg, DAMAGE_TYPES.TRUE, {
          isDoT: true,
          slot:'P', label: 'Toxin',
        });
      }
    }

    if (eff.type==='polymorph' && eff.remaining<=1e-9)
      world.pushVfx({type:'lucius',style:'restore',x:unit.x,y:unit.y,anchor:unit.id,duration:.42});
    if (eff.type==='spellproof' && eff.remaining<=1e-9) startPlateCooldown(world,unit);
    if (eff.type==='airborne' && eff.remaining<=1e-9) {
      nextEffects.push({type:'slow',tag:'stormLanding',sourceId:eff.sourceId,pct:eff.pct,remaining:controlDuration(unit,eff.slowDuration)});
      continue;
    }
    if (eff.remaining > 1e-9) {
      nextEffects.push(eff);
    }
  }

  unit.effects = nextEffects;
}
