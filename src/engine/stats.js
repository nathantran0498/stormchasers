import { equipmentBonuses } from './equipment.js';
/**
 * Stat computation, level scaling, penetration, and damage mitigation formulas.
 */

import { COMBAT, DAMAGE_TYPES, LEVELING } from '../data/constants.js';
import { clamp } from './math.js';

/**
 * Counts how many milestone levels (6, 11, 16) a champion has reached.
 */
export function getMilestoneTierCount(level, milestones = LEVELING.ULTIMATE_UNLOCK_LEVELS) {
  let count = 0;
  for (const m of milestones) {
    if (level >= m) count += 1;
  }
  return count;
}

/**
 * Computes Slayther's passive Armor Penetration ratio (0.15 -> 0.30).
 */
export function getSlaytherArmorPen(champion) {
  if (!champion || champion.championId !== 'slayther') return 0;
  const p = champion.def.abilities.P.params;
  return p.baseArmorPen + getMilestoneTierCount(champion.level, p.tierLevels) * p.perTierArmorPen;
}

/**
 * Computes Reeva's Toxin True DPS per stack (2 -> 8).
 */
export function getReevaToxinDpsPerStack(champion) {
  const p = champion.def.abilities.P.params;
  return p.baseTrueDpsPerStack + getMilestoneTierCount(champion.level, p.tierLevels) * p.perTierTrueDps;
}

/**
 * Computes Reeva's E Penetrating Shots main-target AD multiplier.
 */
export function getReevaPenetratingAdMultiplier(champion, currentAd) {
  const e = champion.def.abilities.E;
  const tiers = getMilestoneTierCount(champion.level, e.tierLevels);
  return e.baseAdRatio + tiers * e.tierBonusPerMilestone + (currentAd / 100) * e.per100AdBonus;
}

/**
 * Computes effective live stats for any unit (champion, minion, structure).
 */
export function computeUnitStats(unit) {
  if (unit.kind === 'champion') {
    const s = unit.def.stats;
    const bonus = equipmentBonuses(unit);
    const levelsGained = unit.level - 1;
    const growthFactor = levelsGained * (0.7195 + 0.0165 * levelsGained);

    const maxHp = Math.round(s.maxHp + bonus.hp + s.hpPerLevel * growthFactor);
    const maxMana = unit.def.resourceType==='None'?0:Math.round(s.maxMana + bonus.mp + s.manaPerLevel * growthFactor);
    const hpRegen = s.hpRegen + s.hpRegenPerLevel * growthFactor;
    const manaRegen = (s.manaRegen + s.manaRegenPerLevel * growthFactor) * (1 + bonus.manaRegenPct / 100);
    const attackDamage = s.attackDamage + bonus.ad + s.adPerLevel * growthFactor;
    const abilityPower = s.abilityPower + bonus.ap;
    const baseArmor = s.armor + bonus.ar + s.armorPerLevel * growthFactor + getMaxEffectValue(unit,'wardArmor','value');
    const magicResist = (s.magicResist + bonus.mr + s.mrPerLevel * growthFactor)
      * (1 + getMaxEffectValue(unit,'spellproof','pct')) * (1-getMaxEffectValue(unit,'polymorph','pct'));

    const asBonusRatio = (s.asGrowthPctPerLevel / 100) * growthFactor;
    const attackSpeed = clamp(
      s.attackSpeed * (1 + asBonusRatio + bonus.as / 100 + getMaxEffectValue(unit,'frenzy','pct') + getMaxEffectValue(unit,'tempoSpeed','pct')),
      COMBAT.MIN_ATTACK_SPEED,
      COMBAT.MAX_ATTACK_SPEED
    );

    const armorShredPct = getMaxEffectValue(unit, 'armorShred', 'pct');
    const armor = Math.max(0, baseArmor * (1 + (unit.def.abilities.W.armorBonus?.[unit.ranks.W-1] ?? 0)) * (1 - armorShredPct));

    const slowPct = getMaxEffectValue(unit, 'slow', 'pct');
    const msBonusPct = getMaxEffectValue(unit, 'msBonus', 'pct');
    const moveSpeed = Math.max(
      COMBAT.MIN_MOVE_SPEED,
      (s.moveSpeed + bonus.ms) * (1 + msBonusPct) * (1 - slowPct)
    );

    const frostbite = unit.effects.find((e) => e.type === 'frostbite');
    const healReduction = frostbite ? frostbite.healReduction : 0;

    return {
      maxHp,
      maxMana,
      hpRegen,
      manaRegen,
      attackDamage,
      abilityPower,
      armor,
      cooldownReduction: bonus.cdr,
      lifeSteal: bonus.lifeSteal + (unit.inventory?.includes('bloodhearth') && unit.hp < maxHp / 2 ? 6 : 0),
      critChance: Math.min(100, bonus.crit),
      baseArmor,
      magicResist,
      attackSpeed,
      attackRange: unit.championId === 'slayther' && unit.effects.some((effect) => effect.type === 'slaytherW')
        ? unit.def.abilities.W.attackRange : s.attackRange + (unit.championId==='meiko' && unit.effects.some(e=>e.type==='soulflame') ? unit.def.abilities.P.bonusRange : 0),
      moveSpeed,
      armorPen: bonus.armorPen,
      magicPen: bonus.magicPen,
      armorPenPct: getSlaytherArmorPen(unit) + bonus.armorPenPct / 100,
      magicPenPct: bonus.magicPenPct / 100,
      healReduction,
      slowPct,
    };
  }

  // Minion or Structure
  const armorShredPct = getMaxEffectValue(unit, 'armorShred', 'pct');
  const slowPct = getMaxEffectValue(unit, 'slow', 'pct');
  const frostbite = unit.effects?.find((e) => e.type === 'frostbite');

  return {
    maxHp: unit.maxHp,
    maxMana: 0,
    hpRegen: 0,
    manaRegen: 0,
    attackDamage: unit.attackDamage,
    abilityPower: 0,
    armor: Math.max(0, unit.armor * (1 - armorShredPct)),
    baseArmor: unit.armor,
    magicResist: unit.magicResist,
    attackSpeed: unit.attackSpeed,
    attackRange: unit.attackRange,
    moveSpeed: unit.moveSpeed ? Math.max(COMBAT.MIN_MOVE_SPEED, unit.moveSpeed * (1 - slowPct)) : 0,
    armorPen: 0, magicPen: 0, armorPenPct: 0, magicPenPct: 0,
    healReduction: frostbite ? frostbite.healReduction : 0,
    slowPct,
  };
}

function getMaxEffectValue(unit, type, key) {
  if (!unit.effects || unit.effects.length === 0) return 0;
  let maxVal = 0;
  for (const eff of unit.effects) {
    if (eff.type === type && eff[key] > maxVal) {
      maxVal = eff[key];
    }
  }
  return maxVal;
}

/**
 * Calculates post-mitigation damage using LoL-inspired Armor / MR formulas.
 */
export function calculateMitigatedDamage(rawDamage, damageType, defenderStats, attackerStats = null) {
  if (rawDamage <= 0) return 0;
  if (damageType === DAMAGE_TYPES.TRUE) return rawDamage;

  const magic = damageType === DAMAGE_TYPES.MAGIC;
  const current = magic ? defenderStats.magicResist : defenderStats.armor;
  const flat = (magic ? attackerStats?.magicPen : attackerStats?.armorPen) ?? 0;
  const ratio = (magic ? attackerStats?.magicPenPct : attackerStats?.armorPenPct) ?? 0;
  const effective = Math.max(0, current - (flat + current * ratio));
  return rawDamage * (100 / (100 + effective));
}
