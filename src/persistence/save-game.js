import { INVENTORY_LIMIT, POTION_STACK_LIMIT, slotQuantity } from '../engine/equipment.js';
import { equipment, itemsByKey } from '../data/equipment.js';
import { computeUnitStats } from '../engine/stats.js';
import { GameWorld } from '../engine/game-world.js';
import { CHAMPION_LIST, getChampionDef } from '../data/champions/index.js';
import { getEntitySequence, setEntitySequence } from '../engine/entities.js';
import { getXpForNextLevel, RESPAWN, TURRET_ATTACK_RANGE } from '../data/constants.js';
import { MAP_CONFIG, MAP_REVISION } from '../data/map-config.js';
import { migrateMapSnapshot } from './map-migration.js';
import { MINION_TYPES, MINION_WAVE_CONFIG } from '../data/minions-data.js';
import { createAnnouncerState } from '../engine/announcer.js';

export const SAVE_VERSION = 1;
export const SAVE_STORAGE_KEY = 'stormchasers.save.v1';
export const MAX_SAVE_BYTES = 4 * 1024 * 1024;
const WORLD_KEYS = ['phase', 'winner', 'elapsedTime', 'waveCount', 'nextWaveTime', 'pendingSpawns', 'selectedTargetId', 'feed', 'champions', 'minions', 'structures', 'projectiles', 'zones', 'vfx', 'announcer'];
const COLLECTIONS = ['champions', 'minions', 'structures', 'projectiles', 'zones', 'vfx', 'pendingSpawns', 'feed'];
const CHAMPION_IDS = CHAMPION_LIST.map(champion => champion.id);
const AVATARS = ['emblem', ...CHAMPION_IDS];

export function normalizeProfile(profile) {
  const name = typeof profile?.name === 'string' ? profile.name.normalize('NFC').trim() : '';
  if ([...name].length < 2 || [...name].length > 24 || !/^[\p{L}\p{N} _.'-]+$/u.test(name)) {
    throw new Error("Use 2 to 24 characters: letters, numbers, spaces, or . _ ' -");
  }
  if (!AVATARS.includes(profile?.avatar)) throw new Error('Invalid summoner avatar.');
  return { name, avatar: profile.avatar };
}

function requireValue(value, message = 'The saved match data is invalid.') {
  if (!value) throw new Error(message);
}
const finite = (value, minimum = 0, maximum = 1e12) => typeof value === 'number' && Number.isFinite(value) && value >= minimum && value <= maximum;

function validateTree(value, depth = 0, budget = { remaining: 180000 }) {
  requireValue(depth < 22 && --budget.remaining > 0, 'The save file contains too much nested data.');
  if (typeof value === 'number') requireValue(Number.isFinite(value));
  if (typeof value === 'string') requireValue(value.length < 10000);
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      requireValue(!['__proto__', 'prototype', 'constructor'].includes(key), 'The save file contains an invalid field.');
      validateTree(child, depth + 1, budget);
    }
  }
}

function validateRecipeUndo(key, parts) {
  let recipe = itemsByKey.get(key)?.parts?.map(id => equipment[id].key);
  // Receipts in existing saves can refer to the previous support recipes.
  const previous = {dawnbeacon:['dawncenser','orb','brace'], stormchoir:['galebell','tome','brace']}[key];
  if (previous && Array.isArray(parts) && parts.some(part => !recipe.includes(part?.key))) recipe = previous;
  requireValue(recipe && Array.isArray(parts) && parts.length > 0 && parts.length <= recipe.length);
  const slots = new Set();
  for (const part of parts) {
    requireValue(part && Number.isInteger(part.slot) && part.slot >= 0 && part.slot < INVENTORY_LIMIT &&
      !slots.has(part.slot) && Number.isInteger(part.undoIndex) && part.undoIndex >= -1 && part.undoIndex < INVENTORY_LIMIT * POTION_STACK_LIMIT);
    slots.add(part.slot);
    const index = recipe.indexOf(part.key);
    requireValue(index >= 0);
    recipe.splice(index,1);
    if (part.components !== undefined) validateRecipeUndo(part.key,part.components);
  }
}

