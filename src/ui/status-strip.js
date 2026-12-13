import { RUNES, runeRemaining } from '../data/runes.js';
import { runeTime } from './rune-hud.js';
import { runeIcon } from './rune-picker.js';
import { getAbilityIcon } from '../../assets/icons/ability-icons.js';
import { equipment } from '../data/equipment.js';
import { activeGuard } from '../engine/combat.js';
import { CONTROL_TYPES } from '../engine/status-effects.js';
import { equipmentArt } from './equipment-shop.js';

const itemIds = new Map(equipment.map((item,i)=>[item.key,i]));
const hostile = new Set([...CONTROL_TYPES, 'armorShred','frostbite','toxin','infernalBlaze',
  'impaled','lastStand','blight','kunaiMark','revealed','conviction','verdict','possessed','seeking','lockOn','chainPull','tranceBreak']);
const items = {
  kindleShield:'dawnbeacon', redfangShield:'redfang', breakawayShield:'veilwing',
  redfang:'redfang', crosswind:'stormchoir', slipstream:'twinwake', briarSnare:'briarwheel',
  breakaway:'veilwing', borrowedTime:'hourglass', potion:'potion', manaRegen:'amore'
};
const slots = {
  frostbite:'P', frostbiteImmunity:'P', toxin:'P', infernalBlaze:'P', flourish:'P', soulflame:'P',
  conviction:'P', fervor:'P', spellproof:'P', contract:'P', fortified:'P',
  impaled:'Q', thrown_axe:'Q', berserk:'W', rage:'R', lastStand:'R',
  blight:'Q', kunaiMark:'Q', dark_kunai:'Q', seeking:'Q', spearhook:'Q', reeled:'Q', fear:'Q',
  wardArmor:'W', slaytherW:'W', retorquere:'W', polymorph:'W', gloryShield:'W', revealed:'W',
  chainPull:'W', kama:'W', spiritGuard:'W', tremor:'W', voidAura:'W',
  armorShred:'E', reevaE:'E', reciprocate:'E', magicShield:'E', moltenShield:'E', frenzy:'E',
  lockOn:'E', phantom:'E', anchored:'E',
  possession:'R', possessed:'R', ascension:'R', stasis:'R', airborne:'R', stormLanding:'R',
  ccImmune:'R', fieldShield:'R', duet:'R', tempoSpeed:'R', tempo:'R', tempoShot:'R',
  verdict:'R', taunt:'R', vanguardGuard:'R'
};
function skillSlot(e, source) {
  if (source?.championId==='butch' && e.type==='armorShred') return 'P';
  if (slots[e.type] || slots[e.tag]) return slots[e.type] || slots[e.tag];
  if (e.type==='stun') return 'Q';
  if (e.type==='root') return {annalita:'Q',reeva:'W',lucius:'E'}[source?.championId];
  if (e.type==='slow' || e.type==='msBonus') {
    if (source?.championId==='annalita') return e.tag==='annalita_q_slow'?'Q':'W';
    if (source?.championId==='lucius') return 'Q';
    if (['reeva','freya'].includes(source?.championId)) return 'W';
    return 'E';
  }
}

