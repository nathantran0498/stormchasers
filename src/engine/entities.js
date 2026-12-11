/**
 * Pure entity factories for champions, minions, structures, projectiles, and zones.
 */

import { getXpForNextLevel, TEAMS } from '../data/constants.js';
import { MAP_CONFIG } from '../data/map-config.js';
import { MINION_TYPES } from '../data/minions-data.js';
import { computeUnitStats } from './stats.js';

let nextEntitySeq = 1;

export function resetEntityIds() {
  nextEntitySeq = 1;
}

export function getEntitySequence() { return nextEntitySeq; }
export function setEntitySequence(value) { nextEntitySeq = value; }

export function createId(prefix) {
  const id = `${prefix}_${nextEntitySeq}`;
  nextEntitySeq += 1;
  return id;
}

export function createChampion(def, team, isPlayer = false) {
  const fountain = MAP_CONFIG.fountains[team];
  const spawnX = fountain.x + fountain.spawnOffset.x;
  const spawnY = fountain.y + fountain.spawnOffset.y;

  const champ = {
    id: createId(isPlayer ? 'player' : 'bot'),
    kind: 'champion',
    championId: def.id,
    name: def.name,
    team,
    isPlayer,
    def,
    x: spawnX,
    y: spawnY,
    spawnX,
    spawnY,
    radius: def.stats.radius,
    facing: team === TEAMS.BLUE ? -Math.PI / 4 : (3 * Math.PI) / 4,
    alive: true,
    respawnTimer: 0,

    level: 1,
    xp: 0,
    gold: 500,
    inventory: [],
    xpToNext: getXpForNextLevel(1),
    skillPoints: 1,

    ranks: { Q: 0, W: 0, E: 0, R: 0 },
    cooldowns: { Q: 0, W: 0, E: 0, R: 0 },

    hp: def.stats.maxHp,
    mana: def.stats.maxMana,

    moveTarget: null,
    attackTargetId: null,
    attackCooldown: 0,
    pendingAction: null,
    activeLeap: null,

    effects: [],
    assists: 0,
    kills: 0,
    killStreak: 0,
    multiKillCount: 0,
    lastChampionKillAt: null,
    deaths: 0,
    cs: 0,
  };

  const stats = computeUnitStats(champ);
  champ.hp = stats.maxHp;
  champ.mana = stats.maxMana;
  return champ;
}

export function createMinion(typeKey, team, elapsedMinutes = 0) {
  const tpl = MINION_TYPES[typeKey];
  const spawn = MAP_CONFIG.minionSpawns[team];
  const maxHp = Math.round(tpl.maxHp + tpl.hpGrowthPerMinute * elapsedMinutes);
  const attackDamage = Math.round(tpl.attackDamage + tpl.adGrowthPerMinute * elapsedMinutes);

  return {
    id: createId(`minion_${team}_${typeKey}`),
    kind: 'minion',
    minionType: typeKey,
    name: tpl.name,
    team,
    x: spawn.x + (Math.random() - 0.5) * 34,
    y: spawn.y + (Math.random() - 0.5) * 34,
    radius: tpl.radius,
    facing: team === TEAMS.BLUE ? -Math.PI / 4 : (3 * Math.PI) / 4,
    alive: true,

    maxHp,
    hp: maxHp,
    attackDamage,
    attackSpeed: tpl.attackSpeed,
    attackRange: tpl.attackRange,
    moveSpeed: tpl.moveSpeed,
    armor: tpl.armor,
    magicResist: tpl.magicResist,
    xpReward: tpl.xpReward,
    attackWindup: tpl.attackWindup,
    projectileSpeed: tpl.projectileSpeed,

    pendingAction: null,
    waypointIndex: 0,
    championAggroId: null,
    attackTargetId: null,
    attackCooldown: 0,
    effects: [],
  };
}

export function createStructure(cfg) {
  return {
    id: cfg.id,
    kind: 'structure',
    structureKind: cfg.kind, // 'turret' | 'nexus'
    tier: cfg.tier,
    name: cfg.name,
    team: cfg.team,
    x: cfg.x,
    y: cfg.y,
    radius: cfg.radius,
    facing: cfg.team === TEAMS.BLUE ? -Math.PI / 4 : (3 * Math.PI) / 4,
    alive: true,

    maxHp: cfg.maxHp,
    hp: cfg.maxHp,
    attackDamage: cfg.attackDamage,
    attackSpeed: cfg.attackSpeed,
    attackRange: cfg.attackRange,
    armor: cfg.armor,
    magicResist: cfg.magicResist,
    requiresId: cfg.requiresId,

    attackTargetId: null,
    forcedTargetId: null,
    lockChampionId: null,
    consecutiveShots: 0,
    lockReadyAt: 0,
    attackCooldown: 0,
    effects: [],
  };
}

export function createProjectile(props) {
  return {
    id: createId('proj'),
    ...props,
    traveled: 0,
    hitIds: new Set(),
    alive: true,
  };
}

export function createZone(props) {
  return {
    id: createId('zone'),
    ...props,
    elapsed: 0,
    tickAccum: 0,
    alive: true,
  };
}