function validateSnapshot(snapshot) {
  requireValue(snapshot && typeof snapshot === 'object');
  requireValue(snapshot.mapRevision == null || [1, MAP_REVISION].includes(snapshot.mapRevision));
  requireValue(['playing', 'ended'].includes(snapshot.phase));
  requireValue([null, 'blue', 'red'].includes(snapshot.winner));
  requireValue(finite(snapshot.elapsedTime) && finite(snapshot.nextWaveTime) && Number.isInteger(snapshot.waveCount) && snapshot.waveCount >= 0);
  requireValue(Number.isSafeInteger(snapshot.entitySequence) && snapshot.entitySequence > 0);
  for (const key of COLLECTIONS) requireValue(Array.isArray(snapshot[key]) && snapshot[key].length <= (key === 'feed' ? 6 : 2000));
  requireValue(snapshot.champions.length === 2 && snapshot.structures.length === 6);
  const ids = new Set();
  for (const unit of [...snapshot.champions, ...snapshot.minions, ...snapshot.structures, ...snapshot.projectiles, ...snapshot.zones]) {
    requireValue(unit && typeof unit.id === 'string' && /^[a-zA-Z0-9_-]{1,90}$/.test(unit.id) && !ids.has(unit.id));
    const suffix = unit.id.match(/_(\d+)$/)?.[1];
    if (suffix) requireValue(Number.isSafeInteger(Number(suffix)) && Number(suffix) < Number.MAX_SAFE_INTEGER - 100000);
    ids.add(unit.id);
    requireValue(finite(unit.x, -10000, 10000) && finite(unit.y, -10000, 10000) && typeof unit.alive === 'boolean');
    requireValue(['blue', 'red'].includes(unit.team));
  }
  for (const champion of snapshot.champions) {
    requireValue(champion.kind === 'champion' && CHAMPION_IDS.includes(champion.championId));
    requireValue(Number.isInteger(champion.level) && champion.level >= 1 && champion.level <= 18);
    requireValue(finite(champion.hp) && finite(champion.mana) && finite(champion.xp) && finite(champion.respawnTimer, -1));
    if (champion.fountainElapsed !== undefined) {
      requireValue(finite(champion.fountainElapsed) && champion.fountainElapsed < RESPAWN.FOUNTAIN_TICK_SECONDS);
    }
    if (champion.potionCounts !== undefined) {
      requireValue(champion.potionCounts && typeof champion.potionCounts === 'object' && !Array.isArray(champion.potionCounts));
      for (const [slot,count] of Object.entries(champion.potionCounts)) {
        requireValue(/^[0-5]$/.test(slot) && champion.inventory?.[slot] === 'potion' &&
          Number.isInteger(count) && count >= 1 && count <= POTION_STACK_LIMIT);
      }
    }
    if (champion.undoSlots !== undefined) {
      requireValue(Array.isArray(champion.undoSlots) && champion.undoSlots.length <= INVENTORY_LIMIT * POTION_STACK_LIMIT &&
        champion.undoSlots.every(slot => Number.isInteger(slot) && slot >= 0 && slot < INVENTORY_LIMIT &&
          itemsByKey.get(champion.inventory?.[slot])?.price != null &&
          champion.undoSlots.filter(i => i === slot).length <= slotQuantity(champion,slot)));
    }
    if (champion.recipeUndo !== undefined) {
      requireValue(champion.recipeUndo && typeof champion.recipeUndo === 'object' && !Array.isArray(champion.recipeUndo));
      for (const [slot,parts] of Object.entries(champion.recipeUndo)) {
        requireValue(champion.undoSlots?.includes(Number(slot)));
        validateRecipeUndo(champion.inventory[slot],parts);
      }
    }
    if (champion.championDamage != null) {
      requireValue(Array.isArray(champion.championDamage) && champion.championDamage.every(hit =>
        hit && finite(hit.amount) && finite(hit.time) && hit.time <= snapshot.elapsedTime &&
        snapshot.champions.some(c => c?.id === hit.id && c.team !== champion.team)));
    }
    if (champion.assistHits != null) {
      requireValue(typeof champion.assistHits === 'object' && !Array.isArray(champion.assistHits));
      for (const [id, time] of Object.entries(champion.assistHits)) {
        requireValue(snapshot.champions.some(c => c?.id === id && c.team !== champion.team) && finite(time) && time <= snapshot.elapsedTime);
      }
    }
    if (champion.recallEnd != null) requireValue(finite(champion.recallEnd) && champion.recallEnd <= snapshot.elapsedTime + 8.000001);
    if (champion.templeLeap) {
      const leap=champion.templeLeap;
      requireValue(champion.championId==='antares' && ['fromX','fromY','x','y','start','damage'].every(k=>finite(leap[k])) && finite(leap.duration,.001));
    }
    if (champion.ritualMotion) {
      const motion=champion.ritualMotion;
      requireValue(champion.championId==='barnard' && ['W','E'].includes(motion.slot) &&
        ['x','y','endX','endY','start'].every(k=>finite(motion[k])) && finite(motion.duration,.001));
    }
    if (champion.spearLink) requireValue(champion.championId==='antares' && typeof champion.spearLink.targetId==='string' &&
      finite(champion.spearLink.start) && finite(champion.spearLink.damage));
    if (champion.plateReadyAt!=null) requireValue(finite(champion.plateReadyAt));
    if (champion.phantom) {
      requireValue(champion.championId === 'arin' && ['fromX','fromY','toX','toY','x','y','start'].every(key => finite(champion.phantom[key])));
    }
    if (champion.embraceReadyAt != null) requireValue(finite(champion.embraceReadyAt));
    if (champion.gold !== undefined) requireValue(finite(champion.gold));
    if (champion.inventory !== undefined) requireValue(Array.isArray(champion.inventory) &&
      champion.inventory.every(key => key === null || itemsByKey.get(key)?.price != null));
    for (const key of ['shieldHealAt', 'potionUntil', 'manaRegenUntil']) {
      if (champion[key] !== undefined) requireValue(finite(champion[key]));
    }
    requireValue(typeof champion.isPlayer === 'boolean' && Array.isArray(champion.effects));
    for (const key of ['assists', 'killStreak', 'multiKillCount']) {
      if (champion[key] !== undefined) requireValue(Number.isInteger(champion[key]) && finite(champion[key]));
    }
    if (champion.lastChampionKillAt != null) requireValue(finite(champion.lastChampionKillAt) && champion.lastChampionKillAt <= snapshot.elapsedTime + 1e-9);
    for (const key of ['kills', 'deaths', 'cs', 'skillPoints']) requireValue(Number.isInteger(champion[key]) && finite(champion[key]));
    for (const key of ['spawnX', 'spawnY', 'radius', 'xpToNext']) {
      requireValue(key === 'xpToNext' && champion.level === 18 && champion[key] === null || finite(champion[key]));
    }
    for (const slot of ['Q', 'W', 'E', 'R']) {
      requireValue(Number.isInteger(champion.ranks?.[slot]) && champion.ranks[slot] >= 0 && champion.ranks[slot] <= (slot === 'R' ? 3 : 5));
      requireValue(finite(champion.cooldowns?.[slot]));
    }
  }
  requireValue(snapshot.champions.filter(c => c.isPlayer && c.team === 'blue').length === 1);
  requireValue(snapshot.champions.filter(c => !c.isPlayer && c.team === 'red').length === 1);
  for (const unit of [...snapshot.minions, ...snapshot.structures]) {
    requireValue(finite(unit.hp) && finite(unit.maxHp, 1) && finite(unit.radius, 1) && Array.isArray(unit.effects));
    if (unit.kind === 'minion') requireValue(Object.hasOwn(MINION_TYPES, unit.minionType));
    else requireValue(unit.kind === 'structure' && MAP_CONFIG.structures.some(config => config.id === unit.id && config.kind === unit.structureKind && config.team === unit.team));
    for (const key of ['attackDamage', 'attackRange', 'attackSpeed', 'armor', 'magicResist']) requireValue(finite(unit[key]));
  }
  for (const unit of [...snapshot.champions, ...snapshot.minions, ...snapshot.structures]) {
    requireValue(finite(unit.attackCooldown) && finite(unit.facing, -1e6, 1e6) && unit.effects.length <= 100);
    for (const effect of unit.effects) requireValue(effect && typeof effect.type === 'string' && finite(effect.remaining, -1));
    if (unit.structureKind === 'turret') {
      if (unit.lockChampionId != null) requireValue(snapshot.champions.some(c => c.id === unit.lockChampionId && c.team !== unit.team) && finite(unit.lockReadyAt));
      if (unit.consecutiveShots !== undefined) requireValue(Number.isInteger(unit.consecutiveShots) && finite(unit.consecutiveShots, 0, 6));
    }
    if (unit.pendingAction) {
      requireValue(['attack', 'ability'].includes(unit.pendingAction.kind) && finite(unit.pendingAction.releaseAt));
      if (unit.pendingAction.kind === 'ability') {
        requireValue(['Q', 'W', 'E', 'R'].includes(unit.pendingAction.slot) && unit.pendingAction.payload && typeof unit.pendingAction.payload === 'object');
        requireValue(Number.isInteger(unit.pendingAction.rank) && unit.pendingAction.rank >= 1 && unit.pendingAction.rank <= (unit.pendingAction.slot === 'R' ? 3 : 5));
      }
    }
    if (unit.chainPull) requireValue(['x','y','remaining'].every(key => finite(unit.chainPull[key])));
    if (unit.activeLeap) for (const key of ['startX', 'startY', 'elapsed', 'startedAt', 'threshold', 'maxRange']) requireValue(finite(unit.activeLeap[key]));
    if (unit.activeLeap) requireValue(finite(unit.activeLeap.duration, 0.001));
  }
  for (const minion of snapshot.minions) requireValue(minion.kind === 'minion' && finite(minion.moveSpeed) && Number.isInteger(minion.waypointIndex));
  for (const projectile of snapshot.projectiles) {
    requireValue(['basic', 'targetedAbility', 'frostWave', 'skillshot'].includes(projectile.kind) && finite(projectile.speed) && finite(projectile.radius));
    requireValue(Array.isArray(projectile.hitIds) && projectile.hitIds.length <= 2000 && projectile.hitIds.every(id => typeof id === 'string'));
  }
  for (const zone of snapshot.zones) requireValue(['pillar_of_ice', 'chemical_strand'].includes(zone.kind) && finite(zone.elapsed) && finite(zone.duration, 0.001) && finite(zone.radius));
  for (const item of snapshot.feed) requireValue(typeof item.text === 'string' && typeof item.tone === 'string' && finite(item.time));
  for (const item of snapshot.pendingSpawns) requireValue(item && Object.hasOwn(MINION_TYPES, item.type) && finite(item.delay, -1) && finite(item.elapsedMin));
  for (const effect of snapshot.vfx) {
    requireValue(effect && typeof effect.type === 'string' && finite(effect.duration, 0.001) && finite(effect.elapsed));
    if ('radius' in effect) requireValue(finite(effect.radius));
    if ('width' in effect) requireValue(finite(effect.width));
  }
  if (snapshot.announcer != null) {
    const state = snapshot.announcer;
    requireValue(Number.isSafeInteger(state.nextId) && state.nextId > 0 && Array.isArray(state.queue) && state.queue.length <= 2000);
    requireValue(state.current === null || state.current && typeof state.current === 'object');
    const eventIds = new Set();
    for (const event of [...state.queue, ...(state.current ? [state.current] : [])]) {
      requireValue(event && ['match', 'turret', 'firstBlood', 'shutdown', 'kill', 'death', 'multikill', 'streak', 'ace'].includes(event.kind));
      requireValue(Number.isSafeInteger(event.id) && event.id > 0 && event.id < state.nextId && !eventIds.has(event.id));
      eventIds.add(event.id);
      requireValue(typeof event.text === 'string' && event.text.length <= 200 && (event.kind === 'match' ? event.team === 'neutral' : ['blue', 'red'].includes(event.team)));
      requireValue(Number.isInteger(event.tier) && event.tier >= 0 && event.tier <= 6);
      requireValue(finite(event.duration, 0.001, 10) && finite(event.elapsed) && event.elapsed <= event.duration);
      for (const champion of [event.killer, event.victim]) requireValue(champion === null || champion && CHAMPION_IDS.includes(champion.championId) && ['blue', 'red'].includes(champion.team));
    }
  }
}

