/**
 * Minion wave and unit definitions.
 * Pure data module.
 */

import { MINION_SIZE_RANGE_SCALE } from './constants.js';

export const MINION_WAVE_CONFIG = {
  initialDelay: 40,
  spawnInterval: 30,
  spawnStaggerSeconds: 0.45,
  siegeEvery: 3,
  meleeCount: 1,
  casterCount: 3,
};

export const MINION_TYPES = {
  melee: {
    id: 'melee',
    name: 'Melee Minion',
    radius: 17 * MINION_SIZE_RANGE_SCALE,
    maxHp: 460,
    hpGrowthPerMinute: 22,
    attackDamage: 16,
    adGrowthPerMinute: 1.5,
    attackSpeed: 0.73,
    attackRange: 130,
    moveSpeed: 235,
    armor: 0,
    magicResist: 0,
    xpReward: 55,
    attackWindup: 0.22,
    projectileSpeed: 0,
  },
  siege: {
    id: 'siege',
    name: 'Siege Minion',
    radius: 31,
    maxHp: 800,
    hpGrowthPerMinute: 32,
    attackDamage: 38,
    adGrowthPerMinute: 2.5,
    attackSpeed: 0.5,
    attackRange: 315,
    moveSpeed: 210,
    armor: 12,
    magicResist: 8,
    xpReward: 90,
    attackWindup: 0.42,
    projectileSpeed: 690,
  },
  caster: {
    id: 'caster',
    name: 'Caster Minion',
    radius: 15 * MINION_SIZE_RANGE_SCALE,
    maxHp: 300,
    hpGrowthPerMinute: 14,
    attackDamage: 24,
    adGrowthPerMinute: 2.0,
    attackSpeed: 0.6,
    attackRange: 300,
    moveSpeed: 225,
    armor: 0,
    magicResist: 0,
    xpReward: 25,
    attackWindup: 0.28,
    projectileSpeed: 740,
  },
};
