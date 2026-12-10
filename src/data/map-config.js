/**
 * Single-lane diagonal map configuration (Bottom-Left Blue to Top-Right Red).
 * World coordinates use Canvas convention: (0, 0) top-left, (WORLD_SIZE, WORLD_SIZE) bottom-right.
 */

import { TEAMS, TURRET_ATTACK_RANGE } from './constants.js';

export const WORLD_SIZE = 2800;
export const LANE_HALF_WIDTH = 240;

const BLUE_NEXUS_POS = { x: 280, y: 2520 };
const RED_NEXUS_POS = { x: 2520, y: 280 };

/**
 * Linear interpolation along the diagonal lane from Blue Nexus (t=0) to Red Nexus (t=1).
 * @param {number} t
 * @returns {{x: number, y: number}}
 */
export function lanePoint(t) {
  return {
    x: Math.round(BLUE_NEXUS_POS.x + (RED_NEXUS_POS.x - BLUE_NEXUS_POS.x) * t),
    y: Math.round(BLUE_NEXUS_POS.y + (RED_NEXUS_POS.y - BLUE_NEXUS_POS.y) * t),
  };
}

export const MAP_CONFIG = {
  worldSize: WORLD_SIZE,
  laneHalfWidth: LANE_HALF_WIDTH,
  laneStart: BLUE_NEXUS_POS,
  laneEnd: RED_NEXUS_POS,

  fountains: {
    [TEAMS.BLUE]: {
      x: 150,
      y: 2650,
      radius: 210,
      spawnOffset: { x: 55, y: -55 },
    },
    [TEAMS.RED]: {
      x: 2650,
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
      attackDamage: 125,
      attackSpeed: 0.83,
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
      attackDamage: 150,
      attackSpeed: 0.85,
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
      ...lanePoint(0.0),
      radius: 66,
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
      attackDamage: 125,
      attackSpeed: 0.83,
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
      attackDamage: 150,
      attackSpeed: 0.85,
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
      ...lanePoint(1.0),
      radius: 66,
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
    [TEAMS.BLUE]: lanePoint(0.055),
    [TEAMS.RED]: lanePoint(0.945),
  },

  laneWaypoints: {
    [TEAMS.BLUE]: [
      lanePoint(0.16),
      lanePoint(0.33),
      lanePoint(0.5),
      lanePoint(0.67),
      lanePoint(0.84),
      lanePoint(1.0),
    ],
    [TEAMS.RED]: [
      lanePoint(0.84),
      lanePoint(0.67),
      lanePoint(0.5),
      lanePoint(0.33),
      lanePoint(0.16),
      lanePoint(0.0),
    ],
  },
};