export function snapshotWorld(world) {
  const snapshot = Object.fromEntries(WORLD_KEYS.map(key => [key, world[key]]));
  snapshot.mapRevision = MAP_REVISION;
  snapshot.entitySequence = getEntitySequence();
  return JSON.parse(JSON.stringify(snapshot, (key, value) => key === 'def' ? undefined : value instanceof Set ? [...value] : value));
}

export function createSave(profile, world = null) {
  return { format: 'stormchasers', version: SAVE_VERSION, savedAt: new Date().toISOString(), profile: normalizeProfile(profile), match: world ? snapshotWorld(world) : null };
}

export function parseSave(text) {
  requireValue(typeof text === 'string' && new TextEncoder().encode(text).length <= MAX_SAVE_BYTES, 'Save files must be smaller than 4 MB.');
  let save;
  try { save = JSON.parse(text); } catch { throw new Error('Unable to read the JSON file. Please choose a Stormchasers save.'); }
  validateTree(save);
  requireValue(save?.format === 'stormchasers' && save.version === SAVE_VERSION, 'This is not a supported Stormchasers save.');
  requireValue(typeof save.savedAt === 'string' && Number.isFinite(Date.parse(save.savedAt)), 'Invalid save date.');
  const profile = normalizeProfile(save.profile);
  if (save.match !== null) validateSnapshot(save.match);
  return { format: 'stormchasers', version: SAVE_VERSION, savedAt: save.savedAt, profile, match: save.match };
}

