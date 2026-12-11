import { equipment, tierOf, statLabels } from '../data/equipment.js';
import { buyItem, purchaseQuote, undoPurchase, sellItem, saleValue } from '../engine/equipment.js';

const filters = [
  ['Potions', ['potion'], 'M9 1h6v3h-1v4l5 7a5 5 0 0 1-4 7H9a5 5 0 0 1-4-7l5-7V4H9z'],
  ['All', [], 'M2 2h8v8H2z M14 2h8v8h-8z M2 14h8v8H2z M14 14h8v8h-8z'],
  ['Attack damage', ['ad'], 'M21 2l-2 8-9 8-2-2 8-10z M5 12l8 8-2 2-3-3-4 4-3-3 4-4-2-2z'],
  ['Ability power', ['ap'], 'M14 1L3 14h7l-1 9L22 9h-8z'],
  ['Armor', ['ar'], 'M3 3h18v10l-9 9-9-9z'],
  ['Magic resist', ['mr'], 'M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22zm0 3a8 8 0 1 1 0 16 8 8 0 1 1 0-16zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z'],
  ['Move speed', ['ms'], 'M5 2h10l-1 9 3 4 5 1v4H2v-6l3-3z M2 21h20v2H2z'],
  ['Attack speed', ['as'], 'M2 2q24 0 20 21l-3-3Q18 7 5 5z M3 5l16 16-1 1L2 6z M4 20L17 7l1 1L5 21z M14 6l6-2-2 6z'],
  ['Crit. chance', ['crit'], 'M13 1l1 7 7-3-4 7 6 2-8 2-3 7-2-7-8 2 5-6-5-4 8 1z'],
  ['Penetration', ['armorPen','magicPen','armorPenPct','magicPenPct'], 'M3 3h11l-5 8 3 1-5 6-4-5z M17 3h4v10l-9 9-3-2 7-10-3-1z'],
  ['Health & regeneration', ['hp','hpRegen'], 'M8 2h8v6h6v8h-6v6H8v-6H2V8h6z'],
  ['Mana & regeneration', ['mp','mpRegen','manaRegenPct'], 'M12 1C10 6 3 12 3 16a9 8 0 0 0 18 0c0-4-7-11-9-15z'],
];
const roman = ['', 'I', 'II', 'III'];
const tiers = ['Starter items', 'Components', 'Upgrades', 'Completed'];
export function equipmentArt(id) {
  const { atlas, cell, icon } = equipment[id];
  if (icon)
    return `<span aria-hidden="true" class="eq-art" style="background-image:url(${icon});background-size:cover"></span>`;
  if (atlas) {
    const columns = atlas === 'expansion' ? 6 : 3;
    const rows = atlas === 'expansion' ? 3 : 2;
    return `<span aria-hidden="true" class="eq-art eq-art-${atlas}" style="background-position:${cell % columns * 100 / (columns - 1)}% ${Math.floor(cell / columns) * 100 / (rows - 1)}%"></span>`;
  }
  return '<span aria-hidden="true" class="eq-art" style="background-position:'+ (id % 5 * 25) +'% '+ (Math.floor(id / 5) * 25) +'%"></span>';
}
export function statAmount(stat, value) {
  return '+' + value + (['as','crit','armorPenPct','magicPenPct','manaRegenPct'].includes(stat) ? '%' : '');
}

