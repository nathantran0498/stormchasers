import { CHAMPION_ATTACK_RANGES, TARGET_TYPES } from '../constants.js';

export const MEIKO = {
  ai:{damageType:'physical',skills:{Q:{purpose:'poke',collision:'pierce',priority:73},W:{purpose:'protect',priority:38},R:{purpose:'engage',priority:74}}},
  id:'meiko', name:'Meiko', title:'The Soul Adjudicator', role:'Fighter', roles:['Fighter','Assassin'],
  difficulty:'Hard', attackType:'melee', resourceType:'None', themeColor:'#485789', accentColor:'#c0dafa',
  summary:'A twin-blade duelist who builds Conviction and pursues enemies with her second sword.',
  biography:'Branded as both hero and murderer, Meiko abandoned the order she once served after witnessing justice twisted by corruption. Now she follows only her own conviction, hunting those she deems beyond redemption. With every soul she judges, her cursed twin blades blaze brighter, carrying the burden of countless executions she can never forget.',
  stats:{radius:23,maxHp:635,hpPerLevel:98,hpRegen:1.6,hpRegenPerLevel:.15,maxMana:0,manaPerLevel:0,
    manaRegen:0,manaRegenPerLevel:0,attackDamage:62,adPerLevel:3.3,abilityPower:0,armor:33,armorPerLevel:4,
    magicResist:30,mrPerLevel:1.6,attackSpeed:.71,asGrowthPctPerLevel:2.5,attackRange:CHAMPION_ATTACK_RANGES.slayther+5,
    moveSpeed:295,attackWindup:.24,projectileSpeed:0},
  abilities:{
    P:{slot:'P',id:'twin_blade_destiny',name:'Twin-Blade Destiny',fraction:.05,convictionDuration:5,duration:6,bonusRange:30,
      baseDamage:6,perLevel:3,adRatio:.025,damageType:'true',
      description:'Attacks and damaging abilities build Conviction on enemy champions and refresh its duration. Falling below this threshold executes them and grants Soulflame, increasing attack range and adding true damage to attacks.'},
    Q:{slot:'Q',id:'horizon_shear',name:'Horizon Shear',targetType:TARGET_TYPES.DIRECTION,range:200,width:65,castTime:.2,maxRank:5,
      cost:[0,0,0,0,0],cooldown:[6,5.5,5,4.5,4],damageType:'physical',baseDamage:[20,40,60,80,100],adRatio:[1.05,1.075,1.1,1.125,1.15],
      description:'Thrusts forward for physical damage in a line. Hitting a champion lets Meiko thrust again sooner. During Reeling Will’s dash, sweeps in a circle instead. Both forms apply on-hit effects to each enemy struck.'},
    W:{slot:'W',id:'spirit_guard',name:'Spirit Guard',targetType:TARGET_TYPES.SELF,range:0,castTime:0,maxRank:5,
      cost:[0,0,0,0,0],cooldown:[23,22,21,20,19],duration:3,minDuration:1.5,reduction:[.4,.45,.5,.55,.6],
      description:'Holds a defensive stance that reduces incoming physical and magic damage. Meiko cannot act while guarding. Recast after a short delay to end the stance.'},
    E:{slot:'E',id:'reeling_will',name:'Reeling Will',targetType:TARGET_TYPES.POINT,range:400,width:65,castTime:.3,maxRank:5,
      speed:900,dashSpeed:1000,dashWindup:.2,sweepRadius:225,duration:6,slowPct:.3,slowDuration:1.5,
      cost:[0,0,0,0,0],cooldown:[14,13.5,13,12.5,12],damageType:'physical',baseDamage:[50,75,100,125,150],adRatio:.7,
      description:'Throws the second blade through enemies, dealing physical damage and slowing them. Recast to dash to the anchored blade.'},
    R:{slot:'R',id:'verdict_of_soul',name:'Verdict of Soul',targetType:TARGET_TYPES.UNIT_ENEMY_CHAMPION,range:400,castTime:.3,maxRank:3,
      cost:[0,0,0],cooldown:[90,75,60],duration:8,soulDuration:10,
      description:'Marks an enemy champion, doubling Conviction gained and preventing it from expiring while marked. If they die while marked, Meiko gains an extended Soulflame.'}
  }
};
