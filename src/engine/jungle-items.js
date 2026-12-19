import {LEVELING} from '../data/constants.js';
import {itemsByKey} from '../data/equipment.js';
import {inventoryFull} from './equipment.js';

export const SMITE = Object.freeze({baseDamage:340,maxDamage:1880,range:400,cooldown:60});
export function smiteDamage(level=1) {
  const rank=Math.max(1,Math.min(LEVELING.MAX_LEVEL,Math.trunc(level)));
  return SMITE.baseDamage+Math.round((SMITE.maxDamage-SMITE.baseDamage)*(rank-1)/(LEVELING.MAX_LEVEL-1));
}
export const jungleItems = {};
for (const [branch,names,stat,values,parts] of [
  ['Physical',["Hunter’s Fang","Stalker’s Edge","Fang of the Wild Hunt"],'ad',[8,23,55],['brittle','cutlass']],
  ['Magic',["Hunter’s Ember","Spirit Lantern","Heart of the Wildfire"],'ap',[12,37,90],['tome','orb']],
  ['Defense',["Hunter’s Hide","Briar Mantle","Bastion of the Wilds"],'hp',[100,275,600],['brace','brace']],
]) {
  names.forEach((name,i)=>{
    const key=stat+(i+1);
    jungleItems[key]={key,branch,name,tier:i+1,price:[350,1050,2550][i],
      stats:{[stat]:values[i],...(stat==='hp'&&i===2?{ar:25,mr:25}:{})},
      monsterBonus:[.1,.2,.3][i],parts:i?[stat+i,parts[i-1]]:[]};
  });
}
export const junglePartKeys = [...new Set(Object.values(jungleItems).flatMap(item=>item.parts).filter(k=>!jungleItems[k]))];
export const itemFor = key=>jungleItems[key] ?? (junglePartKeys.includes(key)?itemsByKey.get(key):null);
export const jungleItem = u=>u.inventory.map(k=>jungleItems[k]).find(Boolean);

export function quoteJungle(u,key) {
  const item=itemFor(key);
  if (!item || u.mode!=='5v5' || u.position!=='Jungle' || !u.hp) return null;
  const prev=jungleItem(u);
  if (jungleItems[key] && (prev ? item.parts[0]!==prev.key : item.tier!==1)) return null;
  const consumed=(jungleItems[key]?.parts??[]).map(k=>u.inventory.indexOf(k)).filter(i=>i>=0);
  if (!consumed.length && inventoryFull(u.inventory)) return null;
  return {cost:item.price-consumed.reduce((n,i)=>n+itemFor(u.inventory[i]).price,0),consumed};
}
export function buyJungle(u,key,fountain) {
  const quote=quoteJungle(u,key);
  if (!quote || u.gold<quote.cost || Math.hypot(u.p[0]-fountain[0],u.p[1]-fountain[1])>220) return false;
  u.gold-=quote.cost;
  for(const i of quote.consumed) u.inventory[i]=null;
  const slot=quote.consumed[0]??u.inventory.indexOf(null);
  u.inventory[slot<0?u.inventory.length:slot]=key;
  return true;
}
export function useSmite(u,slot,monster,time) {
  if (!Number.isInteger(slot)||slot<0||slot>=6||!jungleItems[u.inventory[slot]]||!u.hp||u.mode!=='5v5'||u.position!=='Jungle'||
      time<(u.smiteReady??0)||monster?.kind!=='monster'||!(monster.hp>0)||monster.returning||
      Math.hypot(u.p[0]-monster.p[0],u.p[1]-monster.p[1])>SMITE.range) return false;
  monster.hp=Math.max(0,monster.hp-smiteDamage(u.level)/monster.maxHp);
  u.smiteReady=time+SMITE.cooldown;
  return true;
}

// A normal camp pays about half a typical 160 XP lane wave. Only camp
// experience tapers off when the jungler is already ahead of the lanes.
export function campXp(hero,heroes,epic=false) {
  const base=epic?130:85;
  const lanes=heroes.filter(h=>h.position!=='Jungle' && h.position!=='Support')
    .map(h=>h.level).sort((a,b)=>a-b);
  if (!lanes.length || hero.position!=='Jungle') return base;
  const lead=hero.level-lanes[Math.floor(lanes.length/2)];
  return Math.round(base*(lead>=2?.25:lead===1?.65:1));
}
