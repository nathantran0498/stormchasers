import {EquipmentShop, equipmentArt} from '../ui/equipment-shop.js';
import {equipment} from '../data/equipment.js';
import {jungleItems, junglePartKeys, itemFor, quoteJungle, jungleItem, smiteDamage, SMITE} from '../engine/jungle-items.js';
import {saleValue} from '../engine/equipment.js';

// Build the recipe indices locally. The main catalogue and its atlas IDs
// remain unchanged in Ancient Ruin.
const keys=[...Object.keys(jungleItems),...junglePartKeys];
const catalog=keys.map((key,cell)=>{
  const item=itemFor(key);
  if(!item.monsterBonus)return {...item,artId:equipment.indexOf(item)};
  return {...item,atlas:'jungle',cell,parts:item.parts.map(k=>keys.indexOf(k)),
    text:`Deal ${Math.round(item.monsterBonus*100)}% more basic attack damage to monsters.`};
});
export function beltArt(key){
  return equipmentArt(keys.indexOf(key),catalog);
}

export function createJungleShop(dialog,player,canTrade,purchase,refresh){
  const receipts=[];
  const clear=()=>{receipts.length=0;player.undoSlots=[]};
  const shop=new EquipmentShop(dialog,{
    catalog:catalog.map(item=>item.monsterBonus?{
      ...item,
      get active(){
        return `Smite · Deal ${smiteDamage(player.level)} true damage to a monster or epic objective. Scales from ${SMITE.baseDamage} to ${SMITE.maxDamage} with champion level. Range ${SMITE.range} · ${SMITE.cooldown}s cooldown.`;
      }
    }:item),
    selected:0,
    quote(item,u){
      const q=quoteJungle(u,item.key);
      if(q)return {cost:q.cost,fits:true};
      const current=jungleItem(u);
      let reason='Inventory full';
      if(item.monsterBonus){
        if(current?.key===item.key)reason='Already owned';
        else if(current&&current.branch!==item.branch)reason='One jungle path only';
        else if(item.parts.length&&current?.key!==item.parts[0])reason='Requires '+catalog[item.parts[0]].name;
        else if(current&&item.tier<current.tier)reason='Already upgraded';
      }
      return {cost:item.price,fits:false,reason};
    },
    buy(world,key){
      if(!canTrade())return false;
      const before=player.inventory.slice(),gold=player.gold;
      const q=quoteJungle(player,key);
      if(!q||!purchase(player,key))return false;
      receipts.push({before,cost:gold-player.gold});
      (player.undoSlots??=[]).push(q.consumed[0]??player.inventory.findIndex((k,i)=>k!==before[i]&&k===key));
      return true;
    },
    undo(){
      if(!canTrade()||!receipts.length)return;
      const {before,cost}=receipts.pop();
      player.undoSlots.pop();
      player.inventory=before;
      player.gold+=cost;
      refresh(player);
    },
    sell(world,slot){
      const item=itemFor(player.inventory[slot]);
      if(!item||!canTrade())return;
      player.gold+=saleValue(item);
      player.inventory[slot]=null;
      clear();
      refresh(player);
    }
  });
  for(const button of dialog.querySelectorAll('[data-filter]')){
    shop.filter=Number(button.dataset.filter);
    button.hidden=shop.filter===0||!catalog.some((_,i)=>shop.matches(i));
  }
  shop.filter=1;
  shop.clearReceipts=clear;
  return shop;
}
