import { trackMission } from './mission-stats.js';
import { equipment, itemsByKey } from '../data/equipment.js';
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

export const POTION_STACK_LIMIT = 5;

export function slotQuantity(champion, slot) {
  if (!champion.inventory[slot]) return 0;
  return champion.potionCounts?.[slot] ?? 1;
}

export function swapInventorySlots(champion, from, to) {
  const valid = slot => Number.isInteger(slot) && slot >= 0 && slot < INVENTORY_LIMIT;
  if (!champion || !valid(from) || !valid(to) || from === to || !champion.inventory[from]) return false;
  const inventory = champion.inventory;
  while (inventory.length <= to) inventory.push(null);
  [inventory[from], inventory[to]] = [inventory[to], inventory[from]];
  while (inventory.at(-1) === null) inventory.pop();
  const moved = slot => slot === from ? to : slot === to ? from : slot;
  for (const field of ['potionCounts','recipeUndo']) {
    if (champion[field]) champion[field] = Object.fromEntries(Object.entries(champion[field]).map(
      ([slot,value]) => [moved(Number(slot)),value]));
  }
  if (champion.undoSlots) champion.undoSlots = champion.undoSlots.map(moved);
  function moveReceipt(parts) {
    for (const part of parts) {
      part.slot = moved(part.slot);
      if (part.components) moveReceipt(part.components);
    }
  }
  for (const parts of Object.values(champion.recipeUndo ?? {})) moveReceipt(parts);
  return true;
}

export function purchaseQuote(item, inventory, potionCounts = {}) {
  const slots = [];
  let cost = item.price;
  for (const id of item.parts ?? []) {
    const part = equipment[id];
    const slot = inventory.findIndex((key, i) => key === part.key && !slots.includes(i));
    if (slot >= 0) {
      slots.push(slot);
      cost -= part.price;
    }
  }
  const stackSlot = item.key === 'potion'
    ? inventory.findIndex((key,i) => key === 'potion' && (potionCounts[i] ?? 1) < POTION_STACK_LIMIT) : -1;
  // Boots consumed by this upgrade no longer occupy the footwear slot.
  const bootLimit = !!item.footwear && inventory.some((key,i) =>
    itemsByKey.get(key)?.footwear && !slots.includes(i));
  return {cost, slots, stackSlot, bootLimit, fits: !bootLimit && ( stackSlot >= 0 || slots.length > 0 || !inventoryFull(inventory))};
}

export function buyItem(world, key, p = world?.player) {
  if (!canOpenShop(world, p)) return false;
  const item = itemsByKey.get(key);
  if (item?.price == null) return false;
  const {cost, slots, stackSlot, fits} = purchaseQuote(item,p.inventory,p.potionCounts);
  if (!fits || p.gold < cost) return false;
  const components = slots.map(slot => ({
    slot, key:p.inventory[slot], undoIndex:p.undoSlots?.indexOf(slot) ?? -1,
    components:p.recipeUndo?.[slot]
  }));
  let hp = item.stats.hp ?? 0, mana = item.stats.mp ?? 0;
  for (const part of components) {
    const stats = itemsByKey.get(part.key).stats;
    hp -= stats.hp ?? 0;
    mana -= stats.mp ?? 0;
    removeInventorySlot(p,part.slot);
  }
  p.gold -= cost;
  trackMission(p,'spent',cost);
  const empty = p.inventory.indexOf(null);
  const slot = stackSlot >= 0 ? stackSlot : empty < 0 ? p.inventory.length : empty;
  if (stackSlot >= 0) (p.potionCounts ??= {})[slot] = slotQuantity(p,slot) + 1;
  p.inventory[slot] = key;
  (p.undoSlots ??= []).push(slot);
  if (components.length) (p.recipeUndo ??= {})[slot] = components;
  p.hp = Math.max(1,p.hp + hp);
  p.mana = p.def?.resourceType==='None'?0:Math.max(0,p.mana + mana);
  if (key === 'shield' && p.shieldHealAt == null) p.shieldHealAt = world.elapsedTime + 8;
  return true;
}

export function removeOneItem(player, slot) {
  const count = slotQuantity(player, slot);
  if (count <= 1) return removeInventorySlot(player, slot);
  player.potionCounts[slot] = count - 1;
  const undoIndex = player.undoSlots?.lastIndexOf(slot) ?? -1;
  if (undoIndex >= 0) player.undoSlots.splice(undoIndex, 1);
}

export function removeInventorySlot(player, slot) {
  if (player.potionCounts) delete player.potionCounts[slot];
  if (player.recipeUndo) delete player.recipeUndo[slot];
  player.inventory[slot] = null;
  while (player.inventory.length && player.inventory.at(-1) === null) player.inventory.pop();
  if (player.undoSlots) player.undoSlots = player.undoSlots.filter(index => index !== slot);
}

export function saleValue(item) {
  return item.price * 7 / 10;
}

function returnItem(world, slot, fullRefund, p = world?.player) {
  if (!canOpenShop(world, p) || !Number.isInteger(slot)) return false;
  const item = itemsByKey.get(p.inventory[slot]);
  if (!item || item.price == null) return false;
  const parts = fullRefund ? p.recipeUndo?.[slot] ?? [] : [];
  if (fullRefund) trackMission(p,'spent',-(item.price-parts.reduce((sum,part)=>sum+itemsByKey.get(part.key).price,0)));
  removeOneItem(p, slot);
  p.gold += fullRefund ? item.price : saleValue(item);
  let hp = p.hp - (item.stats.hp ?? 0), mana = p.mana - (item.stats.mp ?? 0);
  for (const part of parts.sort((a,b) => a.undoIndex - b.undoIndex)) {
    const component = itemsByKey.get(part.key);
    while (p.inventory.length <= part.slot) p.inventory.push(null);
    p.inventory[part.slot] = part.key;
    p.gold -= component.price;
    hp += component.stats.hp ?? 0;
    mana += component.stats.mp ?? 0;
    if (part.undoIndex >= 0) p.undoSlots.splice(part.undoIndex,0,part.slot);
    if (part.components) p.recipeUndo[part.slot] = part.components;
  }
  p.hp = Math.max(1,hp);
  p.mana = p.def?.resourceType==='None'?0:Math.max(0,mana);
  if (item.key === 'shield' && !p.inventory.includes('shield')) delete p.shieldHealAt;
  if (item.key === 'amore' && !p.inventory.includes('amore')) p.manaRegenUntil = 0;
  return true;
}

export function undoPurchase(world) {
  return returnItem(world, world?.player.undoSlots?.at(-1), true);
}

export function sellItem(world, slot, champion = world?.player) {
  return returnItem(world, slot, false, champion);
}

export function minionGold(type, time) {
  const steps = Math.floor(time / 90);
  if (type === 'siege') return 60 + steps;
  return type === 'caster' ? (130 + 2 * steps) / 10 : (210 + 3 * steps) / 10;
}

export function equipmentBonuses(unit) {
  const totals = {ms:0, cdr:0, lifeSteal:0, manaRegenPct:0, ad:0, ap:0, ar:0, mr:0, hp:0, mp:0, as:0, crit:0, armorPen:0, magicPen:0, armorPenPct:0, magicPenPct:0};
  for (const key of unit.inventory ?? []) {
    if (key == null) continue;
    for (const [stat, value] of Object.entries(itemsByKey.get(key).stats)) totals[stat] += value;
  }
  return totals;
}
