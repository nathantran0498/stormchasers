import { passiveTier } from '../data/champions/arin.js';
import { getAbilityValues } from '../engine/ability-values.js';
import { computeUnitStats, getSlaytherArmorPen, getReevaToxinDpsPerStack } from '../engine/stats.js';

export const formatDamage = (value) => String(Math.round(Math.max(0, value)));
export const formatDistance = (value) => String(Number(Math.max(0, value).toFixed(1)));
export const formatPercent = (value) => `${(Math.max(0, value) * 100).toFixed(1)}%`;

// Numeric values use the same calculations as the simulation. Descriptions
// express the current rank, with a rank-one preview for unlearned abilities.
export function describeAbility(champion, slot) {
  const ability = champion.def.abilities[slot];
  const values = getAbilityValues(champion, slot);
  const rankIndex = Math.max(0, (champion.ranks[slot] || 1) - 1);
  const damage = formatDamage;
  const percent = formatPercent;
  const descriptions = {
    butch_P: () => `Attacks reduce Armor by ${percent(ability.shred)} per stack, up to ${percent(ability.shred*ability.maxStacks)}. Each hit refreshes all stacks for ${ability.duration}s.`,
    butch_Q: () => `Deals ${damage(values.damage)} physical damage and slows enemies by ${percent(ability.slowPct)} for ${ability.slowDuration}s. The axe lodges in the first champion for ${ability.duration}s. A basic attack rips it free for ${damage(values.empoweredDamage)} bonus physical damage and refunds ${ability.refund}s of cooldown.`,
    butch_W: () => `Gain ${percent(ability.speed[rankIndex])} bonus Attack Speed for ${ability.duration}s.`,
    butch_E: () => `Deals ${damage(values.damage)} physical damage and applies on-hit effects. At full Armorbreaker stacks, deals true damage instead.`,
    butch_R: () => `Gain ${percent(ability.speed)} Move Speed and heal for ${percent(ability.drain[rankIndex])} of damage dealt for ${ability.duration}s. Lethal damage during this time delays death by ${ability.lastStand}s. Healing cannot prevent this death.`,
    meiko_P: () => `Attacks and damaging abilities build Conviction equal to ${percent(ability.fraction)} of damage before mitigation. Each hit refreshes the ${ability.convictionDuration}s duration. Champions below their threshold are executed. Soulflame grants 30 attack range and ${damage(values.damage)} bonus true damage per attack or Horizon Shear hit for 6s.`,
    meiko_Q: () => `Stabs in a line for ${damage(values.damage)} physical damage. Hitting a champion refunds 50.0% of the cooldown. Sweeps in a circle during the dash. Both forms apply on-hit effects once per target.`,
    meiko_W: () => `Reduces all incoming damage except true damage by ${percent(ability.reduction[rankIndex])} for 3s. Cannot act while guarding. Recast after 1.5s to end.`,
    meiko_E: () => `Throws a blade through enemies for ${damage(values.damage)} physical damage and slows them by ${percent(ability.slowPct)} for 1.5s. Recast within 6s of landing to dash to it.`,
    meiko_R: () => `Marks an enemy champion for ${ability.duration}s. Conviction builds twice as fast and cannot expire while marked. If the target dies during the mark, Meiko gains Soulflame for ${ability.soulDuration}s.`,
    lucius_P: () => `After a spell, the next basic attack deals ${damage(values.damage)} bonus magic damage, increased to ${damage(values.damage*(1+ability.bonus))} if the enemy is below ${percent(ability.threshold)} health and has a lower health percentage than Lucius.`,
    lucius_Q: () => `Deals ${damage(values.damage)} magic damage in a cone. Enemies facing Lucius flee for ${ability.duration}s. Others are slowed by ${percent(ability.slowPct)} for the same duration.`,
    lucius_W: () => `Turns a champion into a pig for ${ability.duration}s. They cannot attack or cast spells and lose ${percent(ability.shred)} magic resistance.`,
    lucius_E: () => `Grabs the first enemy champion, dealing ${damage(values.damage)} magic damage and rooting them for ${ability.duration}s.`,
    lucius_R: () => `For ${ability.duration}s, drains ${percent(ability.fraction[rankIndex])} of each nearby enemy champion’s maximum health as magic damage every ${ability.interval}s, healing for ${percent(ability.healFraction)} of damage dealt. Takedowns add ${ability.extension}s.`,
    freya_P: () => `Spells burn enemies for ${damage(values.damage)} magic damage per second for 4s. Further hits refresh the duration.`,
    freya_Q: () => `Deals ${damage(values.damage)} magic damage to the first enemy hit. If burning, nearby enemies within ${ability.blastRadius} units take the same damage.`,
    freya_W: () => `Deals ${damage(values.damage)} magic damage within ${ability.radius} units of the eruption. Burning enemies are slowed by ${percent(ability.slowPct)} for 1.5s.`,
    freya_E: () => `Reduces incoming magic damage by ${percent(ability.reduction[rankIndex])} for 3s.`,
    freya_R: () => `Deals ${damage(values.damage)} magic damage per second for 5s. Each strike grants Freya a stacking ${damage(values.shield)} shield for 3s if she is inside.`,
    azzann_P: () => `Champion kills and assists restore ${percent(ability.takedownHeal[passiveTier(champion.level)])} of missing health. Leaves a void stone with 67.0% maximum health on death. If it survives 6s, revive at the stone with 67.0% maximum health. Revival cooldown 150s.`,
    azzann_Q: () => `Blinks up to 275 units, dealing ${damage(values.damage)} magic damage within 215 units of arrival.`,
    azzann_W: () => `Lose ${percent(ability.drainRatio)} maximum health every ${ability.drainInterval}s. Every second, deal ${damage(values.damage)} plus ${percent(ability.healthRatio[rankIndex]+computeUnitStats(champion).abilityPower*.00005)} of each nearby enemy’s maximum health as magic damage. Turns off below 15.0% health.`,
    azzann_E: () => `Deals ${damage(values.damage)} magic damage in a frontal cone and slows enemies hit by 30.0% for 1.5s.`,
    azzann_R: () => `Controls an enemy champion for 3s. Its basic attacks deal 75.0% damage to its allies. Exit at the cursor and deal ${damage(values.damage)} plus ${percent(ability.missingRatio[rankIndex])} of its missing health as magic damage.`,
    lesley_P: () => `Bolster Shot extends attack range to ${champion.def.stats.attackRange*1.5} and deals ${30+15*(champion.level-1)} bonus physical damage, increased to ${45+20*(champion.level-1)} below 20.0% health. Champion kills refresh it.`,
    lesley_Q: () => `A seeking round deals ${damage(values.damage)} physical damage and marks the first enemy hit for 6s. The next attack on that enemy gains Bolster Shot independently of its cooldown.`,
    lesley_W: () => `Grants vision within ${ability.radius} units of the cast location for ${ability.revealDuration}s. Enemies caught in the sweep stay revealed for that duration. Invisible enemies evade detection.`,
    lesley_E: () => `Kneels and locks onto an enemy champion within ${ability.range} units. Leaving range before firing breaks the lock. The homing shot deals ${damage(values.damage)} physical damage to the first enemy unit hit.`,
    lesley_R: () => `Dash and prime Bolster Shot. Gain ${percent(ability.attackSpeed[rankIndex])} attack speed and ${percent(ability.moveSpeed[rankIndex])} movement speed for 6s. Dash again between 1.5s and 8s after the first cast.`,
    ciara_P: () => {const tier=passiveTier(champion.level)+1;return `Attacks and Fencing Dash grant Flourish for ${ability.duration}s, up to four stacks. The next attack deals ${2+2*tier} true damage at one stack, plus ${tier} for each additional stack.`;},
    ciara_Q: () => `Dashes and stabs for ${damage(values.damage)} physical damage, prioritizing champions and then low-health enemies. The stab applies on-hit effects. A champion hit refunds 50.0% of the cooldown.`,
    ciara_W: () => `Parries incoming damage from the chosen direction. Blocking hard control from a caster in melee range triggers a riposte for ${damage(values.damage)} physical damage.`,
    ciara_E: () => `The next three attacks within 6s gain ${percent(ability.asBonus[rankIndex])} attack speed and deal ${damage(values.damage)} bonus physical damage each. Fencing Dash also consumes a hit. The third hit slows for 1.5s.`,
    ciara_R: () => `An aura follows Ciara for ${ability.duration[rankIndex]}s, reducing damage she takes by ${percent(ability.inside[rankIndex])} against attackers inside and ${percent(ability.outside[rankIndex])} against attackers outside.`,
    verosa_P: () => `After casting, deflects ${percent(ability.fraction)} of incoming damage back to attackers as magic damage for ${ability.duration}s.`,
    verosa_Q: () => `Bashes an enemy for ${damage(values.damage)} magic damage and stuns for 1.5s.`,
    verosa_W: () => `Passively grants ${percent(ability.armorBonus[rankIndex])} bonus Armor. Activate to shield against ${damage(values.shield)} damage for 3.5s.`,
    verosa_E: () => `Sweeps for ${damage(values.damage)} magic damage and slows by 30.0% for 1.5s. Restores ${damage(values.heal)} Health per champion hit.`,
    verosa_R: () => `Deals ${damage(values.damage)} magic damage, taunts enemies and grants ${percent(ability.reduction[rankIndex])} damage reduction for 2s.`,
    barnard_P: () => `Every fourth basic attack deals ${damage(values.strike)} bonus magic damage.`,
    barnard_Q: () => `Deals ${damage(values.damage)} magic damage and marks the first enemy champion hit for 3s. An allied champion’s basic attack detonates the mark for ${damage(values.mark)} magic damage.`,
    barnard_W: () => `Leaps to an allied champion and grants both champions ${damage(values.armor)} Armor for 4s.`,
    barnard_E: () => `Dashes. The next basic attack within 3s deals ${percent(values.fraction)} of the target’s maximum Health as bonus magic damage and stuns for 1.5s.`,
    barnard_R: () => 'Cleanses crowd control from Barnard and allied champions within 325 units and grants them crowd control immunity for 2.5s.',
    antares_P: () => `Casting a spell grants 30.0% bonus Magic Resist for 6s. After it expires, cooldown is ${ability.cooldown[passiveTier(champion.level)]}s.`,
    antares_Q: () => `Pulls Antares and the first enemy together, dealing ${damage(values.damage)} magic damage and stunning the enemy for 1s on collision.`,
    antares_W: () => `Leaps and slams for ${damage(values.damage)} magic damage, slowing enemies by 30.0% for 1.5s.`,
    antares_E: () => `Gains a shield that absorbs ${damage(values.shield)} magic damage for 3s and blocks accompanying crowd control.`,
    antares_R: () => `Deals ${damage(values.damage)} magic damage and knocks enemies airborne for ${ability.airTime}s. On landing they are slowed by 30.0% for 1.5s.`,
    arin_P: () => `Her next attack or spell hit heals for ${15 + 5 * (champion.level - 1)} plus ${percent((3 + passiveTier(champion.level))/100)} of her missing health. Cooldown: ${ability.cooldown[passiveTier(champion.level)]}s.`,
    arin_Q: () => `Deals ${damage(values.damage)} magic damage to the chosen enemy and marks them for 3s. Her next hit detonates the mark for ${damage(values.empoweredDamage)} additional magic damage and grants ${percent(ability.speedBonus[rankIndex])} movement speed for 2s.`,
    arin_W: () => `Deals ${damage(values.damage)} magic damage, pulls the first enemy toward Arin and slows them for 1s.`,
    arin_E: () => `Projects a phantom up to ${ability.range} units. Reactivate to swap with it and deal ${damage(values.damage)} magic damage along the path.`,
    arin_R: () => `Slices through one enemy champion, dealing ${damage(values.damage)} magic damage plus ${percent(ability.missingRatio[rankIndex])} of their missing health.`,
    annalita_P: () => {
      const params = ability.params;
      return `Spells apply Frostbite for ${params.duration}s, reducing healing received by ${percent(params.healReduction)}. After ${params.unstableDelay}s the mark becomes Unstable and empowers spells. Each trigger extends it by ${params.unstableExtend}s. After expiry, the target is immune to Frostbite for ${params.immunityDuration}s.`;
    },
    annalita_Q: () => `Deals ${damage(values.damage)} magic damage in a line and slows by ${percent(ability.slowPct)} for ${ability.slowDuration}s. Enemies at the tip are rooted for ${ability.rootDuration}s, or ${ability.empoweredRootDuration}s with Unstable Frostbite.`,
    annalita_W: () => `Creates an ice pillar for ${ability.duration}s. Its solid core displaces and blocks units on both teams. Nearby enemies are slowed by ${percent(ability.slowPct)} and have Frostbite refreshed. Annalita gains ${percent(ability.allyMsBonusPct)} movement speed nearby.`,
    annalita_E: () => `Fires an icicle at one selected enemy, dealing ${damage(values.damage)} magic damage. Deals ${damage(values.empoweredDamage)} magic damage to a target with Unstable Frostbite.`,
    annalita_R: () => `Deals ${damage(values.damage)} magic damage to an enemy champion and encases them in stasis for ${ability.stasisDuration}s. They cannot move, act, or be targeted during stasis.`,
    slayther_P: () => `Grants ${percent(getSlaytherArmorPen(champion))} armor penetration.`,
    slayther_Q: () => `Sweeps the axe around Slayther, dealing ${damage(values.damage)} physical damage to nearby enemies.`,
    slayther_W: () => `Empowers the next basic attack within ${ability.buffDuration}s to deal ${damage(values.mainHit)} physical damage. Heals for ${percent(ability.championHealRatio)} of damage dealt to champions, or ${percent(ability.nonChampionHealRatio)} against other units. Grants ${formatDistance(ability.attackRange)} attack range while empowered. Resets the basic attack timer.`,
    slayther_E: () => `Reduces nearby enemies' armor by ${percent(ability.armorShredPct[rankIndex])} and slows them by ${percent(ability.slowPct)} for ${ability.duration}s.`,
    slayther_R: () => `Leaps to an enemy champion. Executes them if their current health is below ${damage(values.threshold)}. Otherwise deals ${damage(values.threshold)} physical damage.`,
    reeva_P: () => {
      const params = ability.params;
      return `Attacks and offensive spells apply Toxin for ${params.duration}s, stacking up to ${params.maxStacks} times. Each stack deals ${damage(getReevaToxinDpsPerStack(champion))} true damage per second.`;
    },
    reeva_Q: () => `Fires a poisonous round dealing ${damage(values.damage)} physical damage and applying ${ability.toxinStacks} Toxin stacks.`,
    reeva_W: () => `Creates a chemical pool for ${ability.duration}s, slowing enemies by ${percent(ability.slowPct)} and applying one Toxin stack every ${ability.toxinTickInterval}s. Roots enemies inside for ${ability.endRootDuration}s when the pool expires.`,
    reeva_E: () => `For ${ability.duration}s, basic attacks pierce the target, dealing ${damage(values.mainHit)} physical damage to the main target and ${damage(values.secondaryHit)} physical damage to enemies behind it. Pierces ${formatDistance(ability.pierceLength)} units behind the main target in a ${formatDistance(ability.pierceWidth)}-unit-wide line. Applies Toxin to every target hit.`,
    reeva_R: () => `Detonates Toxin around Reeva, dealing ${damage(values.damage)} physical damage plus ${damage(values.perStackDamage)} per existing Toxin stack on each enemy. Deals ${damage(values.damage + 5 * values.perStackDamage)} physical damage at five stacks and adds one Toxin stack.`,
  };
  return descriptions[`${champion.championId}_${slot}`]();
}
