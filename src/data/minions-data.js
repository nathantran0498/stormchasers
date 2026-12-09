/**
 * Minion wave and unit definitions.
 * Pure data module.
 */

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
    radius: 17,
    maxHp: 460,
    hpGrowthPerMinute: 22,
    attackDamage: 16,
    adGrowthPerMinute: 1.5,
    attackSpeed: 0.9,
    attackRange: 95,
    moveSpeed: 315,
    armor: 6,
    magicResist: 4,
    xpReward: 65,
    projectileSpeed: 0,
  },
  caster: {
    id: 'caster',
    name: 'Caster Minion',
    radius: 15,
    maxHp: 300,
    hpGrowthPerMinute: 14,
    attackDamage: 24,
    adGrowthPerMinute: 2.0,
    attackSpeed: 0.78,
    attackRange: 340,
    moveSpeed: 315,
    armor: 2,
    magicResist: 6,
    xpReward: 55,
    projectileSpeed: 740,
  },
};
