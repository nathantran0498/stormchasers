import { computeUnitStats, getReevaPenetratingAdMultiplier } from './stats.js';

// These values drive both the simulation and player-facing descriptions.
export function getAbilityValues(champion, slot, rank = Math.max(1, champion.ranks[slot] || 0), stats = computeUnitStats(champion)) {
  const ability = champion.def.abilities[slot];
  const valueAtRank = (value) => (Array.isArray(value) ? value[rank - 1] : value) ?? 0;
  if (champion.championId === 'barnard') return {
    strike:12+6*(champion.level-1)+.1*stats.armor,
    damage:slot==='Q' ? 45+25*(rank-1)+.35*stats.abilityPower+.3*stats.armor : 0,
    perStackDamage:0,
    mark:20+10*(rank-1)+.2*stats.abilityPower+.15*stats.armor,
    armor:20+10*(rank-1)+.15*stats.armor,
    fraction:.06+.005*(rank-1)
  };
  const damage = valueAtRank(ability.baseDamage) + (ability.perLevel ?? 0) * (champion.level - 1)
    + valueAtRank(ability.adRatio) * stats.attackDamage
    + valueAtRank(ability.mrRatio) * stats.magicResist
    + valueAtRank(ability.apRatio) * stats.abilityPower + (ability.casterHealthRatio ?? 0)*stats.maxHp;
  const empoweredDamage = valueAtRank(ability.empoweredBaseDamage) + valueAtRank(ability.empoweredAdRatio) * stats.attackDamage
    + valueAtRank(ability.empoweredApRatio) * stats.abilityPower;
  const perStackDamage = valueAtRank(ability.perStackBaseDamage) + valueAtRank(ability.perStackAdRatio) * stats.attackDamage;
  const threshold = valueAtRank(ability.baseThreshold) + valueAtRank(ability.adRatio) * stats.attackDamage;
  const mainHit = ability.baseAdRatio === undefined ? valueAtRank(ability.adMultiplier) * stats.attackDamage
    : getReevaPenetratingAdMultiplier(champion, stats.attackDamage) * stats.attackDamage;
  return { heal:valueAtRank(ability.baseHeal)+valueAtRank(ability.healApRatio)*stats.abilityPower+valueAtRank(ability.healHealthRatio)*stats.maxHp,
    shield:valueAtRank(ability.baseShield)+valueAtRank(ability.shieldApRatio)*stats.abilityPower + valueAtRank(ability.healthRatio)*stats.maxHp, damage, empoweredDamage, perStackDamage, threshold, mainHit,
    secondaryHit: mainHit * (ability.secondaryDamageMultiplier ?? 0) };
}
