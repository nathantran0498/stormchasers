/**
 * Champion definition: Slayther (Melee Juggernaut / Executioner).
 * Pure data-driven stats, scaling, and ability specifications.
 */

import { DAMAGE_TYPES, TARGET_TYPES, CHAMPION_RANGE_SCALES, CHAMPION_ATTACK_RANGES } from '../constants.js';

const RANGE_SCALE = CHAMPION_RANGE_SCALES.slayther;

export const SLAYTHER = {
  id: 'slayther',
  name: 'Slayther',
  title: 'The Warmonger',
  role: 'Fighter',
  difficulty: 'Low',
  attackType: 'melee',
  resourceType: 'Mana',
  themeColor: '#ff6b4a',
  accentColor: '#ffb399',
  summary:
    'A relentless frontline bruiser with built-in armor penetration, sustained axe cleaves, armor-shredding warcries, and a devastating execution leap.',

  stats: {
    radius: 25,
    maxHp: 645,
    hpPerLevel: 102,
    hpRegen: 1.6,
    hpRegenPerLevel: 0.16,
    maxMana: 330,
    manaPerLevel: 38,
    manaRegen: 1.4,
    manaRegenPerLevel: 0.14,
    attackDamage: 68,
    adPerLevel: 5.6,
    abilityPower: 0,
    armor: 36,
    armorPerLevel: 4.5,
    magicResist: 32,
    mrPerLevel: 1.8,
    attackSpeed: 0.68,
    asGrowthPctPerLevel: 3.0,
    attackRange: CHAMPION_ATTACK_RANGES.slayther,
    moveSpeed: 280,
    attackWindup: 0.28,
    projectileSpeed: 0,
  },

  abilities: {
    P: {
      slot: 'P',
      id: 'forged_blade',
      name: 'Forged Blade',
      shortDesc: 'Grants 15% (+5% at Lv 6, 11, 16) Armor Penetration.',
      description:
        'Slayther gains 15% (+5% at each of Lv 6, 11, and 16) Armor Penetration.',
      params: {
        baseArmorPen: 0.15,
        perTierArmorPen: 0.05,
        tierLevels: [6, 11, 16],
      },
    },

    Q: {
      slot: 'Q',
      castTime: 0.75,
      canMoveDuringCast: true,
      id: 'blade_whirlwind',
      name: 'Blade Whirlwind',
      targetType: TARGET_TYPES.SELF,
      maxRank: 5,
      radius: 275,
      cooldown: [8, 7.5, 7.0, 6.5, 6.0],
      cost: [45, 50, 55, 60, 65],
      damageType: DAMAGE_TYPES.PHYSICAL,
      baseDamage: [40, 70, 100, 130, 160],
      adRatio: [0.95, 0.975, 1.0, 1.025, 1.05],
      description:
        'Swings his axe to deal 40 (+30 per rank) + 95% (+2.5% per rank) AD Physical Damage to all enemies in a circle around him.',
    },

    W: {
      slot: 'W',
      castTime: 0.1,
      id: 'iron_discipline',
      name: 'Iron Discipline',
      targetType: TARGET_TYPES.SELF,
      maxRank: 5,
      buffDuration: 5.0,
      attackRange: 170,
      cooldown: [12, 11, 10, 9, 8],
      cost: [55, 60, 65, 70, 75],
      damageType: DAMAGE_TYPES.PHYSICAL,
      adMultiplier: [1.15, 1.2, 1.25, 1.3, 1.35],
      championHealRatio: 0.4,
      nonChampionHealRatio: 0.1,
      description:
        'Next basic attack deals 115% (+5% per rank) AD Physical Damage and heals Slayther for 40% of post-mitigation damage dealt to champions (10% vs non-champions).',
    },

    E: {
      slot: 'E',
      castTime: 0.27,
      canMoveDuringCast: true,
      id: 'vicious_warcry',
      name: 'Vicious Warcry',
      targetType: TARGET_TYPES.SELF,
      maxRank: 5,
      radius: 300,
      cooldown: [14, 13.5, 13.0, 12.5, 12.0],
      cost: [70, 75, 80, 85, 90],
      armorShredPct: [0.1, 0.15, 0.2, 0.25, 0.3],
      slowPct: 0.35,
      duration: 2.0,
      description:
        "Shouts fiercely, reducing nearby enemies' Armor by 10% (+5% per rank) and slowing them for 2s.",
    },

    R: {
      slot: 'R',
      castTime: 0.5,
      id: 'butchering_leap',
      name: 'Butchering Leap',
      targetType: TARGET_TYPES.UNIT_ENEMY_CHAMPION,
      maxRank: 3,
      range: 225,
      cooldown: [90, 75, 60],
      cost: [100, 100, 100],
      damageType: DAMAGE_TYPES.PHYSICAL,
      baseThreshold: [150, 300, 450],
      adRatio: 0.75,
      leapDuration: 0.28,
      impactRadius: 90 * RANGE_SCALE,
      executeImpactRadius: 125 * RANGE_SCALE,
      burstRadius: 58 * RANGE_SCALE,
      executeBurstRadius: 90 * RANGE_SCALE,
      description:
        'Leaps to an enemy champion and attempts to decapitate them, instantly executing if below 150 (+150 per rank) + 75% AD Health, or dealing Physical Damage otherwise.',
    },
  },
};
