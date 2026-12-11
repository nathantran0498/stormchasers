/**
 * Single-lane diagonal map configuration (Bottom-Left Blue to Top-Right Red).
 * World coordinates use Canvas convention: (0, 0) top-left, (WORLD_SIZE, WORLD_SIZE) bottom-right.
 */

import { TEAMS, TURRET_ATTACK_RANGE, TURRET_BASE_DAMAGE, TURRET_ATTACK_SPEED } from './constants.js';

export const ORIGINAL_WORLD_SIZE = 2800;
export const ORIGINAL_LANE_LENGTH = Math.hypot(2240, 2240);
export const LANE_LENGTH = ORIGINAL_LANE_LENGTH + 1200;
export const LANE_LENGTH_SCALE = LANE_LENGTH / ORIGINAL_LANE_LENGTH;
export const LANE_WIDTH_SCALE = 1.5;
export const WORLD_SIZE = ORIGINAL_WORLD_SIZE + 1200 / Math.SQRT2;
export const LANE_HALF_WIDTH = 240 * LANE_WIDTH_SCALE;
export const BASE_PLAZA_RADIUS = 350 * LANE_WIDTH_SCALE;
export const MAP_REVISION = 2;

const BLUE_LANE_START = { x: 280, y: WORLD_SIZE - 280 };
const RED_LANE_END = { x: WORLD_SIZE - 280, y: 280 };

/**
 * Linear interpolation along the diagonal lane from Blue Nexus (t=0) to Red Nexus (t=1).
 * @param {number} t
 * @returns {{x: number, y: number}}
 */
export function lanePoint(t) {
  return {
    x: BLUE_LANE_START.x + (RED_LANE_END.x - BLUE_LANE_START.x) * t,
    y: BLUE_LANE_START.y + (RED_LANE_END.y - BLUE_LANE_START.y) * t,
  };
}

// The engraved sun sits 95/580 of the way across the square terrain texture.
const sunInset = WORLD_SIZE / 2 + (95 / 580 - 0.5) * ORIGINAL_WORLD_SIZE * LANE_LENGTH_SCALE;
const blueSun = { x: sunInset, y: WORLD_SIZE - sunInset };
const redSun = { x: WORLD_SIZE - sunInset, y: sunInset };

// Put march targets beside each tower footprint so larger units can reach them.
function turretBypass(t, side) {
  const center = lanePoint(t);
  const offset = side * 145 / Math.SQRT2;
  return { x: center.x + offset, y: center.y + offset };
}

export const MAP_CONFIG = {
  name: 'Ancient Ruin',
  worldSize: WORLD_SIZE,
  laneHalfWidth: LANE_HALF_WIDTH,
  laneStart: BLUE_LANE_START,
  laneEnd: RED_LANE_END,

  fountains: {
    [TEAMS.BLUE]: {
      x: 150,
      y: WORLD_SIZE - 150,
      radius: 210,
      spawnOffset: { x: 55, y: -55 },
    },
    [TEAMS.RED]: {
      x: WORLD_SIZE - 150,
      y: 150,
      radius: 210,
      spawnOffset: { x: -55, y: 55 },
    },
  },

  /**
   * Two turrets and one nexus per side along the single diagonal lane.
   * `requiresId` enforces LoL-style structure protection (Outer -> Inner -> Nexus).
   */
  structures: [
    // Blue Team (Bottom-Left)
    {
      id: 'blue_outer_turret',
      name: 'Blue Outer Turret',
      kind: 'turret',
      tier: 1,
      team: TEAMS.BLUE,
      ...lanePoint(0.33),
      radius: 44,
      maxHp: 2200,
      attackDamage: TURRET_BASE_DAMAGE,
      attackSpeed: TURRET_ATTACK_SPEED,
      attackRange: TURRET_ATTACK_RANGE,
      armor: 40,
      magicResist: 40,
      requiresId: null,
    },
    {
      id: 'blue_inner_turret',
      name: 'Blue Inner Turret',
      kind: 'turret',
      tier: 2,
      team: TEAMS.BLUE,
      ...lanePoint(0.16),
      radius: 46,
      maxHp: 2600,
      attackDamage: TURRET_BASE_DAMAGE,
      attackSpeed: TURRET_ATTACK_SPEED,
      attackRange: TURRET_ATTACK_RANGE,
      armor: 50,
      magicResist: 50,
      requiresId: 'blue_outer_turret',
    },
    {
      id: 'blue_nexus',
      name: 'Blue Nexus',
      kind: 'nexus',
      tier: 3,
      team: TEAMS.BLUE,
      ...blueSun,
      radius: 100,
      maxHp: 3800,
      attackDamage: 0,
      attackSpeed: 0,
      attackRange: 0,
      armor: 30,
      magicResist: 30,
      requiresId: 'blue_inner_turret',
    },

    // Red Team (Top-Right)
    {
      id: 'red_outer_turret',
      name: 'Red Outer Turret',
      kind: 'turret',
      tier: 1,
      team: TEAMS.RED,
      ...lanePoint(0.67),
      radius: 44,
      maxHp: 2200,
      attackDamage: TURRET_BASE_DAMAGE,
      attackSpeed: TURRET_ATTACK_SPEED,
      attackRange: TURRET_ATTACK_RANGE,
      armor: 40,
      magicResist: 40,
      requiresId: null,
    },
    {
      id: 'red_inner_turret',
      name: 'Red Inner Turret',
      kind: 'turret',
      tier: 2,
      team: TEAMS.RED,
      ...lanePoint(0.84),
      radius: 46,
      maxHp: 2600,
      attackDamage: TURRET_BASE_DAMAGE,
      attackSpeed: TURRET_ATTACK_SPEED,
      attackRange: TURRET_ATTACK_RANGE,
      armor: 50,
      magicResist: 50,
      requiresId: 'red_outer_turret',
    },
    {
      id: 'red_nexus',
      name: 'Red Nexus',
      kind: 'nexus',
      tier: 3,
      team: TEAMS.RED,
      ...redSun,
      radius: 100,
      maxHp: 3800,
      attackDamage: 0,
      attackSpeed: 0,
      attackRange: 0,
      armor: 30,
      magicResist: 30,
      requiresId: 'red_inner_turret',
    },
  ],

  minionSpawns: {
    [TEAMS.BLUE]: lanePoint(0.12),
    [TEAMS.RED]: lanePoint(0.88),
  },

  laneWaypoints: {
    [TEAMS.BLUE]: [
      turretBypass(0.16, 1),
      turretBypass(0.33, 1),
      lanePoint(0.5),
      turretBypass(0.67, 1),
      turretBypass(0.84, 1),
      redSun,
    ],
    [TEAMS.RED]: [
      turretBypass(0.84, -1),
      turretBypass(0.67, -1),
      lanePoint(0.5),
      turretBypass(0.33, -1),
      turretBypass(0.16, -1),
      blueSun,
    ],
  },
};
