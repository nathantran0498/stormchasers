import { equipment, tierOf, statLabels } from '../data/equipment.js';
import { buyItem, inventoryFull } from '../engine/equipment.js';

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
  ['Mana & regeneration', ['mp','mpRegen'], 'M12 1C10 6 3 12 3 16a9 8 0 0 0 18 0c0-4-7-11-9-15z'],
];
const roman = ['', 'I', 'II', 'III'];
const tiers = ['Starter items', 'Components', 'Upgrades', 'Completed'];
export function equipmentArt(id) {
  const { atlas, cell } = equipment[id];
  if (atlas) {
    const columns = atlas === 'expansion' ? 6 : 3;
    const rows = atlas === 'expansion' ? 3 : 2;
    return `<span aria-hidden="true" class="eq-art eq-art-${atlas}" style="background-position:${cell % columns * 100 / (columns - 1)}% ${Math.floor(cell / columns) * 100 / (rows - 1)}%"></span>`;
  }
  return '<span aria-hidden="true" class="eq-art" style="background-position:'+ (id % 5 * 25) +'% '+ (Math.floor(id / 5) * 25) +'%"></span>';
}
function tile(id) {
  return '<button type="button" class="eq-item" data-item="'+id+'">'+equipmentArt(id)+'<span>'+equipment[id].name+'</span></button>';
}
export class EquipmentShop {
  constructor(dialog) {
    this.dialog = dialog;
    this.filter = 1;
    this.selected = 1;
    dialog.innerHTML = '<header class="eq-header"><img src="assets/art/stormchasers-emblem.png" alt=""><h1 id="eq-title">Equipment shop</h1><strong class="eq-gold"></strong><button class="eq-close" aria-label="Close equipment shop">×</button></header><div class="eq-layout"><nav aria-label="Filter by stat"></nav><section class="eq-catalog" aria-label="Equipment tiers"></section><aside class="eq-details" aria-label="Item details"></aside></div>';
    dialog.querySelector('nav').innerHTML = filters.map(([name,,path], index) =>
      '<button data-filter="'+index+'" aria-label="'+name+'" title="'+name+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="'+path+'"/></svg></button>').join('');
    dialog.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (!button) return;
      if (button.classList.contains('eq-close')) return dialog.close();
      if (button.hasAttribute('data-buy')) {
        buyItem(this.world, equipment[this.selected].key);
        this.render();
        return;
      }
      if (button.hasAttribute('data-filter')) {
        this.filter = Number(button.dataset.filter);
        if (!this.matches(this.selected)) this.selected = equipment.findIndex((_, id) => this.matches(id));
        this.render();
      } else if (button.hasAttribute('data-item')) {
        this.selected = Number(button.dataset.item);
        if (!this.matches(this.selected)) this.filter = 1;
        this.render();
        dialog.querySelector('.eq-catalog [aria-pressed="true"]')?.focus({preventScroll:true});
      }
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
    this.render();
    this.dialog.showModal();
  }

  render() {
    const root = this.dialog, item = equipment[this.selected];
    this.lastGold = Math.floor(this.world.player.gold);
    root.querySelector('.eq-gold').textContent = this.lastGold + ' G';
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
      return;
    }
    const parts = item.parts ?? [];
    const combineCost = item.proposedPrice - parts.reduce((sum, id) => sum + (equipment[id].price ?? equipment[id].proposedPrice), 0);
    const upgrades = equipment.flatMap((it,id) => it.parts?.includes(this.selected) ? [id] : []);
    const recipe = (heading, ids) => ids.length ? '<h3>'+heading+'</h3><div class="eq-recipe">'+ids.map(tile).join('')+'</div>' : '';
    root.querySelector('.eq-details').innerHTML = equipmentArt(this.selected)+'<div class="eq-tier">'+(tierOf(item)>0 ? 'Tier '+roman[tierOf(item)] : tiers[tierOf(item)] || 'Consumable')+'</div><h2>'+item.name+'</h2><dl>'+
      Object.entries(item.stats).map(([stat,value]) => '<div><dt>'+statLabels[stat]+'</dt><dd>+'+value+(['as','crit','armorPenPct','magicPenPct'].includes(stat) ? '%' : '')+'</dd></div>').join('')+
      '</dl>'+(item.passiveName ? '<h3>Passive · '+item.passiveName+'</h3>' : '')+(item.text ? '<p>'+item.text+'</p>' : '')+
      (item.price == null ? '<p>Design preview · '+item.proposedPrice+' G</p>' : '<button data-buy '+(this.lastGold < item.price || inventoryFull(this.world.player.inventory) ? 'disabled' : '')+'>'+ (inventoryFull(this.world.player.inventory) ? 'Inventory full' : 'Buy · '+item.price+' G') +'</button>')+
      (this.world.player.inventory.length ? '<h3>Inventory</h3><small>'+[...new Set(this.world.player.inventory.filter(Boolean))].map(key => equipment.find(it => it.key === key).name+' ×'+this.world.player.inventory.filter(k => k === key).length).join(' · ')+'</small>' : '')+
      recipe('Builds from · '+combineCost+' G to combine',parts)+recipe('Builds into',upgrades);
  }
}
