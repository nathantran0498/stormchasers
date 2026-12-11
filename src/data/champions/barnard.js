import { CHAMPION_ATTACK_RANGES, TARGET_TYPES } from '../constants.js';

function spell(slot,name,targetType,range,castTime,cooldown,cost,description) {
  return {id:name.toLowerCase().replaceAll(' ','_'),slot,name,targetType,range,castTime,cooldown,cost,damageType:slot==='Q'||slot==='E'?'magic':undefined,maxRank:cooldown.length,description};
}

export const BARNARD = {
  ai: {
    damageType: 'magic',
    skills: {
      Q: { purpose: 'poke', collision: 'champions', priority: 69 },
      W: { purpose: 'protect', mobility: true, priority: 90 },
      E: { purpose: 'engage', mobility: true, followUp: 'attack', priority: 63 },
      R: { purpose: 'cleanse', priority: 140 },
    },
  },
  id:'barnard', name:'Barnard', title:'The Exorcist', role:'Support', difficulty:'Medium',
  attackType:'melee', resourceType:'Mana', themeColor:'#eba94d', accentColor:'#fff0bb',
  summary:'A wandering exorcist who shelters allies and strikes down cursed foes with talismans and martial arts.',
  stats:{radius:24,maxHp:655,hpPerLevel:100,hpRegen:1.6,hpRegenPerLevel:.16,maxMana:390,manaPerLevel:45,
    manaRegen:1.7,manaRegenPerLevel:.16,attackDamage:58,adPerLevel:3,abilityPower:0,armor:34,armorPerLevel:4.2,
    magicResist:32,mrPerLevel:1.8,attackSpeed:.68,asGrowthPctPerLevel:2,attackRange:CHAMPION_ATTACK_RANGES.slayther,
    moveSpeed:280,attackWindup:.28,projectileSpeed:0},
  abilities:{
    P:{slot:'P',id:'fortified_strike',name:'Fortified Strike',description:'Every fourth basic attack releases an exorcism seal, dealing bonus magic damage.'},
    Q:{...spell('Q','Amulet of Blight',TARGET_TYPES.DIRECTION,425,.25,[9,8.5,8,7.5,7],[55,60,65,70,75],
      'Throws a talisman that deals magic damage and marks the first enemy champion hit. A basic attack from Barnard or an allied champion detonates the mark for additional magic damage.'), projectileSpeed:820, projectileRadius:12},
    W:spell('W','Innate Strength',TARGET_TYPES.UNIT_ALLY_CHAMPION,350,.15,[15,14,13,12,11],[80,85,90,95,100],
      'Leaps to an allied champion and grants both champions bonus Armor.'),
    E:spell('E','Reciprocate',TARGET_TYPES.POINT,175,.1,[12,11,10,9,8],[75,80,85,90,95],
      'Dashes a short distance. His next basic attack stuns its target and deals bonus magic damage based on its maximum Health.'),
    R:{...spell('R','Cleanse',TARGET_TYPES.SELF,0,0,[120,105,90],[135,135,135],
      'Immediately removes crowd control from Barnard and nearby allied champions and briefly grants them crowd control immunity.'),radius:325}
  }
};