const pct = n => Math.round(n*1000)/10+'%';
const titles = {
  runeResolve:'Hold Fast', runePursuit:'Pursuit', rapidChain:'Rapid Fire',
  slow:'Slowed', msBonus:'Move Speed', stun:'Stunned', root:'Rooted', fear:'Terrified',
  airborne:'Airborne', stasis:'Frozen', taunt:'Taunted', polymorph:'Polymorphed', reeled:'Pulled',
  lastStand:'Death deferred', impaled:'Impaled',
  chainPull:'Pulled', armorShred:'Armor reduced', revealed:'Revealed', ccImmune:'Control immunity',
  frostbiteImmunity:'Frostbite immunity', seeking:'Marked', lockOn:'Locked on', possessed:'Possessed',
  conviction:'Conviction', verdict:'Verdict of Soul', soulflame:'Soulflame', flourish:'Flourish',
  wardArmor:'Bonus Armor', tempoSpeed:'Attack Speed', tempoShot:'Bolster Shot', anchored:'Blade anchored',
  potion:'Health regeneration', manaRegen:'Mana regeneration', guard:'Stand Guard'
};
const details = {
  ironclad:()=>'+15 Armor and Magic Resist. Deals magic damage nearby on expiry.',
  bloodPact:e=>'Deal '+e.stacks+'% more damage to champions.'+(e.stacks===5?' Heal from champion damage.':''),
  wayfarer:()=>'+25% Move Speed and 40% slow resistance.',
  siegeReady:()=>'Your next attack against the charged turret deals bonus physical damage.',
  rapidFire:()=>'+30% Attack Speed. Takedowns refresh the duration.',
  rapidChain:e=>e.stacks+' of 3 attacks on the same champion within 6 seconds.',
  tranceBreak:()=>'Your damage is reduced by 12%.',
  runeResolve:()=>'+5% Armor and Magic Resist.',
  runePursuit:()=>'Your next basic attack deals 9% more damage.',
  gamechanger:()=>'+10 Move Speed, Armor and Ability Power.',
  finisherStacks:e=>'Finisher deals '+2*e.stacks+' additional damage.',
  slow:e=>'Move speed reduced by '+pct(e.pct)+'.',
  msBonus:e=>'Move speed increased by '+pct(e.pct)+'.',
  tempoSpeed:e=>'Attack speed increased by '+pct(e.pct)+'.',
  lastStand:()=>'Butch will die when this timer expires, even if healed.',
  impaled:()=>'Butch’s next basic attack tears out the axe for additional damage.',
  berserk:e=>'Attack Speed increased by '+pct(e.pct)+'.',
  rage:e=>'Move Speed increased by '+pct(e.pct)+'. Heal for '+pct(e.drain)+' of damage dealt.',
  armorShred:e=>'Armor reduced by '+pct(e.pct)+'.',
  wardArmor:e=>'Grants '+Math.round(e.value)+' Armor.',
  frostbite:e=>'Healing reduced by '+pct(e.healReduction)+'.'+(e.isUnstable?' The next ice spell is empowered.':''),
  frostbiteImmunity:()=>'Frostbite cannot be reapplied.',
  toxin:e=>'Taking '+Math.round(e.dpsPerStack*e.stacks*10)/10+' true damage per second.',
  infernalBlaze:e=>'Burning for '+Math.round(e.damage)+' magic damage per second.',
  stun:()=>'Cannot move, attack or cast spells.', root:()=>'Cannot move or dash.',
  airborne:()=>'Knocked into the air. Slowed on landing.', stasis:()=>'Cannot act or be targeted.',
  fear:()=>'Forced to flee from the caster.', taunt:()=>'Forced to attack the caster.',
  polymorph:e=>'Cannot attack or cast spells. Magic Resist reduced by '+pct(e.pct)+'.',
  revealed:()=>'Visible to the opposing team.', ccImmune:()=>'Immune to crowd control.',
  blight:()=>'An attack from the caster or an allied champion detonates this mark.',
  kunaiMark:()=>'The caster’s next hit detonates the mark for bonus magic damage.',
  frenzy:e=>e.charges+' empowered hits left. The final hit slows the target.',
  conviction:e=>'Executed below '+Number(e.threshold.toFixed(1))+' Health.',
  verdict:()=>'Conviction builds twice as fast and cannot expire during the mark.',
  soulflame:()=>'Increased attack range. Attacks and Horizon Shear deal bonus true damage.',
  seeking:()=>'The caster’s next attack against you gains Bolster Shot.',
  lockOn:()=>'The caster is aiming a shot at you. Move out of range to break the lock.',
  tempoShot:()=>'Your next attack gains bonus damage and range.',
  possessed:()=>'The caster controls your movement and attacks.',
  anchored:()=>'Recast to dash to the blade. Horizon Shear sweeps in a circle during the dash.',
  phantom:()=>'Recast to swap places with your shadow.',
  contract:()=>'Your next attack deals bonus magic damage.',
  fortified:e=>(4-e.stacks)+' more hits until a fortified strike.',
  potion:()=>'Restores 15 Health per second.', manaRegen:()=>'Restores 1 Mana per second.',
  guard:e=>'Reduces incoming '+e.kind+' damage from enemy champions by '+pct(e.pct)+'.',
  invisible:()=>'Hidden from enemy sight.'
};

