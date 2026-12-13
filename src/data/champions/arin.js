import { TARGET_TYPES } from '../constants.js';

const direction = TARGET_TYPES.DIRECTION;
function spell(slot, name, targetType, range, castTime, cooldown, cost, damage, description) {
  return {slot, name, id: name.toLowerCase().replaceAll(' ', '_'), targetType, range, castTime,
    maxRank: cooldown.length, cooldown, cost, baseDamage: damage,
    damageType: 'magic', description};
}
export const ARIN = {
  ai: { strategy: 'shadow', approachDefense: true, defense: 'cloak' },
  id: 'arin', name: 'Arin', title: "The Shadow's Embrace", role: 'Assassin', difficulty: 'High',
  attackType: 'melee', resourceType: 'Mana', themeColor: '#aa78ef', accentColor: '#e2c4ff',
  summary: 'A mobile assassin who hunts marked enemies with a chained kama and a roaming shadow.',
  stats: { radius: 21, maxHp: 590, hpPerLevel: 92, hpRegen: 1.4, hpRegenPerLevel: .14,
    maxMana: 320, manaPerLevel: 38, manaRegen: 1.4, manaRegenPerLevel: .14,
    attackDamage: 59, adPerLevel: 3.6, abilityPower: 0, armor: 30, armorPerLevel: 4,
    magicResist: 30, mrPerLevel: 1.5, attackSpeed: .71, asGrowthPctPerLevel: 3,
    attackRange: 160, moveSpeed: 300, attackWindup: .25, projectileSpeed: 0 },
  abilities: {
    P: {slot:'P', id:'darkness_embrace', name:"Darkness' Embrace", cooldown:[30,25,20,15],
      description:'Her next attack or spell hit restores health, increasing with her missing health.'},
    Q: {...spell('Q','Dark Kunai',TARGET_TYPES.UNIT_ENEMY,300,.25,[9,8,7,6,5],[40,45,50,55,60],[50,75,100,125,150],
      'Throws a kunai at a chosen enemy, dealing magic damage and marking them. A follow-up hit detonates the mark for magic damage and grants movement speed.'),
      projectileSpeed:880, projectileRadius:9, apRatio:.45, empoweredBaseDamage:[70,105,140,175,210], empoweredApRatio:.6, speedBonus:[.1,.15,.2,.25,.3]},
    W: {...spell('W','Kama Chain',direction,325,.67,[16,15,14,13,12],[65,70,75,80,85],[60,90,120,150,180],
      'Throws a chain that deals magic damage to the first enemy hit, pulls them toward Arin and slows them.'), apRatio:.575, projectileSpeed:720, projectileRadius:12},
    E: {...spell('E','Phantasmal Strike',direction,400,.25,[16,14.5,13,11.5,10],[60,60,65,65,70],[55,80,105,130,155],
      'Sends a phantom forward. Reactivate to swap positions and deal magic damage to enemies between Arin and the phantom.'), apRatio:.55},
    R: {...spell('R','Imminent Peril',TARGET_TYPES.UNIT_ENEMY_CHAMPION,275,.25,[100,90,80],[120,120,120],[150,300,450],
      'Dashes through an enemy champion, dealing magic damage that increases with their missing health.'), dashDistance:315, missingRatio:[.15,.175,.2]}
  }
};

export function passiveTier(level) { return Math.min(3, Math.floor((level - 1) / 5)); }
