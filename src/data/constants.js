/**
 * Global gameplay balance and simulation constants.
 * Pure data module with zero DOM/rendering dependencies.
 */

export const TEAMS = {
  BLUE: 'blue',
  RED: 'red',
};

// Minion center-to-center acquisition, protection and disengage range.
export const MINION_AGGRO_RANGE = 325;
export const LANE_COMBAT_RANGE = 380;
export const TURRET_BASE_DAMAGE = 185;
export const TURRET_ATTACK_SPEED = 0.833;
export const TURRET_LOCK_SECONDS = 0.75;
export const FOUNTAIN_LASER = Object.freeze({lockSeconds:0.5, dps:1000});

export function turretDamageAtLevel(level) {
  return TURRET_BASE_DAMAGE + (315 - TURRET_BASE_DAMAGE) * (Math.max(1, Math.min(18, level)) - 1) / 17;
}

export const TURRET_ATTACK_RANGE = 400;
export const MINION_SIZE_RANGE_SCALE = 1.4;
export const MINION_DEATH_DURATION = 1.2;
export const TURRET_DESTRUCTION_DURATION = 1.5;
export const CHAMPION_ATTACK_RANGES = Object.freeze({ annalita: 300, slayther: 155, reeva: 325 });
export const CHAMPION_RANGE_SCALES = Object.freeze({
  annalita: CHAMPION_ATTACK_RANGES.annalita / 325,
  slayther: CHAMPION_ATTACK_RANGES.slayther / 155,
  reeva: CHAMPION_ATTACK_RANGES.reeva / 350,
});

export const DAMAGE_TYPES = {
  PHYSICAL: 'physical',
  MAGIC: 'magic',
  TRUE: 'true',
};

export const TARGET_TYPES = {
  SELF: 'self',
  POINT: 'point',
  DIRECTION: 'direction',
  UNIT_ALLY_CHAMPION: 'unit_ally_champion',
  UNIT_ENEMY: 'unit_enemy',
  UNIT_ENEMY_CHAMPION: 'unit_enemy_champion',
};

export const LEVELING = {
  MAX_LEVEL: 18,
  PASSIVE_XP_PER_SEC: 7,
  MINION_XP_RANGE: 500,
  BASE_XP_TO_LEVEL: 280,
  XP_STEP_PER_LEVEL: 100,
  CHAMPION_KILL_GOLD: 300,
  CHAMPION_ASSIST_POOL_RATIO: 0.5,
  CHAMPION_KILL_BASE_XP: 220,
  CHAMPION_KILL_PER_LEVEL_XP: 35,
  TURRET_DESTROY_XP: 200,
  ULTIMATE_UNLOCK_LEVELS: [6, 11, 16],
};

export const RESPAWN = {
  BASE_SECONDS: 6,
  PER_LEVEL_SECONDS: 1.0,
  MAX_SECONDS: 24,
  FOUNTAIN_TICK_SECONDS: 0.5,
  FOUNTAIN_RESTORE_FRACTION: 0.075,
  FOUNTAIN_RADIUS: 220,
};

export const COMBAT = {
  BASE_ATTACK_WINDUP_RATIO: 0.28,
  MIN_ATTACK_SPEED: 0.35,
  MAX_ATTACK_SPEED: 2.5,
  MIN_MOVE_SPEED: 110,
  GRIEVOUS_DEFAULT_REDUCTION: 0.4,
};

/**
 * Returns total XP needed to advance from `level` to `level + 1`.
 * @param {number} level
 * @returns {number}
 */
export function getXpForNextLevel(level) {
  if (level >= LEVELING.MAX_LEVEL) return Infinity;
  return LEVELING.BASE_XP_TO_LEVEL + (level - 1) * LEVELING.XP_STEP_PER_LEVEL;
}

/**
 * Returns maximum allowed rank for an ability slot at a given champion level.
 * @param {'Q'|'W'|'E'|'R'} slot
 * @param {number} level
 * @returns {number}
 */
export function getMaxRankAtLevel(slot, level) {
  if (slot === 'R') {
    let unlocked = 0;
    for (const req of LEVELING.ULTIMATE_UNLOCK_LEVELS) {
      if (level >= req) unlocked += 1;
    }
    return unlocked;
  }
  return Math.min(5, Math.ceil(level / 2));
}
