import { TARGET_TYPES } from '../constants.js';

const direction = TARGET_TYPES.DIRECTION;
function spell(slot, name, targetType, range, castTime, cooldown, damage, description) {
  return {slot, name, id: name.toLowerCase().replaceAll(' ', '_'), targetType, range, castTime,
    maxRank: cooldown.length, cooldown, cost: cooldown.map(() => 0), baseDamage: damage,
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
    attackRange: 120, moveSpeed: 300, attackWindup: .25, projectileSpeed: 0 },
  abilities: {
    P: {slot:'P', id:'darkness_embrace', name:"Darkness' Embrace", cooldown:[30,25,20,15],
      description:'Her next attack or spell hit restores health, increasing with her missing health.'},
    Q: {...spell('Q','Dark Kunai',direction,300,.25,[9,8,7,6,5],[50,75,100,125,150],
      'Throws a kunai that marks the first enemy hit. A follow-up hit detonates the mark for magic damage and grants movement speed.'),
      projectileSpeed:880, projectileRadius:9, apRatio:.45, empoweredBaseDamage:[70,105,140,175,210], empoweredApRatio:.6, speedBonus:[.1,.15,.2,.25,.3]},
    W: {...spell('W','Kama Chain',direction,325,.67,[16,15,14,13,12],205,
      'Throws a chain that deals magic damage to the first enemy hit, pulls them toward Arin and slows them.'), projectileSpeed:720, projectileRadius:12},
    E: spell('E','Phantasmal Strike',direction,400,.25,[10,10,10,10,10],175,
      'Sends a phantom forward. Reactivate to swap positions and deal magic damage to enemies between Arin and the phantom.'),
    R: {...spell('R','Imminent Peril',TARGET_TYPES.UNIT_ENEMY_CHAMPION,275,.25,[80,80,80],600,
      'Dashes through an enemy champion, dealing magic damage that increases with their missing health.'), dashDistance:315}
  }
};

export function passiveTier(level) { return Math.min(3, Math.floor((level - 1) / 5)); }
