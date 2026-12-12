import { equipment, itemsByKey } from '../data/equipment.js';
import { buyItem, canOpenShop, purchaseQuote, saleValue, sellItem } from './equipment.js';
import { computeUnitStats } from './stats.js';

const builds = {
  azzann:['amore','tome','orb','staff','brace'],
  lesley:['bow','crossbow','cutlass','dagger','greatsword'],
  ciara:['oak','cutlass','greatsword','crossbow'],
  verosa:['shield','watchplate','oathwall','cloak'],
  barnard:['shield','watchplate','oathwall','dewdrop','dawncenser'],
  antares:['shield','brace','cloak','charm','cutlass','tome'],
  arin: ['amore','tome','orb','staff','brace'],
  annalita: ['amore', 'tome', 'orb', 'staff', 'charm'],
  slayther: ['oak', 'brace', 'cutlass', 'greatsword', 'crossbow'],
  reeva: ['bow', 'crossbow', 'cutlass', 'dagger', 'greatsword'],
};

// Transient observations, deliberately outside the saved champion state.
const damageHistory = new WeakMap();
const recent = (bot, now) => (damageHistory.get(bot) ?? []).filter(hit => now - hit.time <= 45);

export function recordIncomingDamage(bot, time, type, amount) {
  if (type !== 'physical' && type !== 'magic') return;
  const hits = recent(bot, time);
  hits.push({time, type, amount});
  damageHistory.set(bot, hits);
}

function defenseFor(bot, now) {
  const hits = recent(bot, now);
  let physical = 0, magic = 0;
  for (const hit of hits) {
    if (hit.type === 'physical') physical += hit.amount;
    else magic += hit.amount;
  }
  const total = physical + magic;
  if (total >= computeUnitStats(bot).maxHp * .2 && Math.max(physical,magic) >= total * .6) {
    return magic > physical ? 'cloak' : 'linen';
  }
  return bot.def.ai?.defense ?? 'linen';
}

function fallback(def) {
  if (def.role === 'Tank') return {items:builds.verosa, upgrade:'ironroot'};
  if (def.role === 'Support') return {items:builds.barnard, upgrade:'dawnbeacon'};
  const damage = def.ai?.damageType ?? def.abilities.Q?.damageType;
  if (damage === 'magic' || (!damage && def.role === 'Mage')) {
    return {items:builds.arin, upgrade:'starfall'};
  }
  if (def.role === 'Marksman') return {items:builds.reeva, upgrade:'storm'};
  return {items:builds.slayther, upgrade:'reaver'};
}

// A completed upgrade also satisfies the steps for its components.
function includesPart(item, key) {
  return item?.key === key || item?.parts?.some(i => includesPart(equipment[i], key));
}

export function planPurchase(bot, now) {
  const {items,upgrade} = fallback(bot.def);
  const plan = [...(Object.hasOwn(builds,bot.championId) ? builds[bot.championId] : items)];
  const pressured = (bot.approachDamage ?? 0) >= computeUnitStats(bot).maxHp * .35;
  const index = bot.def.ai?.approachDefense ? (pressured ? 1 : 4) : 2;
  const defense = defenseFor(bot,now);
  // Keep a purchased defensive slot even after its evidence expires.
  if (!bot.inventory.some(key => key === 'linen' || key === 'cloak')) plan.splice(index,0,defense);
  const starter = bot.inventory.findIndex(key => itemsByKey.get(key)?.tier === 0);
  const owned = bot.inventory.map(key => itemsByKey.get(key));
  if (starter >= 0) plan.push(upgrade);
  for (const key of plan) {
    const item = itemsByKey.get(key);
    if (item?.price == null || owned.some(part => includesPart(part,key))) continue;
    if (item.tier === 0 && bot.inventory.some(Boolean)) continue;
    const quote = purchaseQuote(item,bot.inventory);
    if (quote.bootLimit) continue;
    if (quote.fits) return {key, cost:quote.cost};
    if (starter >= 0) return {key, cost:quote.cost-saleValue(owned[starter]), sell:starter};
  }
  return null;
}

export function makePurchase(world, bot, plan) {
  if (!plan || bot.gold < plan.cost || !canOpenShop(world,bot)) return false;
  if (plan.sell != null && !sellItem(world,plan.sell,bot)) return false;
  return buyItem(world,plan.key,bot);
}
