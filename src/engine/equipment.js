import { itemsByKey } from '../data/equipment.js';
import { MAP_CONFIG } from '../data/map-config.js';

export const INVENTORY_LIMIT = 6;

export function inventoryFull(inventory) {
  return inventory.length >= INVENTORY_LIMIT && !inventory.includes(null);
}

export function canOpenShop(world) {
  if (world?.phase !== 'playing' || !world.player.alive) return false;
  const p = world.player, f = MAP_CONFIG.fountains[p.team];
  return Math.hypot(p.x - f.x, p.y - f.y) <= f.radius;
}

export function buyItem(world, key) {
  if (!canOpenShop(world)) return false;
  const item = itemsByKey.get(key), p = world.player;
  if (!item || item.price == null || p.gold < item.price || inventoryFull(p.inventory)) return false;
  p.gold -= item.price;
  const empty = p.inventory.indexOf(null);
  if (empty < 0) p.inventory.push(key);
  else p.inventory[empty] = key;
  p.hp += item.stats.hp ?? 0;
  p.mana += item.stats.mp ?? 0;
  if (key === 'shield' && p.shieldHealAt == null) p.shieldHealAt = world.elapsedTime + 8;
  return true;
}

export function minionGold(type, time) {
  const steps = Math.floor(time / 90);
  if (type === 'siege') return 60 + steps;
  return type === 'caster' ? (130 + 2 * steps) / 10 : (210 + 3 * steps) / 10;
}

export function equipmentBonuses(unit) {
  const totals = {ad:0, ap:0, ar:0, mr:0, hp:0, mp:0, as:0, crit:0, armorPen:0, magicPen:0, armorPenPct:0, magicPenPct:0};
  for (const key of unit.inventory ?? []) {
    if (key == null) continue;
    for (const [stat, value] of Object.entries(itemsByKey.get(key).stats)) totals[stat] += value;
  }
  return totals;
}
