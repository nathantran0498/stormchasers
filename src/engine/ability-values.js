import { computeUnitStats, getReevaPenetratingAdMultiplier } from './stats.js';

// These values drive both the simulation and player-facing descriptions.
export function getAbilityValues(champion, slot, rank = Math.max(1, champion.ranks[slot] || 0), stats = computeUnitStats(champion)) {
  const ability = champion.def.abilities[slot];
  const valueAtRank = (value) => (Array.isArray(value) ? value[rank - 1] : value) ?? 0;
  const damage = valueAtRank(ability.baseDamage)
    + valueAtRank(ability.adRatio) * stats.attackDamage
    + valueAtRank(ability.mrRatio) * stats.magicResist
    + valueAtRank(ability.apRatio) * stats.abilityPower;
  const empoweredDamage = valueAtRank(ability.empoweredBaseDamage) + valueAtRank(ability.empoweredApRatio) * stats.abilityPower;
  const perStackDamage = valueAtRank(ability.perStackBaseDamage) + valueAtRank(ability.perStackAdRatio) * stats.attackDamage;
  const threshold = valueAtRank(ability.baseThreshold) + valueAtRank(ability.adRatio) * stats.attackDamage;
  const mainHit = ability.baseAdRatio === undefined ? valueAtRank(ability.adMultiplier) * stats.attackDamage
    : getReevaPenetratingAdMultiplier(champion, stats.attackDamage) * stats.attackDamage;
  return { shield:valueAtRank(ability.baseShield) + valueAtRank(ability.healthRatio)*stats.maxHp, damage, empoweredDamage, perStackDamage, threshold, mainHit,
    secondaryHit: mainHit * (ability.secondaryDamageMultiplier ?? 0) };
}
