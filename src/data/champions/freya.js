import { ANNALITA } from './annalita.js';
import { TARGET_TYPES as T } from '../constants.js';

export const FREYA = {
  id:'freya', name:'Freya', title:'Eye of the Inferno', role:'Mage', difficulty:'Medium',
  attackType:'ranged', resourceType:'Mana', themeColor:'#ef7039', accentColor:'#ffcb88',
  stats:{...ANNALITA.stats},
  summary:'Ignites enemies, then punishes burning targets with explosive bolts and slowing eruptions.',
  biography:'Freya commands fire with a precision as unsettling as its fury. Across scorched ground, her embers cling to fleeing enemies while molten fractures slow their retreat. At the heart of her own relentless bombardment, she draws protection from the flames that consume her foes. Those who mistake her composure for restraint learn how quickly a single spark becomes a catastrophe.',
  ai:{damageType:'magic', skills:{
    Q:{purpose:'poke',collision:'first',priority:68}, W:{purpose:'zone',priority:65},
    E:{purpose:'protect',priority:72}, R:{purpose:'zone',priority:78}
  }},
  abilities:{
    P:{slot:'P',id:'infernal_blaze',name:'Infernal Blaze',baseDamage:6,perLevel:3,apRatio:.025,duration:4,
      description:'Damaging spells ignite enemies, dealing magic damage over time. Further hits refresh the burn.'},
    Q:{slot:'Q',id:'firebolt',name:'Firebolt',targetType:T.DIRECTION,maxRank:5,range:300,blastRadius:155,
      projectileSpeed:975,projectileRadius:12,castTime:.3,cooldown:[8,7.5,7,6.5,6],cost:[65,70,75,80,85],
      damageType:'magic',baseDamage:[80,120,160,200,240],apRatio:.6,
      description:'Fires a bolt that deals magic damage to the first enemy hit. A burning target spreads the blast to nearby enemies.'},
    W:{slot:'W',id:'volcanic_rupture',name:'Volcanic Rupture',targetType:T.POINT,maxRank:5,range:315,radius:155,
      castTime:.75,cooldown:[10,9.5,9,8.5,8],cost:[70,75,80,85,90],slowPct:.3,slowDuration:1.5,
      damageType:'magic',baseDamage:[70,105,140,175,210],apRatio:.675,
      description:'Erupts at the chosen location, dealing area magic damage and slowing enemies already on fire.'},
    E:{slot:'E',id:'molten_shield',name:'Molten Shield',targetType:T.SELF,maxRank:5,castTime:.2,
      cooldown:[16,15,14,13,12],cost:[55,60,65,70,75],reduction:[.15,.2,.25,.3,.35],duration:3,
      description:'Wraps Freya in molten armor, reducing incoming magic damage.'},
    R:{slot:'R',id:'pyromanic_field',name:'Pyromanic Field',targetType:T.POINT,maxRank:3,range:325,radius:275,
      castTime:.7,cooldown:[100,85,70],cost:[120,120,120],duration:5,shieldDuration:3,
      damageType:'magic',baseDamage:[45,90,135],apRatio:.15,baseShield:[25,50,75],shieldApRatio:.1,
      description:'Repeatedly bombards an area with magic damage. Each strike shields Freya if she stands inside.'}
  }
};
