import { RUNES, runeAmount, runeRemaining } from '../data/runes.js';
import { runeIcon } from './rune-picker.js';

// Round up to avoid displaying zero before the frame that unlocks the rune.
export function runeTime(left,decimalBelow=10) {
  return left>=decimalBelow ? String(Math.ceil(left-1e-9)) : (Math.ceil((left-1e-9)*10)/10).toFixed(1);
}
const setText = (node,text)=>{ if (node.textContent!==text) node.textContent=text; };

// Tab shares only the draft. Never render enemy counters or cooldowns here.
export function runePair(page,live=false) {
  if (!page) return '';
  return [page.primary,page.secondary].map((key,index)=>{
    const rune=RUNES[key], side=index?'Secondary':'Primary';
    const bonuses=rune.minors.filter(([id])=>page.active[id]);
    const bonusRows=bonuses.map(([id,name,text])=>{
      const numeral=['I','II','III'][rune.minors.findIndex(([minor])=>minor===id)];
      const current=live ? `<em data-bonus="${id}"></em>` : '';
      return `<span class="rune-bonus"><b>${numeral} · ${name}</b> ${text}${current}</span>`;
    });
    return `<span class="match-rune" data-rune="${key}" tabindex="0" role="img"
      aria-label="${side} · ${rune.name} · ${bonuses.map(b=>b[1]).join(', ')}" style="--accent:${rune.color}">
      ${runeIcon(key)}
      ${live?'<b class="rune-clock"></b><b class="rune-count"></b>':''}
      <span class="rune-tip" role="tooltip">
        <small>${side} · ${rune.cooldown?rune.cooldown+'s cooldown':'No cooldown'}</small>
        <strong>${rune.name}</strong>
        ${live?'<b class="rune-now"></b>':''}
        <span>${rune.text}</span>
        ${bonusRows.join('')}
      </span>
    </span>`;
  }).join('');
}

// Counts represent the most advanced live chain on a single target.
function progress(key,p,now) {
  const r=p.runes;
  switch (key) {
    case 'finisher': return r.charges;
    case 'blood': return p.effects.find(e=>e.type==='bloodPact')?.stacks ?? 0;
    case 'rapid': return r.chain?.times.filter(t=>now-t<=6).length ?? 0;
    case 'echo': return Number(Object.values(r.echoHits ?? {}).some(hit=>now-hit.time<=4));
    case 'wayfarer': return Math.max(0,...Object.values(r.wayHits ?? {}).map(hit=>hit.times.filter(t=>now-t<=4).length));
    default: return 0;
  }
}

export function runeSnapshot(key,p,stats,now) {
  const left=runeRemaining(p.runes,key,now);
  const count=progress(key,p,now);
  const amount=Math.round(runeAmount[key]?.(p,stats) ?? 0);
  const effect=p.effects.find(e=>e.rune===key && e.sourceId===p.id && e.type!=='runeResolve');
  const state=left ? runeTime(left)+'s left' : RUNES[key].cooldown ? 'Ready' : '';
  let value;
  switch (key) {
    case 'finisher':
      value=amount+(stats.abilityPower>stats.attackDamage?' magic':' physical')+' damage · '+count+(count===1?' charge':' charges');
      break;
    case 'rapid': value=effect?'+30% Attack Speed':count+'/3 attacks'; break;
    case 'wayfarer': value=effect?'+25% Move Speed':count+'/3 hits'; break;
    case 'echo': value=amount+' magic damage · '+count+'/2 abilities'; break;
    case 'iron': value=amount+' magic damage'; break;
    case 'blood': value=count+'/5 stacks · +'+count+'% damage'+(count===5?' · '+(p.def.attackType==='ranged'?2.5:5)+'% healing':''); break;
    case 'changer': value=amount+' base healing'; break;
    case 'oath': value=amount+' base shield'; break;
    case 'trance': value='−12% enemy damage for 3s'; break;
    case 'siege': {
      const charge=p.runes.siegeTarget?'Charged':p.runes.charging?runeTime(Math.max(0,3-(now-p.runes.charging.start)))+'s to charge':'';
      value=amount+' physical damage'+(charge?' · '+charge:'');
      break;
    }
  }
  const active=effect && 'Active '+runeTime(effect.remaining)+'s';
  return {count,clock:left?runeTime(left):'',summary:[state,active,value].filter(Boolean).join(' · ')};
}

function bonusState(id,p,stats,now) {
  const left=runeRemaining(p.runes,id,now);
  if (left) return runeTime(left)+'s left';
  switch (id) {
    case 'sustain': return Math.round(runeAmount.sustain(p,stats))+' base healing';
    case 'clarity': return Math.round(runeAmount.clarity(p,stats))+' Mana';
    case 'vitality': return '+'+(15+7*(p.level-1))+' Health';
    case 'bounty': return p.cs%4+'/4 minions';
    case 'adaptive': return stats.abilityPower>stats.attackDamage?'+12 AP':'+8 AD';
    case 'pursuit': return p.runes.primed?'Primed':'Ready';
    case 'resolve': case 'impact': return 'Ready';
    case 'roam': return p.runes.combatUntil>now?runeTime(p.runes.combatUntil-now)+'s left':'Active';
    case 'defy': return p.hp<stats.maxHp*.4?'Active':'Inactive';
    default: return '';
  }
}

export class RuneHud {
  constructor(root) {
    this.root=root;
    this.clear();
  }
  clear() {
    this.page=null;
    this.nodes=[];
    this.root.replaceChildren();
  }
  update(p,stats,now) {
    if (!p.runes) {
      if (this.page) this.clear();
      return;
    }
    if (this.page!==p.runes) {
      this.page=p.runes;
      this.root.innerHTML=runePair(p.runes,true);
      this.nodes=Array.from(this.root.children,node=>({
        key:node.dataset.rune, clock:node.querySelector('.rune-clock'), count:node.querySelector('.rune-count'),
        summary:node.querySelector('.rune-now'), bonuses:node.querySelectorAll('[data-bonus]')
      }));
    }
    for (const node of this.nodes) {
      const {count,clock,summary}=runeSnapshot(node.key,p,stats,now);
      setText(node.clock,clock);
      setText(node.count,count?String(count):'');
      setText(node.summary,summary);
      for (const bonus of node.bonuses) setText(bonus,bonusState(bonus.dataset.bonus,p,stats,now));
    }
  }
}