export function restoreWorld(snapshot) {
  validateTree(snapshot);
  validateSnapshot(snapshot);
  const data = structuredClone(snapshot);
  migrateMapSnapshot(data);
  const player = data.champions.find(c => c.isPlayer);
  const enemy = data.champions.find(c => !c.isPlayer);
  const world = new GameWorld({ playerChampionId: player.championId, enemyChampionId: enemy.championId });
  for (const key of WORLD_KEYS) world[key] = data[key];
  // Older matches used a 4-second opening followed by 26-second intervals.
  if (world.nextWaveTime === 4 + world.waveCount * 26) {
    world.nextWaveTime = (Math.floor(world.elapsedTime / 30) + 1) * 30;
  }
  if (!world.waveCount) world.nextWaveTime = MINION_WAVE_CONFIG.initialDelay;
  world.announcer = data.announcer ?? createAnnouncerState();
  for (const champion of world.champions) {
    champion.gold ??= 500;
    champion.inventory ??= [];
    for (const key of champion.inventory.splice(INVENTORY_LIMIT)) {
      if (key != null) champion.gold += itemsByKey.get(key).price;
    }
    champion.def = getChampionDef(champion.championId);
    champion.name = champion.def.name;
    const { maxHp, maxMana } = computeUnitStats(champion);
    champion.hp = Math.min(champion.hp, maxHp);
    champion.mana = Math.min(champion.mana, maxMana);
    champion.xpToNext = getXpForNextLevel(champion.level);
    champion.assists ??= 0;
    champion.killStreak ??= 0;
    champion.multiKillCount ??= 0;
    champion.lastChampionKillAt ??= null;
  }
  for (const minion of world.minions) {
    const type = MINION_TYPES[minion.minionType];
    minion.name = type.name;
    minion.radius = type.radius;
    minion.attackSpeed = type.attackSpeed;
    minion.attackRange = type.attackRange;
    minion.armor = type.armor;
    minion.magicResist = type.magicResist;
    minion.xpReward = type.xpReward;
  }
  for (const structure of world.structures) {
    const config = MAP_CONFIG.structures.find(config => config.id === structure.id);
    structure.name = config.name;
    structure.radius = config.radius;
    structure.x = config.x; structure.y = config.y;
    if (structure.structureKind === 'turret') {
      structure.attackRange = TURRET_ATTACK_RANGE;
      structure.attackSpeed = config.attackSpeed;
      structure.consecutiveShots ??= 0;
    }
  }
  world.player = world.champions.find(c => c.isPlayer);
  world.enemyBot = world.champions.find(c => !c.isPlayer);
  for (const projectile of world.projectiles) projectile.hitIds = new Set(projectile.hitIds);
  const maximumSuffix = Math.max(0, ...[...world.getAllUnits(), ...world.projectiles, ...world.zones].map(unit => Number(unit.id.match(/_(\d+)$/)?.[1] ?? 0)));
  setEntitySequence(Math.max(data.entitySequence, maximumSuffix + 1));
  return world;
}

export function readLocalSave(storage) {
  try {
    const text = storage.getItem(SAVE_STORAGE_KEY);
    return text ? parseSave(text) : null;
  } catch { return null; }
}

export function writeLocalSave(storage, save) {
  storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
}
