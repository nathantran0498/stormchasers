/**
 * Minion wave and unit definitions.
 * Pure data module.
 */

import { MINION_SIZE_RANGE_SCALE } from './constants.js';

export const MINION_WAVE_CONFIG = {
  initialDelay: 4.0,
  spawnInterval: 26.0,
  spawnStaggerSeconds: 0.45,
  meleeCount: 3,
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
    attackSpeed: 0.6,
    attackRange: 95 * MINION_SIZE_RANGE_SCALE,
    moveSpeed: 235,
    armor: 6,
    magicResist: 4,
    xpReward: 65,
    attackWindup: 0.22,
    projectileSpeed: 0,
  },
  caster: {
    id: 'caster',
    name: 'Caster Minion',
    radius: 15 * MINION_SIZE_RANGE_SCALE,
    maxHp: 300,
    hpGrowthPerMinute: 14,
    attackDamage: 24,
    adGrowthPerMinute: 2.0,
    attackSpeed: 0.5,
    attackRange: 340 * MINION_SIZE_RANGE_SCALE,
    moveSpeed: 225,
    armor: 2,
    magicResist: 6,
    xpReward: 55,
    attackWindup: 0.28,
    projectileSpeed: 740,
  },
};
