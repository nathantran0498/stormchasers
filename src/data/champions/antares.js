import { CHAMPION_ATTACK_RANGES, TARGET_TYPES } from '../constants.js';

function spell(slot, name, targetType, castTime, cooldown, description, params) {
  return {slot, name, id:name.toLowerCase().replaceAll(' ','_'), targetType, castTime, cooldown,
    cost:cooldown.map(()=>0), maxRank:cooldown.length, damageType:'magic', description, ...params};
}
export const ANTARES = {
  ai: { build: 'magicTank' },
  id:'antares', name:'Antares', title:'The Forgotten Horror', role:'Tank', difficulty:'Medium',
  attackType:'melee', resourceType:'Mana', themeColor:'#60c4b0', accentColor:'#ccfbea',
  summary:'An ancient armored horror who drags enemies into reach and shatters the ground beneath them.',
  stats:{radius:27,maxHp:710,hpPerLevel:110,hpRegen:1.7,hpRegenPerLevel:.18,maxMana:320,manaPerLevel:36,
    manaRegen:1.4,manaRegenPerLevel:.14,attackDamage:64,adPerLevel:3.8,abilityPower:0,armor:38,armorPerLevel:4.5,
    magicResist:36,mrPerLevel:2,attackSpeed:.63,asGrowthPctPerLevel:2,attackRange:CHAMPION_ATTACK_RANGES.slayther,
    moveSpeed:275,attackWindup:.32,projectileSpeed:0},
  abilities:{
    P:{slot:'P',id:'spellproof_plate',name:'Spellproof Plate',cooldown:[30,25,20,15],duration:6,bonus:.3,
      description:'Casting a spell awakens the ancient runes on his plate, briefly increasing his Magic Resist.'},
    Q:spell('Q','Spearhook',TARGET_TYPES.DIRECTION,.55,[14,12.5,11,9.5,8],
      'Throws a spectral spearhook. Antares and the first enemy struck are pulled together. Their collision deals magic damage and stuns the enemy.',
      {range:500,projectileSpeed:860,projectileRadius:12,baseDamage:[60,90,120,150,180],apRatio:.4,mrRatio:.3,stunDuration:1}),
    W:spell('W','Tremor',TARGET_TYPES.POINT,.4,[10,10,10,10,10],
      'Leaps to a location and slams down, dealing magic damage and slowing enemies around the impact.',
      {range:400,radius:325,baseDamage:[55,80,105,130,155],apRatio:.375,mrRatio:.275,slowDuration:1.5,slowPct:.3}),
    E:spell('E','Demonic Armor',TARGET_TYPES.SELF,0,[14,14,14,14,14],
      'Envelops his armor in a spectral shell that absorbs magic damage and blocks its accompanying crowd control.',
      {baseShield:[65,100,135,170,205],healthRatio:.1,duration:3}),
    R:spell('R','Sweeping Storm',TARGET_TYPES.SELF,.55,[70,70,70],
      'Sweeps his spear in a circle, dealing magic damage and knocking enemies into the air. They are slowed when they land.',
      {radius:375,baseDamage:[100,200,300],apRatio:.6,mrRatio:.525,airTime:1.25,slowDuration:1.5,slowPct:.3})
  }
};
