import {planGanks,teamFocus} from '../engine/lane-tactics.js';
import {drawFog} from '../render/fog.js';
import {createJungleShop,beltArt} from './jungle-shop.js';
import {BaseDefenses,SUPER_MINION} from '../engine/barracks.js';
import {LaneCombat} from '../engine/lane-combat.js';
import {TerrainNavigation} from '../engine/terrain-navigation.js';
import {TerrainTiles} from '../render/terrain-tiles.js';
import {getChampionDef} from '../data/champions/index.js';
import {createChampion} from '../engine/entities.js';
import {computeUnitStats} from '../engine/stats.js';
import {MINION_TYPES,MINION_WAVE_CONFIG} from '../data/minions-data.js';
import {getXpForNextLevel} from '../data/constants.js';
import {swapInventorySlots} from '../engine/equipment.js';
import * as hunt from '../engine/jungle-items.js';

function levelStats(h){
 const def=getChampionDef(h.id);
 const base=createChampion(def,h.team);
 base.level=h.level;
 const stats=computeUnitStats(base);
 for(const key of h.inventory){
  const s=hunt.itemFor(key)?.stats;
  if(!s)continue;
  stats.attackDamage+=s.ad||0;
  stats.abilityPower+=s.ap||0;
  stats.maxHp+=s.hp||0;
  stats.armor+=s.ar||0;
  stats.magicResist+=s.mr||0;
 }
 const {radius,attackWindup,projectileSpeed}=def.stats;
 return {...stats,radius,attackWindup,projectileSpeed};
}
async function launch(){
 const draft=window.frameElement?.matchConfig;
 if(!draft)throw Error('Launch Fallen Relics from the 5v5 draft.');
 const pack=await (await fetch('./sprites.json')).json();
 pack.waves=MINION_WAVE_CONFIG;
 pack.font='../../assets/fonts/be-vietnam-pro-03.woff2';
 for(const name of ['art','floor','emblem','camp3','camp4','camp5','camp6','camp7','run3','run4','run5','run7'])pack.images[name]=name+'.webp';
 pack.images.super='../../assets/art/super-minion.png';
 pack.images.valley='../../assets/art/ravine.webp';
 Object.assign(window,{planGanks,teamFocus,drawFog,createJungleShop,beltArt,draft,pack,getRole:id=>getChampionDef(id).role,levelStats,hunt,swapInventorySlots,getXpForNextLevel,BaseDefenses,SUPER_MINION,LaneCombat,TerrainNavigation,TerrainTiles,fightMinions:MINION_TYPES});
 // The canvas study shares a classic script scope inside this match only.
 for(const file of ['arena','ground','jungle','strikes','objectives','travel','battle','rules','hunt','view']){
  await new Promise((resolve,reject)=>{
   const s=document.createElement('script');
   s.src=file+'.js';s.onload=resolve;s.onerror=()=>reject(Error('Could not load '+file));
   document.head.append(s);
  });
 }
}
launch().catch(e=>document.querySelector('#start').textContent=e.message);
