import { itemsByKey } from '../data/equipment.js';
import { MAP_CONFIG } from '../data/map-config.js';

export const INVENTORY_LIMIT = 6;

export function inventoryFull(inventory) {
  return inventory.length >= INVENTORY_LIMIT && !inventory.includes(null);
}

export function canOpenShop(world, champion = world?.player) {
  if (world?.phase !== 'playing' || !champion?.alive) return false;
  const p = champion, f = MAP_CONFIG.fountains[p.team];
  return Math.hypot(p.x - f.x, p.y - f.y) <= f.radius;
}

export function buyItem(world, key, p = world?.player) {
  if (!canOpenShop(world, p)) return false;
  const item = itemsByKey.get(key);
  if (!item || item.price == null || p.gold < item.price || inventoryFull(p.inventory)) return false;
  p.gold -= item.price;
  const empty = p.inventory.indexOf(null);
  const slot = empty < 0 ? p.inventory.length : empty;
  p.inventory[slot] = key;
  (p.undoSlots ??= []).push(slot);
  p.hp += item.stats.hp ?? 0;
  p.mana += item.stats.mp ?? 0;
  if (key === 'shield' && p.shieldHealAt == null) p.shieldHealAt = world.elapsedTime + 8;
  return true;
}

export function removeInventorySlot(player, slot) {
  player.inventory[slot] = null;
  while (player.inventory.length && player.inventory.at(-1) === null) player.inventory.pop();
  if (player.undoSlots) player.undoSlots = player.undoSlots.filter(index => index !== slot);
}

export function saleValue(item) {
  return item.price * 7 / 10;
}

function returnItem(world, slot, fullRefund) {
  if (!canOpenShop(world) || !Number.isInteger(slot)) return false;
  const p = world.player, item = itemsByKey.get(p.inventory[slot]);
  if (!item || item.price == null) return false;
  removeInventorySlot(p, slot);
  p.gold += fullRefund ? item.price : saleValue(item);
  p.hp = Math.max(1, p.hp - (item.stats.hp ?? 0));
  p.mana = Math.max(0, p.mana - (item.stats.mp ?? 0));
  if (item.key === 'shield' && !p.inventory.includes('shield')) delete p.shieldHealAt;
  if (item.key === 'amore' && !p.inventory.includes('amore')) p.manaRegenUntil = 0;
  return true;
}

export function undoPurchase(world) {
  return returnItem(world, world?.player.undoSlots?.at(-1), true);
}

export function sellItem(world, slot) {
  return returnItem(world, slot, false);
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
