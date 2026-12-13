import { CHAMPION_ATTACK_RANGES, TARGET_TYPES } from '../constants.js';

export const CIARA = {
  ai: { build: 'duelist' },
  id:'ciara',name:'Ciara',title:'The Crimson Virtuoso',role:'Fighter',difficulty:'Hard',
  attackType:'melee',resourceType:'Mana',themeColor:'#af3649',accentColor:'#f8c1ad',
  summary:'A precise duelist who controls the tempo with lunges, rapid thrusts, and a directional parry.',
  stats:{radius:23,maxHp:635,hpPerLevel:98,hpRegen:1.6,hpRegenPerLevel:.15,maxMana:340,manaPerLevel:40,
    manaRegen:1.6,manaRegenPerLevel:.15,attackDamage:62,adPerLevel:3.3,abilityPower:0,armor:33,armorPerLevel:4,
    magicResist:30,mrPerLevel:1.6,attackSpeed:.71,asGrowthPctPerLevel:2.5,attackRange:CHAMPION_ATTACK_RANGES.slayther+5,
    moveSpeed:285,attackWindup:.24,projectileSpeed:0},
  abilities:{
    P:{slot:'P',id:'flourishing_steel',name:'Flourishing Steel',duration:4,maxStacks:4,
      description:'Basic attacks and Fencing Dash build Flourish. Both deal bonus true damage based on existing stacks.'},
    Q:{slot:'Q',id:'fencing_dash',name:'Fencing Dash',targetType:TARGET_TYPES.POINT,range:240,radius:120,castTime:.14,maxRank:5,
      cost:[35,35,40,40,45],cooldown:[8,7,6,5,4],damageType:'physical',baseDamage:[20,35,50,65,80],adRatio:[1.05,1.075,1.1,1.125,1.15],
      description:'Dashes and stabs a nearby enemy at the destination, prioritizing champions and then wounded enemies. The stab applies on-hit effects. Hitting a champion lets her dash again sooner.'},
    W:{slot:'W',id:'retorquere',name:'Retorquere',targetType:TARGET_TYPES.DIRECTION,range:160,castTime:0,maxRank:5,
      cooldown:[26,24.5,23,21.5,20],cost:[80,85,90,95,100],duration:.75,adRatio:[1.05,1.1,1.15,1.2,1.25],damageType:'physical',
      description:'Parries damage from the chosen direction. Blocking hard crowd control from an enemy in melee range triggers a physical riposte.'},
    E:{slot:'E',id:'frenzied_strike',name:'Frenzied Strike',targetType:TARGET_TYPES.SELF,range:0,castTime:.1,maxRank:5,
      cost:[40,40,45,45,50],cooldown:[10,9.5,9,8.5,8],duration:6,asBonus:[.3,.35,.4,.45,.5],baseDamage:[40,60,80,100,120],adRatio:.15,damageType:'physical',slowPct:.3,
      description:'Accelerates her next basic attacks and adds physical damage. The final thrust slows its target.'},
    R:{slot:'R',id:'final_duet',name:'Final Duet',targetType:TARGET_TYPES.SELF,range:0,radius:275,castTime:.55,maxRank:3,
      cost:[100,100,100],cooldown:[90,75,60],duration:[6,7,8],inside:[.25,.5,.75],outside:[.4,.7,1],
      description:'Establishes a dueling circle. Inside it, Ciara takes reduced damage, with stronger protection against enemies attacking from outside.'}
  }
};
