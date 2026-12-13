import { TARGET_TYPES as T } from '../constants.js';

export const BUTCH = {
  id:'butch', name:'Butch', title:'The Dying Fury', role:'Fighter', difficulty:'Medium',
  attackType:'melee', resourceType:'Mana', themeColor:'#ad4623', accentColor:'#ffc675',
  summary:'A twin-axe fighter who tears through armor and fights beyond death.',
  biography:'Butch drives into battle with brutal purpose, wearing down armor until his axes find the weakness beneath. Every exchange feeds his fury, and every retreating enemy gives him another reason to advance. When his rage reaches its peak, even a mortal wound cannot stop him at once. With death already certain, he spends his remaining moments making his enemies pay for every step.',
  stats:{
    radius:25, maxHp:645, hpPerLevel:102, hpRegen:1.6, hpRegenPerLevel:.16,
    maxMana:330, manaPerLevel:38, manaRegen:1.4, manaRegenPerLevel:.14,
    attackDamage:68, adPerLevel:5.6, abilityPower:0, armor:36, armorPerLevel:4.5,
    magicResist:32, mrPerLevel:1.8, attackSpeed:.68, asGrowthPctPerLevel:3,
    attackRange:155, moveSpeed:285, attackWindup:.28, projectileSpeed:0
  },
  ai:{damageType:'physical',skills:{
    Q:{purpose:'engage',collision:'champions',priority:72},
    W:{purpose:'empower',priority:75}, E:{purpose:'engage',priority:68},
    R:{purpose:'protect',priority:90}
  }},
  abilities:{
    P:{slot:'P',id:'armorbreaker',name:'Armorbreaker',duration:4.5,shred:.03,maxStacks:5,
      description:'Attacks reduce the enemy’s Armor. Each hit stacks the reduction and refreshes its duration.'},
    Q:{slot:'Q',id:'thrown_axe',name:'Thrown Axe',targetType:T.DIRECTION,castTime:.3,range:400,
      width:75,projectileRadius:37.5,projectileSpeed:925,maxRank:5,cooldown:[11,10,9,8,7],cost:[40,45,50,55,60],
      damageType:'physical',baseDamage:[40,65,90,115,140],adRatio:.45,empoweredBaseDamage:[55,85,115,145,175],
      empoweredAdRatio:.575,slowPct:.3,slowDuration:1.5,duration:3,refund:3,
      description:'Throws an axe that damages and slows enemies in its path, lodging in the first champion hit. A basic attack rips it free for bonus physical damage and lets Butch throw it again sooner.'},
    W:{slot:'W',id:'go_berserk',name:'Go Berserk',targetType:T.SELF,range:0,castTime:.2,maxRank:5,
      cooldown:[16,15,14,13,12],cost:[60,60,65,65,70],duration:5,speed:[.2,.25,.3,.35,.4],
      description:'Butch enters a frenzy, briefly increasing his Attack Speed.'},
    E:{slot:'E',id:'cutdown',name:'Cutdown',targetType:T.UNIT_ENEMY,castTime:.25,range:155,maxRank:5,
      cooldown:[8,7.5,7,6.5,6],cost:[60,65,70,75,80],damageType:'physical',baseDamage:[65,100,135,170,205],adRatio:.7,
      description:'Strikes a chosen enemy for physical damage and applies on-hit effects. Deals true damage instead against enemies with full Armorbreaker stacks.'},
    R:{slot:'R',id:'devastating_rage',name:'Devastating Rage',targetType:T.SELF,range:0,castTime:.25,maxRank:3,
      cooldown:[100,80,60],cost:[100,100,100],duration:6,speed:.3,drain:[.2,.35,.5],lastStand:5,
      description:'Butch gains Move Speed and heals from damage dealt. If he takes lethal damage during his rage, he keeps fighting briefly before dying, even if he heals.'}
  }
};
