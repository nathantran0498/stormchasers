import { equipment, tierOf, statLabels } from '../data/equipment.js';
import { buyItem, purchaseQuote, undoPurchase, sellItem, saleValue, slotQuantity } from '../engine/equipment.js';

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
  ['Health & regeneration', ['hp','hpRegen','lifeSteal'], 'M8 2h8v6h6v8h-6v6H8v-6H2V8h6z'],
  ['Mana & regeneration', ['mp','mpRegen','manaRegenPct'], 'M12 1C10 6 3 12 3 16a9 8 0 0 0 18 0c0-4-7-11-9-15z'],
];
const roman = ['', 'I', 'II', 'III'];
const tiers = ['Starter items', 'Components', 'Upgrades', 'Completed'];
export function equipmentArt(id, catalog=equipment) {
  const { atlas, cell, icon } = catalog[id];
  if (atlas==='jungle') {
    const y=[0,47,100][Math.floor(cell/3)];
    return `<span aria-hidden="true" class="eq-art eq-art-jungle" style="background-position:${cell%3*50}% ${y}%"></span>`;
  }
  if (icon)
    return `<span aria-hidden="true" class="eq-art" style="background-image:url(${icon});background-size:cover"></span>`;
  if (atlas) {
    const columns = atlas === 'expansion' ? 6 : 3;
    const rows = atlas === 'expansion' ? 3 : 2;
    return `<span aria-hidden="true" class="eq-art eq-art-${atlas}" style="background-position:${cell % columns * 100 / (columns - 1)}% ${Math.floor(cell / columns) * 100 / (rows - 1)}%"></span>`;
  }
  return '<span aria-hidden="true" class="eq-art" style="background-position:'+ ((catalog[id].artId ?? id) % 5 * 25) +'% '+ (Math.floor((catalog[id].artId ?? id) / 5) * 25) +'%"></span>';
}
export function statAmount(stat, value) {
  if (stat === 'cdr') return '-'+value+'%';
  return '+' + value + (['lifeSteal','as','crit','armorPenPct','magicPenPct','manaRegenPct'].includes(stat) ? '%' : '');
}

function tierLabel(item) {
  const tier = tierOf(item);
  return tier > 0 ? 'Tier '+roman[tier] : tiers[tier] || 'Consumable';
}

function properties(item) {
  const stats = Object.entries(item.stats).map(([stat,value]) =>
    `<div><dt>${statLabels[stat]}</dt><dd>${statAmount(stat,value)}</dd></div>`).join('');
  return (stats ? '<dl>'+stats+'</dl>' : '') +
    (item.passiveName ? '<h3>Passive · '+item.passiveName+'</h3>' : '') +
    (item.text ? '<p>'+item.text+'</p>' : '') +
    (item.active ? '<h3>Active</h3><p>'+item.active+'</p>' : '');
}

function tile(equipment,id,compact=false) {
  const item = equipment[id];
  return `<button type="button" class="eq-item" data-item="${id}" aria-label="${item.name}">
    ${equipmentArt(id,equipment)}${compact ? '' : '<span>'+item.name+'</span>'}<small data-cost></small>
  </button>`;
}

// Reserve one column per leaf. Repeated ingredients occupy separate columns.
function branch(equipment,id) {
  const children = (equipment[id].parts ?? []).map(i=>branch(equipment,i));
  const leaves = children.reduce((n,child) => n + child.leaves,0) || 1;
  const row = children.length ? '<div class="eq-children">'+children.map(child=>child.html).join('')+'</div>' : '';
  return {leaves, html:`<div class="eq-branch" style="--leaves:${leaves}">${tile(equipment,id,true)}${row}</div>`};
}

function recipe(equipment,id) {
  const item = equipment[id];
  const upgrades = tierOf(item) === 2
    ? equipment.flatMap((it,i) => tierOf(it) === 3 && it.parts?.includes(id) ? [i] : []) : [];
  const fee = item.price - (item.parts ?? []).reduce((sum,i)=>sum+equipment[i].price,0);
  return `<div class="eq-tier">${tierLabel(item)}</div><h2>${item.name}</h2>
    <div class="eq-tree">${branch(equipment,id).html}</div>
    ${item.parts?.length ? '<div class="eq-fee">Combine cost · '+fee+' G</div>' : ''}
    ${upgrades.length ? '<section class="eq-upgrades"><h3>Builds into · Tier III</h3><div>'+
      upgrades.map(i=>tile(equipment,i,true)).join('')+'</div></section>' : ''}
    ${properties(item)}`;
}