function tile(id) {
  return '<button type="button" class="eq-item" data-item="'+id+'">'+equipmentArt(id)+'<span>'+equipment[id].name+'</span></button>';
}
export class EquipmentShop {
  constructor(dialog) {
    this.dialog = dialog;
    this.filter = 1;
    this.selected = 1;
    dialog.innerHTML = '<header class="eq-header"><img src="assets/art/stormchasers-emblem.png" alt=""><h1 id="eq-title">Equipment shop</h1><strong class="eq-gold"></strong><button data-undo>Undo</button><button class="eq-close" aria-label="Close equipment shop">×</button></header><div class="eq-layout"><nav aria-label="Filter by stat"></nav><section class="eq-catalog" aria-label="Equipment tiers"></section><aside class="eq-details" aria-label="Item details"></aside></div><footer class="eq-owned" aria-label="Owned equipment"></footer>';
    dialog.querySelector('nav').innerHTML = filters.map(([name,,path], index) =>
      '<button data-filter="'+index+'" aria-label="'+name+'" title="'+name+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="'+path+'"/></svg></button>').join('');
    dialog.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (!button) return;
      if (button.classList.contains('eq-close')) return dialog.close();
      if (button.hasAttribute('data-owned')) {
        this.ownedSlot = Number(button.dataset.owned);
        this.selected = equipment.findIndex(item => item.key === this.world.player.inventory[this.ownedSlot]);
        this.filter = 1;
      } else if (button.hasAttribute('data-sell')) {
        sellItem(this.world, this.ownedSlot);
        this.ownedSlot = null;
      } else if (button.hasAttribute('data-undo')) {
        undoPurchase(this.world);
        this.ownedSlot = null;
      } else if (button.hasAttribute('data-buy')) {
        buyItem(this.world, equipment[this.selected].key);
        this.ownedSlot = null;
      } else if (button.hasAttribute('data-filter')) {
        this.ownedSlot = null;
        this.filter = Number(button.dataset.filter);
        if (!this.matches(this.selected)) this.selected = equipment.findIndex((_, id) => this.matches(id));
      } else if (button.hasAttribute('data-item')) {
        this.ownedSlot = null;
        this.selected = Number(button.dataset.item);
        if (!this.matches(this.selected)) this.filter = 1;
        this.render();
        dialog.querySelector('.eq-catalog [aria-pressed="true"]')?.focus({preventScroll:true});
        return;
      }
      this.render();
    });
  }

  matches(id) {
    if (!equipment[id]) return false;
    if (this.filter === 1) return true;
    if (this.filter === 0) return id === 0;
    return filters[this.filter][1].some(stat => stat in equipment[id].stats);
  }

  open(world) {
    this.world = world;
    this.ownedSlot = null;
    this.render();
    this.dialog.showModal();
  }

  updateGold() {
    const player = this.world.player;
    this.lastGold = Math.floor(player.gold);
    this.dialog.querySelector('.eq-gold').textContent = this.lastGold + ' G';
    const buy = this.dialog.querySelector('[data-buy]');
    if (buy) {
      const quote = purchaseQuote(equipment[this.selected],player.inventory);
      buy.disabled = player.gold < quote.cost || !quote.fits;
    }
    const sell = this.dialog.querySelector('[data-sell]');
    if (sell) {
      const item = equipment.find(item => item.key === player.inventory[this.ownedSlot]);
      sell.textContent = 'Sell · ' + (Math.floor(player.gold + saleValue(item)) - this.lastGold) + ' G';
    }
  }

  render() {
    const root = this.dialog, item = equipment[this.selected];
    const player = this.world.player;
    const last = player.inventory[player.undoSlots?.at(-1)];
    const undo = root.querySelector('[data-undo]');
    undo.disabled = !last;
    undo.title = last ? 'Undo purchase of '+equipment.find(it => it.key === last).name : 'No purchase to undo';
    const owned = equipment.find(it => it.key === player.inventory[this.ownedSlot]);
    root.querySelector('.eq-owned').innerHTML = '<strong>Inventory</strong>'+player.inventory.map((key, slot) => {
      if (!key) return '';
      const id = equipment.findIndex(it => it.key === key);
      return `<button data-owned="${slot}" aria-label="Slot ${slot+1}: ${equipment[id].name}" aria-pressed="${this.ownedSlot === slot}" title="${equipment[id].name}">${equipmentArt(id)}</button>`;
    }).join('') + (owned ? '<button data-sell>Sell</button>' : '');
    root.querySelectorAll('[data-filter]').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.filter) === this.filter));
    const catalog = root.querySelector('.eq-catalog');
    catalog.innerHTML = '<h2>'+ (this.filter === 1 ? 'All equipment' : filters[this.filter][0]) +'</h2>';
    for (let tier = -1; tier <= 3; tier++) {
      const tiles = equipment.map((it,id) => tierOf(it) === tier && this.matches(id) ? tile(id) : '').join('');
      if (tiles) catalog.insertAdjacentHTML('beforeend','<section><h3><b>'+(roman[tier] || '◇')+'</b>'+(tiers[tier] || 'Consumables')+'</h3><div class="eq-grid">'+tiles+'</div></section>');
    }
    catalog.querySelectorAll('[data-item]').forEach(b => b.setAttribute('aria-pressed',Number(b.dataset.item) === this.selected));
    if (!item) {
      catalog.insertAdjacentHTML('beforeend','<p>No equipment in this category yet.</p>');
      root.querySelector('.eq-details').replaceChildren();
      this.updateGold();
      return;
    }
    const quote = item.price != null && purchaseQuote(item,player.inventory);
    const parts = item.parts ?? [];
    const combineCost = (item.price ?? item.proposedPrice) - parts.reduce((sum, id) => sum + (equipment[id].price ?? equipment[id].proposedPrice), 0);
    const upgrades = equipment.flatMap((it,id) => it.parts?.includes(this.selected) ? [id] : []);
    const recipe = (heading, ids) => ids.length ? '<h3>'+heading+'</h3><div class="eq-recipe">'+ids.map(tile).join('')+'</div>' : '';
    root.querySelector('.eq-details').innerHTML = equipmentArt(this.selected)+'<div class="eq-tier">'+(tierOf(item)>0 ? 'Tier '+roman[tierOf(item)] : tiers[tierOf(item)] || 'Consumable')+'</div><h2>'+item.name+'</h2><dl>'+
      Object.entries(item.stats).map(([stat,value]) => '<div><dt>'+statLabels[stat]+'</dt><dd>'+statAmount(stat,value)+'</dd></div>').join('')+
      '</dl>'+(item.passiveName ? '<h3>Passive · '+item.passiveName+'</h3>' : '')+(item.text ? '<p>'+item.text+'</p>' : '')+
      (item.price == null ? '<p>Design preview · '+item.proposedPrice+' G</p>' : '<button data-buy>'+ (!quote.fits ? 'Inventory full' : 'Buy · '+quote.cost+' G') +'</button>')+
      recipe('Builds from · '+combineCost+' G to combine',parts)+recipe('Builds into',upgrades);
    this.updateGold();
  }
}
