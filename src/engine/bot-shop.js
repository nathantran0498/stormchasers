import { equipment, itemsByKey } from '../data/equipment.js';
import { buyItem, canOpenShop, inventoryFull, slotQuantity, purchaseQuote, saleValue, sellItem } from './equipment.js';
import { computeUnitStats } from './stats.js';

import { botProfile } from './bot-profile.js';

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


// Work on one branch at a time. A direct purchase credits only immediate
// components, so finish a partially owned subrecipe before skipping ahead.
function nextStep(item, bot) {
  const inventory = bot.inventory;
  const quote = purchaseQuote(item,inventory,bot.potionCounts);
  const remaining = inventory.filter((_,i)=>!quote.slots.includes(i));
  const missing = (item.parts ?? []).map(i=>equipment[i]);
  for (const slot of quote.slots) missing.splice(missing.findIndex(it=>it.key===inventory[slot]),1);
  const partial = missing.find(it=>it.parts?.some(i=>remaining.includes(equipment[i].key)));
  const available = quote.fits && bot.gold >= quote.cost;
  if (partial || (!available && missing.length)) {
    const component = partial ?? missing.find(it=>it.price<=bot.gold) ?? missing[0];
    const step = nextStep(component,bot);
    if (step.fits && (partial || step.cost <= bot.gold || !quote.slots.length)) return step;
  }
  return {key:item.key,cost:quote.cost,fits:quote.fits};
}

export function planPurchase(bot, now) {
  const {starter,first,boots,targets:goals,counter} = botProfile(bot.def);
  const core = goals[0];
  const owned = bot.inventory.map(key=>itemsByKey.get(key));
  const gear = owned.filter(it=>it && it.key!=='potion');
  const basic = key=>({key,cost:itemsByKey.get(key).price});
  if (!gear.length) return basic(starter);
  const starterSlot = bot.inventory.indexOf(starter);
  const full = inventoryFull(bot.inventory);
  const defense = bot.inventory.find(key=>key==='linen'||key==='cloak') ?? defenseFor(bot,now);
  const early = gear.every(it=>(it.tier ?? 1)<2);
  if (early && !full && starterSlot>=0 && bot.gold<itemsByKey.get(core).price) {
    const pressured = bot.def.ai?.approachDefense && bot.approachDamage >= computeUnitStats(bot).maxHp*.35;
    if (!pressured && gear.length===1 && bot.gold<1000) return basic(first);
    if (!bot.inventory.includes(defense) && (pressured || (!bot.def.ai?.approachDefense && bot.gold<900) || gear.length>=4))
      return basic(defense);
  }

  const defensive = counter.find(key=>bot.inventory.includes(key)) ??
    (owned.some(it=>['veil','ravenpin','hourglass'].includes(it?.key)) || defense==='cloak' ? counter[1] : counter[0]);
  const targets = [core,boots,...goals.slice(1).map(key=>key==='defense'?defensive:key)];
  for (const key of targets) {
    const item = itemsByKey.get(key);
    if (!item || bot.inventory.includes(key) || (item.footwear && owned.some(it=>it?.footwear && it.tier===2))) continue;
    const quote = purchaseQuote(item,bot.inventory);
    const sell = owned.findIndex(it=>it?.tier===0);
    const credit = sell<0 ? 0 : saleValue(owned[sell]);
    const step = nextStep(item,bot);
    // Keep invested components when upgrading. Selling a starter to skip
    // their recipe would leave loose parts trapped in the final slot.
    if (item.tier===3 && sell>=0 && (full || bot.gold<quote.cost) &&
        (step.key===key || !quote.slots.length && full && bot.gold>=item.price) &&
        bot.gold+credit>=quote.cost)
      return {key,cost:quote.cost-credit,sell};
    if (step.fits) return {key:step.key,cost:step.cost};
    if (sell>=0) return {key,cost:quote.cost-credit,sell};
    // A spare potion must not permanently block the last completed item.
    const potion = bot.inventory.indexOf('potion');
    if (potion>=0 && slotQuantity(bot,potion)===1 && item.tier===3) return {key,cost:quote.cost-saleValue(itemsByKey.get('potion')),sell:potion};
  }
  return null;
}

export function makePurchase(world, bot, plan) {
  if (!plan || bot.gold < plan.cost || !canOpenShop(world,bot)) return false;
  if (plan.sell != null && !sellItem(world,plan.sell,bot)) return false;
  return buyItem(world,plan.key,bot);
}