// Include states whose lifetime belongs to a champion or item rather than effects[].
export function playerStatuses(world) {
  const p=world.player, now=world.elapsedTime;
  const list=[];
  // Minor cooldowns persist through death and are separate from any active buff.
  const page=p?.runes;
  if (page) for (const path of [page.primary,page.secondary]) {
    RUNES[path].minors.forEach(([id,name,text],index)=>{
      if (!page.active[id]) return;
      const remaining=runeRemaining(page,id,now);
      if (remaining) list.push({
        key:'runeCooldown/'+id, type:'runeCooldown', minor:id, rune:path, negative:true,
        title:name, source:p.name+' · Self', detail:text, remaining,
        origin:RUNES[path].name+' · Cooldown', numeral:['I','II','III'][index],
        count:runeTime(remaining,1)
      });
    });
  }
  if (!p?.alive) return list;
  function add(e) {
    if (e.remaining<=0) return;
    const negative=hostile.has(e.type);
    const source=e.sourceId ? world.findUnitById(e.sourceId) : negative ? null : p;
    const item=e.item ?? items[e.tag] ?? items[e.type];
    const itemId=itemIds.get(item);
    const slot=item ? null : skillSlot(e,source);
    const ability=source?.def?.abilities[slot];
    const origin=RUNES[e.rune] ?? equipment[itemId] ?? ability;
    const title=e.isUnstable ? 'Unstable Frostbite' : titles[e.type] ?? origin?.passiveName ??
      origin?.name ?? e.type.replace(/([A-Z])/g,' $1').replace(/^./,s=>s.toUpperCase());
    const detail=details[e.type]?.(e) ?? (e.amount!=null ?
      'Absorbs '+Math.ceil(e.amount)+(e.shieldAgainst==='magic'?' magic':'')+' damage.' :
      ability?.description ?? origin?.text ?? '');
    const who=source ? source.name+' · '+(source===p?'Self':source.team===p.team?'Ally':'Enemy') : 'Unknown source';
    list.push({
      key:[e.type,e.tag,source?.id,item,slot].join('/'), type:e.type, negative, title, detail,
      rune:e.rune, source:who, origin:origin?.name, itemId, icon:getAbilityIcon(source?.championId,slot),
      count:e.stacks ?? e.charges, remaining:e.remaining
    });
  }
  for (const e of p.effects) add(e);
  if (p.runes?.siegeTarget) add({type:'siegeReady',rune:'siege'});
  if (p.runes?.primed) add({type:'runePursuit',rune:'finisher'});
  if (p.runes?.charges) add({type:'finisherStacks',rune:'finisher',stacks:p.runes.charges});
  const chain=p.runes?.chain?.times.filter(t=>t+6>now);
  if (chain?.length) add({type:'rapidChain',rune:'rapid',stacks:chain.length,remaining:chain[0]+6-now});
  if (p.potionUntil>now) add({type:'potion',remaining:p.potionUntil-now});
  if (p.manaRegenUntil>now) add({type:'manaRegen',remaining:p.manaRegenUntil-now});
  if (p.chainPull) add({type:'chainPull',...p.chainPull});
  if (p.spiritGuard) add({type:'spiritGuard',remaining:p.spiritGuard.end-now});
  if (p.lastStand) add({type:'lastStand',sourceId:p.id,remaining:p.lastStand.end-now});
  if (p.ascension) add({type:'ascension',remaining:p.ascension.end-now});
  if (p.contractReady) add({type:'contract'});
  if (p.fortifiedHits) add({type:'fortified',stacks:p.fortifiedHits});
  if (p.auraNext) add({type:'voidAura'});
  if (p.tempoShot) add({type:'tempoShot'});
  if (p.phantom) add({type:'phantom'});
  if (p.thrownBlade?.anchored) add({type:'anchored',remaining:p.thrownBlade.end-now});
  if (p.possession) add({type:'possession',remaining:p.possession.until-now});
  if (p.controllerId) add({type:'possessed',sourceId:p.controllerId,
    remaining:world.findUnitById(p.controllerId)?.possession?.until-now});
  if (p.verdict) add({type:'verdict',sourceId:p.verdict.id,remaining:p.verdict.end-now});
  for (const id in p.conviction) add({type:'conviction',sourceId:id,threshold:p.conviction[id],
    remaining:p.convictionEnds[id]-now});
  for (const c of world.champions) {
    if (c.championId!=='lesley' || c.team===p.team) continue;
    if (c.markedTarget===p.id) add({type:'seeking',sourceId:c.id,remaining:c.markedUntil-now});
    if (c.pendingAction?.slot==='E' && c.pendingAction.payload?.targetId===p.id)
      add({type:'lockOn',sourceId:c.id,remaining:c.pendingAction.releaseAt-now});
  }
  const physical=activeGuard(world,p,'physical'), magic=activeGuard(world,p,'magic');
  const same=physical && physical.item===magic?.item && physical.sourceId===magic.sourceId;
  if (physical) add({type:'guard',...physical,kind:same?'physical and magic':'physical'});
  if (magic && !same) add({type:'guard',...magic,kind:'magic'});
  return list;
}

