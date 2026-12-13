import { ARIN } from './arin.js';
import { TARGET_TYPES, CHAMPION_ATTACK_RANGES } from '../constants.js';

export const AZZANN = {
  id:'azzann', name:"Az'zann", title:'The Voided Spectre', role:'Assassin', difficulty:'High',
  attackType:'melee',resourceType:'None',themeColor:'#8e65be',accentColor:'#d5bdff',
  summary:'A spectral assassin who glides into melee, drains nearby enemies and possesses enemy champions.',
  biography:'Az’zann is a spectral assassin born from the void between life and oblivion. Gliding across the battlefield with unnatural grace, he tears through reality, erodes the will of those around him, and seizes the bodies of the living as vessels for his malice. Even death offers no true escape, for unless his void stone is destroyed, Az’zann will always return.',
  stats:{...ARIN.stats,attackRange:CHAMPION_ATTACK_RANGES.slayther+3,moveSpeed:290,maxMana:0,manaPerLevel:0,manaRegen:0,manaRegenPerLevel:0},
  abilities:{
    P:{slot:'P',id:'voidwalker',name:'Voidwalker',cooldown:[150],hatchTime:6,fraction:.67, takedownHeal:[.07,.08,.09,.10],
      description:'Champion kills and assists restore a portion of his missing health. On death, a destructible void stone forms at his body. If it survives, he revives there with a portion of his maximum health.'},
    Q:{slot:'Q',id:'abyssal_shift',name:'Abyssal Shift',targetType:TARGET_TYPES.POINT,maxRank:5,range:275,radius:215,castTime:.45,
      cooldown:[12,10.5,9,7.5,6],cost:[0,0,0,0,0],damageType:'magic',baseDamage:[65,100,135,170,205],apRatio:.75,
      description:'Blinks to the chosen location, dealing magic damage to enemies around his arrival.'},
    W:{slot:'W',id:'fear_beyond_death',name:'Fear Beyond Death',targetType:TARGET_TYPES.SELF,maxRank:5,radius:215,castTime:0,
      cooldown:[2.5,2.5,2.5,2.5,2.5],cost:[0,0,0,0,0],damageType:'magic',drainInterval:2,drainRatio:.005,baseDamage:[15,25,35,45,55],healthRatio:[.02,.02,.025,.025,.03],
      description:'Toggle an aura that drains his health and deals magic damage based on each nearby enemy’s maximum health. It shuts off at low health.'},
    E:{slot:'E',id:'singularity_blast',name:'Singularity Blast',targetType:TARGET_TYPES.DIRECTION,maxRank:5,range:300,halfAngle:Math.PI/4,
      slowPct:.3,castTime:.4,cooldown:[10.5,9,7.5,6,4.5],cost:[0,0,0,0,0],damageType:'magic',baseDamage:[70,110,150,190,230],apRatio:[.75,.75,.8,.8,.85],
      description:'Sweeps a cone in front of him, dealing magic damage and slowing enemies hit.'},
    R:{slot:'R',id:'dark_possession',name:'Dark Possession',targetType:TARGET_TYPES.UNIT_ENEMY_CHAMPION,maxRank:3,range:325,castTime:.65,
      cooldown:[120,105,90],cost:[0,0,0],damageType:'magic',baseDamage:[120,240,360],missingRatio:[.075,.1,.125],
      description:'Takes control of an enemy champion and turns its basic attacks against its allies. On exit he appears at the cursor and deals magic damage based on the vessel’s missing health.'}
  }
};
