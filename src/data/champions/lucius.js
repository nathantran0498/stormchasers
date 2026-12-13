import { BARNARD } from './barnard.js';
import { TARGET_TYPES as T } from '../constants.js';

function spell(slot,name,targetType,castTime,cooldown,options) {
  return {slot,name,id:name.toLowerCase().replaceAll(' ','_'),targetType,castTime,cooldown,
    maxRank:cooldown.length,cost:cooldown.map(()=>0),damageType:'magic',...options};
}

export const LUCIUS = {
  id:'lucius', name:'Lucius', title:'The Final Clause', role:'Warrior', difficulty:'Medium',
  attackType:'melee',resourceType:'None',themeColor:'#80243e',accentColor:'#ffcd73',
  summary:'A claw-wielding warrior who terrifies his enemies and feeds on their life in his true form.',
  biography:'Lucius offers his enemies the courtesy of a smile before revealing the cruelty beneath it. Armed with a demonic claw and forbidden curses, he strips defiance of its dignity, binding the bold and transforming the proud into helpless beasts. When his true nature emerges, the life of those around him sustains his relentless advance, and every fallen adversary prolongs their companions’ torment.',
  stats:{...BARNARD.stats,moveSpeed:285,attackWindup:.267,maxMana:0,manaPerLevel:0,manaRegen:0,manaRegenPerLevel:0},
  ai:{damageType:'magic',skills:{
    Q:{purpose:'poke',collision:'pierce',priority:72},
    W:{purpose:'engage',priority:74},
    E:{purpose:'engage',collision:'champions',priority:76},
    R:{purpose:'zone',priority:80}
  }},
  abilities:{
    P:{slot:'P',id:'devilish_contract',name:'Devilish Contract',baseDamage:16,perLevel:8,apRatio:.065,threshold:.4,bonus:.35,
      description:'After casting a spell, the next basic attack deals bonus magic damage. It deals more against weakened enemies with a lower health percentage than Lucius.'},
    Q:spell('Q','Demonic Presence',T.DIRECTION,.45,[13,11.5,10,8.5,7],{
      range:300,halfAngle:Math.PI/4,baseDamage:[60,95,130,165,200],apRatio:[.4,.4,.45,.45,.5],casterHealthRatio:.025,duration:1,slowPct:.3,
      description:'Enemies in a cone take magic damage. Those facing Lucius flee in terror. Those facing away are slowed.'}),
    W:spell('W','Polymorph',T.UNIT_ENEMY_CHAMPION,.45,[22,20.5,19,17.5,16],{
      range:325,duration:2,shred:.25,description:'Turns an enemy champion into a harmless pig, disabling attacks and spells and lowering magic resistance.'}),
    E:spell('E','Fiendish Grab',T.DIRECTION,.4,[13,12,11,10,9],{
      range:385,projectileRadius:45,projectileSpeed:900,baseDamage:[60,100,140,180,220],apRatio:.55,casterHealthRatio:.03,duration:1.5,
      description:'Projects a claw that roots the first enemy champion caught and deals magic damage.'}),
    R:spell('R','Hellish Ascension',T.SELF,.425,[120,100,80],{
      radius:350,duration:8,interval:.5,fraction:[.02,.025,.03],healFraction:.5,extension:4,
      description:'Ascends and drains nearby enemy champions, dealing magic damage based on their maximum health and healing from damage dealt. Takedowns extend the transformation.'})
  }
};