// A stable node per effect keeps keyboard focus and hover intact during refreshes.
export class StatusStrip {
  constructor(root) {
    this.groups=[root.querySelector('.hud-buffs'),root.querySelector('.hud-debuffs')];
    this.nodes=new Map();
  }

  clear() {
    for (const group of this.groups) group.replaceChildren();
    this.nodes.clear();
  }

  update(world) {
    const current=playerStatuses(world);
    for (const [key,node] of this.nodes) {
      if (!current.some(e=>e.key===key)) {
        node.remove();
        this.nodes.delete(key);
      }
    }
    for (const e of current) {
      let node=this.nodes.get(e.key);
      if (!node) {
        node=document.createElement('span');
        node.className='hud-status';
        node.tabIndex=0;
        node.dataset.effect=e.type;
        if (e.minor) {
          node.dataset.minor=e.minor;
          node.dataset.numeral=e.numeral;
        }
        node.setAttribute('role','img');
        node.innerHTML='<b></b><span class="hud-status-tip" role="tooltip"><strong></strong><small></small><span></span><em></em></span>';
        if (e.rune) node.insertAdjacentHTML('afterbegin',runeIcon(e.rune));
        else if (e.itemId!=null) node.insertAdjacentHTML('afterbegin',equipmentArt(e.itemId));
        else if (e.icon) {
          const icon=document.createElement('img');
          icon.alt='';
          icon.src=e.icon;
          node.prepend(icon);
        } else node.prepend(document.createTextNode(e.negative?'−':'+'));
        this.groups[Number(e.negative)].append(node);
        this.nodes.set(e.key,node);
      }
      const time=Number.isFinite(e.remaining)?runeTime(e.remaining,Infinity)+'s':'';
      const summary=[e.title,e.origin!==e.title && e.origin,e.source,e.detail,e.count,time].filter(Boolean).join(' · ');
      if (node.getAttribute('aria-label')===summary) continue;
      node.setAttribute('aria-label',summary);
      const tip=node.lastElementChild;
      const set=(element,text)=>{if(element.textContent!==text)element.textContent=text;};
      set(tip.previousElementSibling,String(e.count ?? ''));
      set(tip.children[0],e.title);
      set(tip.children[1],e.source);
      set(tip.children[2],e.detail);
      set(tip.children[3],[e.origin!==e.title && e.origin,time].filter(Boolean).join('  ·  '));
    }
  }
}
