/**
 * Champion definition: Reeva (Toxic Marksman).
 * Pure data-driven stats, scaling, and ability specifications.
 */

import { DAMAGE_TYPES, TARGET_TYPES, CHAMPION_RANGE_SCALES, CHAMPION_ATTACK_RANGES } from '../constants.js';

const RANGE_SCALE = CHAMPION_RANGE_SCALES.reeva;

export const REEVA = {
  id: 'reeva',
  name: 'Reeva',
  title: 'The Ingenious Chemist',
  role: 'Marksman',
  difficulty: 'Medium',
  attackType: 'ranged',
  resourceType: 'Mana',
  themeColor: '#66e36b',
  accentColor: '#c3ffc6',
  summary:
    'A venomous marksman whose attacks and chemical abilities stack True Damage Toxin, culminating in piercing volleys and a toxic detonation.',

  stats: {
    radius: 22,
    maxHp: 550,
    hpPerLevel: 86,
    hpRegen: 1.15,
    hpRegenPerLevel: 0.12,
    maxMana: 345,
    manaPerLevel: 40,
    manaRegen: 1.5,
    manaRegenPerLevel: 0.15,
    attackDamage: 62,
    adPerLevel: 5.3,
    abilityPower: 0,
    apPerLevel: 0,
    armor: 26,
    armorPerLevel: 3.6,
    magicResist: 30,
    mrPerLevel: 1.3,
    attackSpeed: 0.72,
    asGrowthPctPerLevel: 4.2,
    attackRange: CHAMPION_ATTACK_RANGES.reeva,
    moveSpeed: 290,
    attackWindup: 0.24,
    projectileSpeed: 1180,
  },

  abilities: {
    P: {
      slot: 'P',
      id: 'toxin_shots',
      name: 'Toxin Shots',
      shortDesc: 'Attacks and offensive spells stack Toxin (up to 5x) dealing True DPS.',
      description:
        'Attacks and offensive spells apply Toxin on enemies. Each stack deals 2 (+2 at Lv 6, 11, 16) True Damage per second over 4s, stacking up to 5 times.',
      params: {
        baseTrueDpsPerStack: 2,
        perTierTrueDps: 2,
        tierLevels: [6, 11, 16],
        duration: 4.0,
        maxStacks: 5,
      },
    },

    Q: {
      slot: 'Q',
      castTime: 0.28,
      id: 'poisonous_round',
      name: 'Poisonous Round',
      targetType: TARGET_TYPES.UNIT_ENEMY,
      maxRank: 5,
      range: 350 * RANGE_SCALE,
      projectileSpeed: 1380,
      cooldown: [9, 8.5, 8.0, 7.5, 7.0],
      cost: [55, 60, 65, 70, 75],
      damageType: DAMAGE_TYPES.PHYSICAL,
      baseDamage: [65, 100, 135, 170, 205],
      adRatio: 0.7,
      toxinStacks: 2,
      description:
        'Shoots a poisonous bullet at a target, dealing 65 (+35 per rank) + 70% AD Physical Damage and applying 2 stacks of Toxin.',
    },

    W: {
      slot: 'W',
      castTime: 0.28,
      id: 'chemical_strand',
      name: 'Chemical Strand',
      targetType: TARGET_TYPES.POINT,
      maxRank: 5,
      range: 375 * RANGE_SCALE,
      radius: 190 * RANGE_SCALE,
      duration: 4.0,
      cooldown: [16, 15, 14, 13, 12],
      cost: [90, 90, 90, 90, 90],
      slowPct: 0.3,
      toxinTickInterval: 1.0,
      endRootDuration: 1.0,
      description:
        'Spills a chemical pool at the target location for 4s. Enemies inside are slowed and gain a Toxin stack each second. When the pool dissipates, it roots enemies inside for 1s.',
    },

    E: {
      slot: 'E',
      castTime: 0.16,
      id: 'penetrating_shots',
      name: 'Penetrating Shots',
      targetType: TARGET_TYPES.SELF,
      maxRank: 5,
      duration: 6.0,
      cooldown: [10, 9, 8, 7, 6],
      cost: [65, 75, 85, 95, 105],
      baseAdRatio: 1.1,
      tierBonusPerMilestone: 0.025,
      tierLevels: [6, 11, 16],
      per100AdBonus: 0.01,
      secondaryDamageMultiplier: 0.6,
      pierceLength: 150 * RANGE_SCALE,
      pierceWidth: 70 * RANGE_SCALE,
      description:
        'For 6s, basic attacks pierce through the target, dealing [110% + 2.5% per Lv 6/11/16 + 1% per 100 AD] AD Physical Damage to the main target and 60% to enemies behind, applying Toxin to all.',
    },

    R: {
      slot: 'R',
      castTime: 0.4,
      id: 'obnoxious_cloud',
      name: 'Obnoxious Cloud',
      targetType: TARGET_TYPES.SELF,
      maxRank: 3,
      radius: 400 * RANGE_SCALE,
      cooldown: [105, 75, 45],
      cost: [130, 130, 130],
      damageType: DAMAGE_TYPES.PHYSICAL,
      baseDamage: [75, 150, 225],
      adRatio: 0.65,
      perStackBaseDamage: [25, 50, 75],
      perStackAdRatio: 0.125,
      description:
        'Triggers a toxic blast around Reeva dealing 75 (+75 per rank) + 65% AD Physical Damage, plus 25 (+25 per rank) + 12.5% AD per stack of Toxin on each enemy.',
    },
  },
};
