import { CHAMPION_ATTACK_RANGES, TARGET_TYPES } from '../constants.js';

export const VEROSA = {
  id:'verosa', name:'Verosa', title:'The Radiant Vanguard', role:'Tank', difficulty:'Medium',
  attackType:'melee', resourceType:'Mana', themeColor:'#d9af58', accentColor:'#fff2bf',
  summary:'A shield-bearing vanguard who protects her allies by drawing enemies into close combat.',
  stats:{radius:25,maxHp:690,hpPerLevel:108,hpRegen:1.7,hpRegenPerLevel:.17,maxMana:390,manaPerLevel:45,
    manaRegen:1.6,manaRegenPerLevel:.16,attackDamage:59,adPerLevel:3,abilityPower:0,armor:36,armorPerLevel:4.4,
    magicResist:32,mrPerLevel:1.8,attackSpeed:.66,asGrowthPctPerLevel:2,attackRange:CHAMPION_ATTACK_RANGES.slayther,
    moveSpeed:280,attackWindup:.28,projectileSpeed:0},
  abilities:{
    P:{slot:'P',id:'righteous_fervor',name:'Righteous Fervor',cooldown:[40,35,30,25],duration:3,fraction:.35,
      description:'Casting a spell raises an aura that deflects part of incoming damage back at each attacker as magic damage.'},
    Q:{slot:'Q',id:'guardians_rebuke',name:"Guardian's Rebuke",targetType:TARGET_TYPES.UNIT_ENEMY,range:155,castTime:.25,maxRank:5,
      cooldown:[9,8.5,8,7.5,7],cost:[65,70,75,80,85],damageType:'magic',baseDamage:[70,105,140,175,210],apRatio:.5,
      description:'Bashes a chosen enemy with her shield, dealing magic damage and stunning the target.'},
    W:{slot:'W',id:'shield_of_glory',name:'Shield of Glory',targetType:TARGET_TYPES.SELF,range:0,castTime:.15,maxRank:5,
      cooldown:[14,13,12,11,10],cost:[80,85,90,95,100],armorBonus:[.1,.15,.2,.25,.3],baseShield:[45,70,95,120,145],shieldApRatio:.25,healthRatio:.05,
      description:'Passively increases Armor. Activate to shield Verosa against incoming damage.'},
    E:{slot:'E',id:'bladesweep',name:'Bladesweep',targetType:TARGET_TYPES.DIRECTION,range:225,castTime:.3,maxRank:5,
      cooldown:[11,10,9,8,7],cost:[65,70,75,80,85],damageType:'magic',baseDamage:[60,90,120,150,180],apRatio:.575,
      arcDegrees:150,slowPct:.3,baseHeal:[10,15,20,25,30],healApRatio:.01,healHealthRatio:.02,
      description:'Sweeps her blade in a wide frontal arc, dealing magic damage and slowing enemies. Each enemy champion struck restores Health.'},
    R:{slot:'R',id:'valiant_vanguard',name:'Valiant Vanguard',targetType:TARGET_TYPES.SELF,range:0,radius:300,castTime:1.5,maxRank:3,
      cooldown:[100,95,70],cost:[100,100,100],damageType:'magic',baseDamage:[125,250,375],apRatio:.6,reduction:[.2,.3,.4],duration:2,
      description:'Channels a radiant blast around herself, dealing magic damage and taunting enemies. Verosa gains damage reduction.'}
  }
};
