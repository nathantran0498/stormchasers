/**
 * Champion definition: Annalita (Control Frost Mage).
 * Pure data-driven stats, scaling, and ability specifications.
 */

import { DAMAGE_TYPES, TARGET_TYPES, CHAMPION_RANGE_SCALES, CHAMPION_ATTACK_RANGES } from '../constants.js';

const RANGE_SCALE = CHAMPION_RANGE_SCALES.annalita;

export const ANNALITA = {
  id: 'annalita',
  name: 'Annalita',
  title: 'The Frost Matriarch',
  role: 'Frost Mage',
  difficulty: 'Medium',
  attackType: 'ranged',
  resourceType: 'Mana',
  themeColor: '#56d8ff',
  accentColor: '#b7f0ff',
  summary:
    'A precision control mage who marks foes with Frostbite, waiting for the mark to turn unstable to empower her spells with longer roots and heavy burst.',

  stats: {
    radius: 23,
    maxHp: 560,
    hpPerLevel: 88,
    hpRegen: 1.2,
    hpRegenPerLevel: 0.12,
    maxMana: 420,
    manaPerLevel: 46,
    manaRegen: 1.8,
    manaRegenPerLevel: 0.18,
    attackDamage: 52,
    adPerLevel: 3.0,
    abilityPower: 30,
    apPerLevel: 9.0,
    armor: 24,
    armorPerLevel: 3.8,
    magicResist: 30,
    mrPerLevel: 1.4,
    attackSpeed: 0.65,
    asGrowthPctPerLevel: 2.5,
    attackRange: CHAMPION_ATTACK_RANGES.annalita,
    moveSpeed: 285,
    attackWindup: 0.4,
    projectileSpeed: 550,
  },

  abilities: {
    P: {
      slot: 'P',
      id: 'frostbite',
      name: 'Frostbite',
      shortDesc: 'Marks enemies, reducing healing and becoming Unstable after 2s.',
      description:
        "Annalita's spells mark her enemy with Frostbite, reducing incoming healing by 40% for 4 seconds. After 2 seconds the Mark becomes Unstable. Dealing ability damage to an Unstable Mark empowers the ability and extends the Unstable duration by another 2.5 seconds. Once the effect expires, the enemy cannot be marked again for 12 seconds.",
      params: {
        duration: 4.0,
        unstableDelay: 2.0,
        unstableExtend: 2.5,
        healReduction: 0.4,
        immunityDuration: 12.0,
      },
    },

    Q: {
      slot: 'Q',
      castTime: 0.4,
      id: 'chilling_spike',
      name: 'Chilling Spike',
      targetType: TARGET_TYPES.DIRECTION,
      maxRank: 5,
      range: 450 * RANGE_SCALE,
      width: 90 * RANGE_SCALE,
      travelDuration: 1.0,
      tipStartRatio: 0.72,
      cooldown: [7, 6.5, 6.0, 5.5, 5.0],
      cost: [40, 50, 60, 70, 80],
      damageType: DAMAGE_TYPES.MAGIC,
      baseDamage: [70, 105, 140, 175, 210],
      apRatio: 0.575,
      adRatio: 0,
      slowPct: 0.3,
      slowDuration: 1.0,
      rootDuration: 1.0,
      empoweredRootDuration: 2.0,
      description:
        'Summons icy spikes from below in a line, dealing 70 (+35 per rank) + 57.5% AP Magic Damage and slowing for 1s. Enemies at the end of the path are rooted for 1s (2s if under Unstable Frostbite).',
    },

    W: {
      slot: 'W',
      castTime: 0.4,
      id: 'pillar_of_ice',
      name: 'Pillar of Ice',
      targetType: TARGET_TYPES.POINT,
      maxRank: 5,
      range: 400 * RANGE_SCALE,
      radius: 170 * RANGE_SCALE,
      coreRadius: 32 * RANGE_SCALE,
      duration: 4.0,
      cooldown: [16, 15, 14, 13, 12],
      cost: [70, 80, 90, 100, 110],
      slowPct: 0.35,
      allyMsBonusPct: 0.28,
      auraRadius: 170 * RANGE_SCALE,
      description:
        'Places a pillar of ice at the target location for 4s. Enemies around the pillar are slowed and constantly refresh Frostbite. Annalita gains bonus Movement Speed near it.',
    },

    E: {
      slot: 'E',
      castTime: 0.52,
      id: 'icicle_shard',
      name: 'Icicle Shard',
      targetType: TARGET_TYPES.UNIT_ENEMY,
      maxRank: 5,
      range: 400 * RANGE_SCALE,
      speed: 1280,
      projectileRadius: 38 * RANGE_SCALE,
      cooldown: [7, 6.5, 6.0, 5.5, 5.0],
      cost: [65, 75, 85, 95, 105],
      damageType: DAMAGE_TYPES.MAGIC,
      baseDamage: [70, 105, 140, 175, 210],
      apRatio: 0.6,
      empoweredBaseDamage: [100, 150, 200, 250, 300],
      empoweredApRatio: 0.85,
      description:
        'Projects an icicle shard in a line, dealing 70 (+35 per rank) + 60% AP Magic Damage. Deals 100 (+50 per rank) + 85% AP Magic Damage against Unstable Frostbite.',
    },

    R: {
      slot: 'R',
      castTime: 0.48,
      id: 'crystallize',
      name: 'Crystallize',
      targetType: TARGET_TYPES.UNIT_ENEMY_CHAMPION,
      maxRank: 3,
      range: 400 * RANGE_SCALE,
      cooldown: [90, 75, 60],
      cost: [140, 140, 140],
      damageType: DAMAGE_TYPES.MAGIC,
      baseDamage: [150, 300, 450],
      apRatio: 0.75,
      stasisDuration: 2.0,
      description:
        'Crystallizes an enemy champion, dealing 150 (+150 per rank) + 75% AP Magic Damage and rendering them immobilized and untargetable for 2s.',
    },
  },
};