const defaultCatalog=equipment;
export class EquipmentShop {
  constructor(dialog, options={}) {
    const equipment=this.catalog=options.catalog??defaultCatalog;
    this.buy=options.buy??buyItem;
    this.quote=options.quote??((item,player)=>purchaseQuote(item,player.inventory,player.potionCounts));
    this.sell=options.sell??sellItem;
    this.undo=options.undo??undoPurchase;
    this.dialog = dialog;
    this.filter = 1;
    this.selected = options.selected ?? 1;
    dialog.innerHTML = '<header class="eq-header"><img  alt=""><h1 id="eq-title">Equipment shop</h1><strong class="eq-gold"></strong><button data-undo>Undo</button><button class="eq-close" aria-label="Close equipment shop">×</button></header><div class="eq-layout"><nav aria-label="Filter by stat"></nav><section class="eq-catalog" aria-label="Equipment tiers"></section><aside class="eq-details" aria-label="Item details"></aside></div><footer class="eq-owned" aria-label="Owned equipment"></footer>';
    dialog.querySelector('.eq-header img').src=new URL('../../assets/art/stormchasers-emblem.png',import.meta.url);
    dialog.querySelector('nav').innerHTML = filters.map(([name,,path], index) =>
      '<button data-filter="'+index+'" aria-label="'+name+'" title="'+name+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="'+path+'"/></svg></button>').join('');
    dialog.querySelector('.eq-details').innerHTML =
      '<div class="eq-scroll"></div><button data-buy hidden></button>';
    dialog.insertAdjacentHTML('beforeend','<div class="eq-tip" role="tooltip" hidden></div>');
    this.tip = dialog.querySelector('.eq-tip');
    const hide = () => { this.tip.hidden = true; };
    for (const event of ['pointerover','focusin']) dialog.addEventListener(event,e=>{
      const el = e.target.closest('[data-item],[data-owned]');
      if (el && !el.contains(e.relatedTarget)) this.showTip(el);
    });
    for (const event of ['pointerout','focusout']) dialog.addEventListener(event,e=>{
      const el = e.target.closest('[data-item],[data-owned]');
      if (el && !el.contains(e.relatedTarget)) hide();
    });
    dialog.addEventListener('scroll',hide,true);
    dialog.addEventListener('close', () => {
      if (dialog.open) return; // A queued close may follow an immediate reopen.
      clearTimeout(this.navigation);
      hide();
      this.tipButton = null;
      this.world = null;
    });
    dialog.addEventListener('dblclick',e=>{
      const button=e.target.closest('[data-item]');
      if (!button) return;
      clearTimeout(this.navigation);
      const item=equipment[Number(button.dataset.item)];
      if (this.buy(this.world,item.key)) {
        this.ownedSlot=null;
        this.render();
      }
    });
    dialog.addEventListener('click', e => {
      clearTimeout(this.navigation);
      const button = e.target.closest('button');
      if (!button) return;
      if (button.classList.contains('eq-close')) return dialog.close();
      if (button.hasAttribute('data-owned')) {
        this.ownedSlot = Number(button.dataset.owned);
        this.selected = equipment.findIndex(item => item.key === this.world.player.inventory[this.ownedSlot]);
        this.filter = 1;
      } else if (button.hasAttribute('data-sell')) {
        this.sell(this.world, this.ownedSlot);
        this.ownedSlot = null;
      } else if (button.hasAttribute('data-undo')) {
        this.undo(this.world);
        this.ownedSlot = null;
      } else if (button.hasAttribute('data-buy')) {
        this.buy(this.world, equipment[this.selected].key);
        this.ownedSlot = null;
      } else if (button.hasAttribute('data-filter')) {
        this.ownedSlot = null;
        this.filter = Number(button.dataset.filter);
        if (!this.matches(this.selected)) this.selected = equipment.findIndex((_, id) => this.matches(id));
      } else if (button.hasAttribute('data-item')) {
        const id = Number(button.dataset.item);
        if (id === this.selected && this.ownedSlot == null) return;
        const select = () => {
          this.ownedSlot = null;
          this.selected = id;
          if (!this.matches(id)) this.filter = 1;
          this.render();
        };
        // Keep the clicked recipe node mounted until the double-click resolves.
        if (e.detail && button.closest('.eq-details')) {
          if (e.detail === 1) this.navigation = setTimeout(select,360);
        } else select();
        return;
      }
      this.render();
    });
  }

  showTip(button) {
    const equipment=this.catalog;
    const player = this.world.player;
    const owned = button.hasAttribute('data-owned');
    const item = owned ? equipment.find(it=>it.key===player.inventory[button.dataset.owned])
      : equipment[button.dataset.item];
    const {cost,fits,bootLimit,reason} = this.quote(item,player);
    const hint = reason ?? (bootLimit ? 'Boot limit reached' : !fits ? 'Inventory full' : player.gold < cost ? 'Not enough gold' : 'Double-click to buy');
    const tip = this.tip;
    this.tipButton = button;
    tip.innerHTML = `<strong>${item.name}</strong><div>${tierLabel(item)} · ${item.price} G</div>
      ${properties(item)}${owned ? '' : '<footer>'+hint+' · '+cost+' G</footer>'}`;
    tip.hidden=false;
    const box=button.getBoundingClientRect();
    const left=box.left>tip.offsetWidth+12 && box.left>innerWidth/2
      ? box.left-tip.offsetWidth-12 : Math.min(innerWidth-tip.offsetWidth-6,box.right+12);
    tip.style.left=Math.max(6,left)+'px';
    tip.style.top=Math.max(6,Math.min(innerHeight-tip.offsetHeight-6,box.top-10))+'px';
  }

  matches(id) {
    const equipment=this.catalog;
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
    const equipment=this.catalog;
    const player = this.world.player;
    this.lastGold = Math.floor(player.gold);
    this.dialog.querySelector('.eq-gold').textContent = this.lastGold + ' G';
    for (const button of this.dialog.querySelectorAll('[data-item]')) {
      const unaffordable = button.hasAttribute('data-limited') || player.gold < Number(button.dataset.price);
      button.classList.toggle('eq-unaffordable',unaffordable);
    }
    const buy = this.dialog.querySelector('[data-buy]');
    if (!buy.hidden) {
      const quote = this.quote(equipment[this.selected],player);
      buy.disabled = player.gold < quote.cost || !quote.fits;
    }
    if (!this.tip.hidden && this.tipButton) this.showTip(this.tipButton);
    const sell = this.dialog.querySelector('[data-sell]');
    if (sell) {
      const item = equipment.find(item => item.key === player.inventory[this.ownedSlot]);
      sell.textContent = 'Sell · ' + (Math.floor(player.gold + saleValue(item)) - this.lastGold) + ' G';
    }
  }

  render() {
    const equipment=this.catalog;
    this.tip.hidden=true;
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
      return `<button data-owned="${slot}" aria-label="Slot ${slot+1}: ${equipment[id].name}" aria-pressed="${this.ownedSlot === slot}">${equipmentArt(id,equipment)}${key === 'potion' ? ' ×'+slotQuantity(player,slot) : ''}</button>`;
    }).join('') + (owned ? '<button data-sell>Sell</button>' : '');
    root.querySelectorAll('[data-filter]').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.filter) === this.filter));
    const catalog = root.querySelector('.eq-catalog');
    if (this.renderedFilter !== this.filter) {
      this.renderedFilter = this.filter;
      catalog.scrollTop = 0;
      catalog.innerHTML = '<h2>'+ (this.filter === 1 ? 'All equipment' : filters[this.filter][0]) +'</h2>';
      for (let tier = -1; tier <= 3; tier++) {
        const tiles = equipment.map((it,id) => tierOf(it) === tier && this.matches(id) ? tile(equipment,id) : '').join('');
        if (tiles) catalog.insertAdjacentHTML('beforeend','<section><h3><b>'+(roman[tier] || '◇')+'</b>'+(tiers[tier] || 'Consumables')+'</h3><div class="eq-grid">'+tiles+'</div></section>');
      }
      if (!item) catalog.insertAdjacentHTML('beforeend','<p>No equipment in this category yet.</p>');
    }
    catalog.querySelectorAll('[data-item]').forEach(b => b.setAttribute('aria-pressed',Number(b.dataset.item) === this.selected));
    const details = root.querySelector('.eq-details');
    if (this.renderedItem !== this.selected) {
      details.querySelector('.eq-scroll').scrollTop = 0;
      this.renderedItem = this.selected;
    }
    details.querySelector('.eq-scroll').innerHTML = item ? recipe(equipment,this.selected) : '';
    details.querySelector('[data-buy]').hidden = !item;
    const quotes = equipment.map(it=>this.quote(it,player));
    for (const button of root.querySelectorAll('[data-item]')) {
      const {cost,bootLimit,reason} = quotes[button.dataset.item];
      button.toggleAttribute('data-limited',!!(bootLimit||reason));
      button.dataset.price = cost;
      button.querySelector('[data-cost]').textContent = cost+' G';
    }
    if (item) {
      const {cost,fits,bootLimit,reason} = quotes[this.selected];
      details.querySelector('[data-buy]').textContent = reason ?? (bootLimit ? 'Boot limit reached' : fits ? 'Buy · '+cost+' G' : 'Inventory full');
    }
    this.updateGold();
  }
}
